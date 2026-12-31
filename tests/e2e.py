"""Fluxos principais num navegador real. Os serviços externos são substituídos por respostas de TESTE (não são dados reais)."""
import json, subprocess, time, sys, os, io, colorsys
from PIL import Image
from playwright.sync_api import sync_playwright

URL = 'http://localhost:4173'
STYLE = {"version": 8, "sources": {}, "layers": [{"id": "bg", "type": "background", "paint": {"background-color": "#0d1218"}}]}
box = lambda w, s, e, n: [[[w, s], [e, s], [e, n], [w, n], [w, s]]]
poly = lambda n, ring: {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {"NOME": n}, "geometry": {"type": "Polygon", "coordinates": ring}}]}
DBOX, BBOX = box(32.55, -25.99, 32.62, -25.92), box(32.565, -25.965, 32.595, -25.935)
COLORS = {'azul': '#2878E8', 'cinzento': '#64748B', 'amarelo': '#E9A321', 'verde': '#16A36A', 'vermelho': '#DC4242'}
HIDE = '.panel,.search,.maptools,.maplegend,.mapmsg,.maplibregl-control-container,.bottom{visibility:hidden!important}'

def painted(page, name, shot):
    """Fracção dos pixels do mapa (sem a interface por cima) com cada cor territorial."""
    time.sleep(2.2)
    tag = page.add_style_tag(content=HIDE); time.sleep(0.3)
    el = page.locator('.map')
    raw = el.screenshot(); tag.evaluate('e => e.remove()')
    open(f'tests/shots/{name}-{shot}.png', 'wb').write(raw)
    img = Image.open(io.BytesIO(raw)).convert('RGB').resize((200, 200))
    out = {}
    for k, hexa in COLORS.items():
        h = colorsys.rgb_to_hsv(*[int(hexa[i:i+2], 16) / 255 for i in (1, 3, 5)])[0]
        n = 0
        for r, g, b in img.get_flattened_data():
            hh, sat, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if k == 'cinzento': n += 0.15 < sat < 0.50 and 0.55 < hh < 0.65 and v > 0.12
            else: n += sat > 0.5 and v > 0.25 and min(abs(hh - h), 1 - abs(hh - h)) < 0.035
        out[k] = n / 40000
    return out

def expect(page, name, shot, colour):
    got = painted(page, name, shot)
    best = max(got, key=got.get)
    assert best == colour and got[colour] > 0.04, f'{shot}: esperava {colour}, mapa tem {got}'
OSM = {"elements": [{"tags": {"name": "Rua de Teste"}, "geometry": [{"lat": -25.95, "lon": 32.58}, {"lat": -25.951, "lon": 32.581}]}]}
server = subprocess.Popen(['npx', 'vite', 'preview', '--port', '4173', '--strictPort'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
os.makedirs('tests/shots', exist_ok=True)
failures = 0

def run(p, engine, name, opts):
    browser = getattr(p, engine).launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] if engine == 'chromium' else [])
    ctx = browser.new_context(**opts, accept_downloads=True)
    page = ctx.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/tiles.openfreemap.org/**', lambda r: r.fulfill(json=STYLE) if r.request.url.endswith('/styles/dark') else r.fulfill(status=204))
    page.route('**/overpass-api.de/**', lambda r: r.fulfill(json=OSM))
    page.route('**/mozgis.gov.mz/**', lambda r: r.abort())
    accept = lambda d: d.accept()
    page.on('dialog', accept)
    old = {"version": 1, "businesses": [{"id": "old1", "name": "Registo Antigo", "sector": "Comércio", "bairro": "Coop", "district": "KaMpfumu", "street": "", "contact": "", "phone": "", "lat": None, "lng": None, "stage": "Identificado", "qualified": False, "createdAt": "2026-12-01T10:00:00Z"}], "visits": [], "opportunities": [], "expenses": []}
    page.add_init_script(f"if(!sessionStorage.s){{localStorage.setItem('m360.db.v1', JSON.stringify({json.dumps(old, ensure_ascii=False)}).replace('null','null'));sessionStorage.s=1}}")
    page.goto(URL)
    nav = lambda label: page.locator('nav[aria-label="Janelas"]:visible button', has_text=label).first.click()
    def more(label):
        if page.viewport_size['width'] >= 860: nav(label)
        else: nav('Mais'); page.locator('.tile', has_text=label).click()
    page.wait_for_selector('.map canvas'); time.sleep(1.5)
    page.screenshot(path=f'tests/shots/{name}-mapa.png')
    # dados da versão anterior
    nav('Empresas'); page.get_by_text('Registo Antigo').wait_for(); assert page.get_by_text('Coop · Comércio · Identificada').is_visible()
    # importar limites (ficheiro de teste)
    more('Configurações')
    inputs = page.locator('input[type=file]')
    inputs.nth(0).set_input_files(files=[{"name": "d.geojson", "mimeType": "application/json", "buffer": json.dumps(poly('KaMpfumu', DBOX)).encode()}]); page.get_by_text('1 elementos importados').wait_for()
    inputs.nth(1).set_input_files(files=[{"name": "b.geojson", "mimeType": "application/json", "buffer": json.dumps(poly('Central A', BBOX)).encode()}]); page.get_by_text('d.geojson').wait_for(); page.get_by_text('b.geojson').wait_for()
    # registar: coordenadas atribuem distrito e bairro
    nav('Registar')
    page.get_by_label('Ou cole coordenadas').fill('-25.9500, 32.5800')
    assert page.get_by_label('Bairro *').input_value() == 'Central A'
    page.get_by_label('Nome comercial *').fill('Loja Teste'); page.get_by_label('Sector *').select_option('Comércio')
    page.get_by_label('Rua ou avenida').fill('Rua de Teste'); page.get_by_label('Telefone').fill('840000000')
    page.get_by_role('button', name='Gravar empresa').click(); page.get_by_role('heading', name='Loja Teste').wait_for()
    # visita + oportunidade + conversão
    page.get_by_label('Resultado').fill('Interessado'); page.get_by_role('button', name='Gravar visita').click()
    assert page.get_by_label('Estado comercial').input_value() == 'Visitada'
    page.get_by_label('Valor potencial (MZN)').fill('10000'); page.get_by_role('button', name='Criar oportunidade').click()
    assert page.get_by_label('Estado comercial').input_value() == 'Oportunidade'
    page.get_by_label('Fase').select_option('Fechada — ganha')
    assert page.get_by_label('Estado comercial').input_value() == 'Cliente'
    page.screenshot(path=f'tests/shots/{name}-ficha.png', full_page=True)
    # duplicado bloqueado
    nav('Registar'); page.get_by_label('Nome comercial *').fill('loja teste'); page.get_by_label('Sector *').select_option('Comércio'); page.get_by_label('Bairro *').select_option('Central A')
    assert page.get_by_text('Possível duplicado').is_visible() and page.get_by_role('button', name='Gravar empresa').is_disabled()
    page.get_by_label('Nome comercial *').fill('')
    # custo
    more('Custos'); page.get_by_label('Valor (MZN)').fill('500'); page.get_by_label('Bairro *').select_option('Central A'); page.get_by_role('button', name='Gravar despesa').click()
    page.get_by_text('1900.0%').wait_for()
    # ruas
    nav('Mapa'); page.get_by_label('Pesquisa geográfica').fill('Central A'); page.locator('.results button', has_text='Bairro').click(); time.sleep(2)
    page.get_by_role('heading', name='Central A').wait_for()
    page.screenshot(path=f'tests/shots/{name}-bairro.png')
    more('Ruas'); page.get_by_role('button', name='Importar ruas').click()
    page.wait_for_selector('[role=status]:has-text("Catálogo"), [role=status]:has-text("Área")')
    if 'Área' in page.locator('[role=status]').last.inner_text():
        nav('Mapa'); page.get_by_label('Pesquisa geográfica').fill('Loja'); page.locator('.results button').first.click(); time.sleep(2.5)
        more('Ruas'); page.get_by_role('button', name='Importar ruas').click()
    page.get_by_text('Rua de Teste').first.wait_for()
    # --- critério de aceitação: cores do território ---
    chip = lambda: (nav('Mapa'), page.locator('.chips button', has_text='KaMpfumu').click())
    close = lambda: page.get_by_role('button', name='Fechar painel').click()
    panel = page.locator('.panel')
    chip(); expect(page, name, '1-seleccionado', 'azul')
    close(); expect(page, name, '2-restaurado', 'cinzento')
    chip(); panel.get_by_role('button', name='Iniciar expansão').click()
    expect(page, name, '3-azul-em-curso', 'azul')
    close(); expect(page, name, '4-amarelo', 'amarelo')
    chip(); panel.get_by_label('Descrição').fill('Falta validação de teste'); panel.get_by_role('button', name='Marcar pendência').click()
    close(); expect(page, name, '5-vermelho', 'vermelho')
    chip(); assert panel.get_by_role('button', name='Validar conclusão').is_disabled()
    panel.get_by_role('button', name='Resolver').click()
    close(); expect(page, name, '6-volta-amarelo', 'amarelo')
    # bairro: só conclui com critérios cumpridos e validação
    chip(); panel.locator('button.item', has_text='Central A').click()
    panel.get_by_role('button', name='Iniciar expansão').click()
    assert panel.get_by_role('button', name='Validar conclusão').is_disabled()
    panel.get_by_role('button', name='Ver empresas').click(); page.get_by_text('Loja Teste').click()
    page.get_by_label('Validação').select_option('Verificada')
    more('Ruas'); page.locator('.page .card', has_text='Rua de Teste').locator('select').select_option('Levantada')
    # os restantes registos de Central A têm de ser visitados e verificados (há só a Loja Teste)
    nav('Mapa'); page.get_by_label('Pesquisa geográfica').fill('Central A'); page.locator('.results button', has_text='Bairro').click()
    panel.get_by_role('button', name='Validar conclusão').click()
    close(); time.sleep(0.3)
    # distrito: os outros bairros são preenchidos com registos de TESTE para chegar à conclusão
    page.evaluate("""() => {
      const db = JSON.parse(localStorage.getItem('m360.db.v1')), t = new Date().toISOString();
      const loja = db.businesses.find(b => b.name === 'Loja Teste'), visit = db.visits[0];
      const bairros = ['Alto Maé A','Alto Maé B','Central A','Central B','Central C','Coop','Malhangalene A','Malhangalene B','Polana Cimento A','Polana Cimento B','Sommerschield'];
      db.businesses = db.businesses.filter(b => b.id !== 'old1');
      for (const b of bairros.filter(b => b !== 'Central A')) {
        db.businesses.push({...loja, id: 'e' + b, name: 'Teste ' + b, bairro: b, lat: null, lng: null});
        db.visits.push({...visit, id: 'v' + b, businessId: 'e' + b});
        db.surveys.push({id: 's' + b, name: 'Rua ' + b, district: 'KaMpfumu', bairro: b, survey: 'Levantada', updatedAt: t});
        db.territories.push({id: 'b:' + db.territories[0].id.split(':')[1] + ':' + b, district: 'KaMpfumu', bairro: b, startedAt: t, suspended: false, responsible: 'Teste', validatedAt: t, validatedBy: 'Teste', updatedAt: t});
      }
      localStorage.setItem('m360.db.v1', JSON.stringify(db));
    }""")
    page.reload(); page.wait_for_selector('.map canvas'); time.sleep(1.5)
    chip()
    if panel.get_by_role('button', name='Validar conclusão').is_disabled(): raise AssertionError('distrito não ficou pronto: ' + panel.inner_text()[:600])
    panel.get_by_role('button', name='Validar conclusão').click()
    panel.screenshot(path=f'tests/shots/{name}-operacao.png')
    close(); expect(page, name, '7-verde', 'verde')
    chip(); expect(page, name, '8-verde-seleccionado-azul', 'azul')
    close(); page.reload(); page.wait_for_selector('.map canvas'); time.sleep(1.5); chip(); close()
    expect(page, name, '9-verde-persistiu', 'verde')
    more('Expansão'); page.screenshot(path=f'tests/shots/{name}-expansao.png')
    # posição em tempo real e zona marcada
    nav('Mapa')
    if page.get_by_role('button', name='Fechar painel').count(): page.get_by_role('button', name='Fechar painel').click()
    ctx.grant_permissions(['geolocation']); ctx.set_geolocation({'latitude': -25.950, 'longitude': 32.580, 'accuracy': 20})
    page.get_by_role('button', name='Seguir-me').click(); page.locator('.me').wait_for(); time.sleep(2.5)
    page.screenshot(path=f'tests/shots/{name}-eu.png')
    ctx.set_geolocation({'latitude': -25.952, 'longitude': 32.583, 'accuracy': 20}); time.sleep(2)
    before = page.evaluate("localStorage.getItem('m360.db.v1')"); assert '32.583' not in before, 'posição não deve ser gravada'
    page.get_by_role('button', name='Marcar zona').click(); page.get_by_label('Nome da zona').fill('Zona Teste'); page.get_by_label('Raio').select_option('250')
    page.get_by_role('button', name='Guardar zona').click(); time.sleep(1)
    db = json.loads(page.evaluate("localStorage.getItem('m360.db.v1')"))
    assert [(m['name'], m['radius'], round(m['lat'], 3), round(m['lng'], 3)) for m in db['marks']] == [('Zona Teste', 250, -25.952, 32.583)], db['marks']
    assert db['territories'] == json.loads(before)['territories'], 'marcar zona não pode mexer na expansão'
    page.screenshot(path=f'tests/shots/{name}-zona.png')
    page.get_by_role('button', name='Parar').click(); page.locator('.me').wait_for(state='detached', timeout=5000)
    # central de comandos, contexto, navegação e ferramentas
    nav('Mapa'); wide = page.viewport_size['width'] >= 860
    def command(text, pick):
        if wide: page.keyboard.press('Control+k')
        else: page.locator('.search .cmd').click()
        page.get_by_label('Comando', exact=True).fill(text); page.locator('.palette .results button', has_text=pick).first.click()
    command('Abrir Kampfumo', 'KaMpfumu'); panel.get_by_role('heading', name='KaMpfumu').wait_for()
    for tab in ['Empresas', 'Actividade', 'Relatório']: panel.get_by_role('tab', name=tab).click()
    with page.expect_download() as rel: panel.get_by_role('button', name='Descarregar empresas').click()
    assert 'Loja Teste' in open(rel.value.path()).read()
    panel.get_by_role('tab', name='Resumo').click(); panel.locator('button.item', has_text='Central A').click()
    panel.get_by_role('heading', name='Central A').wait_for()
    panel.get_by_role('button', name='← Voltar').click(); panel.get_by_role('heading', name='KaMpfumu').wait_for()
    panel.locator('button.item', has_text='Central A').click(); panel.locator('.crumbs button', has_text='KaMpfumu').click(); panel.get_by_role('heading', name='KaMpfumu').wait_for()
    panel.locator('button.item', has_text='Central A').click(); panel.get_by_role('button', name='＋ Empresa aqui').click()
    assert page.get_by_label('Bairro *').input_value() == 'Central A' and page.get_by_label('Distrito').input_value() == 'KaMpfumu'
    nav('Mapa'); page.get_by_role('button', name='Medir').click()
    box = page.locator('.mappage .map').bounding_box()
    for dx, dy in [(0.3, 0.45), (0.6, 0.45), (0.6, 0.6)]: page.mouse.click(box['x'] + box['width'] * dx, box['y'] + box['height'] * dy); time.sleep(0.5)
    page.locator('.measure', has_text='Área').wait_for(); page.screenshot(path=f'tests/shots/{name}-medir.png')
    page.get_by_role('button', name='Terminar').click()
    page.get_by_role('button', name='3D', exact=True).click(); time.sleep(1)
    assert page.evaluate("JSON.parse(localStorage.getItem('m360.ui.camera')).pitch") > 50
    page.get_by_role('button', name='3D', exact=True).click(); time.sleep(1)
    page.get_by_role('button', name='Camadas').click(); page.locator('.layers label', has_text='Ruas').locator('input').uncheck()
    page.remove_listener('dialog', accept); page.once('dialog', lambda d: d.accept('Vista Teste'))
    command('Guardar vista', 'Guardar vista actual'); page.on('dialog', accept)
    assert page.evaluate("JSON.parse(localStorage.getItem('m360.ui.views'))[0].name") == 'Vista Teste'
    page.reload(); page.wait_for_selector('.map canvas'); time.sleep(1.5)
    page.get_by_role('button', name='Camadas').click(); assert not page.locator('.layers label', has_text='Ruas').locator('input').is_checked()
    command('Vista Teste', 'Vista Teste')
    page.get_by_role('button', name='Ecrã completo').click(); assert page.locator('.bottom').is_hidden() and page.locator('.search').is_hidden()
    page.get_by_role('button', name='Sair do ecrã completo').click(); assert page.locator('.search').is_visible()
    if wide:
        page.keyboard.press('?'); page.get_by_role('dialog', name='Atalhos').wait_for(); page.keyboard.press('Escape')
        page.keyboard.press('/'); time.sleep(0.3); page.keyboard.type('mf'); assert page.get_by_label('Pesquisa geográfica').input_value() == 'mf'  # atalhos não interferem na escrita
        page.get_by_label('Pesquisa geográfica').fill(''); page.locator('.map').first.click(position={'x': 30, 'y': 400})
        command('Abrir Kampfumo', 'KaMpfumu'); w0 = panel.bounding_box()['width']; h = page.locator('.resizer').bounding_box()
        page.mouse.move(h['x'] + 3, h['y'] + 200); page.mouse.down(); page.mouse.move(h['x'] - 150, h['y'] + 200, steps=5); page.mouse.up()
        assert panel.bounding_box()['width'] > w0 + 100
        page.screenshot(path=f'tests/shots/{name}-contexto.png'); page.keyboard.press('Escape')
    else:
        command('Abrir Kampfumo', 'KaMpfumu'); time.sleep(2); page.screenshot(path=f'tests/shots/{name}-contexto.png')
        page.get_by_role('button', name='Fechar painel').click()
    # importação CSV
    more('Configurações')
    page.locator('input[type=file][accept*=csv]').set_input_files(files=[{"name": "e.csv", "mimeType": "text/csv", "buffer": "Nome;Bairro;Sector\nCSV Teste;Coop;Comércio\n;Coop;Comércio\n".encode()}])
    page.get_by_text('Importação concluída: 1 novas, 0 duplicadas e 1 inválidas').wait_for()
    # persistência após recarregar, arquivo, exportação
    page.reload(); nav('Empresas'); page.get_by_text('Loja Teste').click(); page.get_by_role('button', name='Arquivar empresa').click(); nav('Empresas')
    assert page.locator('.item', has_text='Loja Teste').count() == 0
    more('Centro de comando'); page.screenshot(path=f'tests/shots/{name}-geral.png')
    more('Configurações')
    with page.expect_download() as dl: page.get_by_role('button', name='Exportar cópia').click()
    data = json.load(open(dl.value.path())); assert data['version'] == 2 and len(data['businesses']) == 12, len(data['businesses'])
    for label in ['Distritos', 'Bairros', 'Relatórios', 'Oportunidades']: more(label); page.get_by_role('heading', name=label if label != 'Oportunidades' else 'Oportunidades', level=1).wait_for()
    # centro de comando: indicador abre os registos
    more('Centro de comando'); page.get_by_label('Período').select_option('Todo o período')
    page.locator('.indicators button', has_text='Empresas registadas').click(); page.locator('[aria-label=Detalhe] .item').first.wait_for()
    page.screenshot(path=f'tests/shots/{name}-comando.png', full_page=True)
    # tarefas
    more('Tarefas'); page.get_by_label('Título da tarefa').fill('Tarefa de TESTE'); page.get_by_label('Prioridade', exact=True).select_option('Alta'); page.get_by_label('Responsável pela tarefa').fill('Ana Teste')
    page.get_by_role('button', name='Criar tarefa').click(); card = page.locator('.task', has_text='Tarefa de TESTE'); card.get_by_role('button', name='Começar').click()
    card.locator('summary').click(); card.get_by_label('Novo comentário').fill('Comentário de teste'); card.get_by_label('Novo comentário').press('Enter'); card.get_by_text('Comentário de teste').wait_for()
    page.screenshot(path=f'tests/shots/{name}-tarefas.png', full_page=True)
    # relatórios: CSV e Excel
    more('Relatórios'); page.get_by_label('Relatório').select_option('Empresas registadas')
    with page.expect_download() as x: page.get_by_role('button', name='Excel', exact=True).click()
    import openpyxl
    rows = list(openpyxl.load_workbook(x.value.path() and io.BytesIO(open(x.value.path(), 'rb').read())).active.values)
    assert rows[0][0] == 'Nome' and len(rows) > 5, rows[:2]
    with page.expect_download() as c: page.get_by_role('button', name='CSV', exact=True).click()
    assert 'CSV Teste' in open(c.value.path(), encoding='utf-8-sig').read()
    page.screenshot(path=f'tests/shots/{name}-relatorios.png')
    more('Oportunidades'); page.locator('.kanban').wait_for(); page.screenshot(path=f'tests/shots/{name}-pipeline.png')
    assert page.evaluate('document.documentElement.scrollWidth - window.innerWidth') <= 0
    # inteligência e decisões
    more('Inteligência'); page.get_by_role('button', name='Qual é o estado actual do levantamento territorial?').click(); page.locator('[aria-label=Resposta] table').wait_for()
    for tab in ['Comparar', 'Cenários', 'Relações', 'Memória', 'Qualidade']: page.get_by_role('tab', name=tab).click()
    more('Decisões'); first = page.locator('.rec').first; first.get_by_role('button', name='Aprovar e criar tarefa').click()
    d = page.locator('.decision').first; d.get_by_label('Resultado obtido').fill('Feito (teste)'); d.get_by_role('button', name='Registar resultado').click()
    page.get_by_text('Retorno por regra').wait_for(); page.screenshot(path=f'tests/shots/{name}-decisoes.png')
    assert page.evaluate('document.documentElement.scrollWidth - window.innerWidth') <= 0
    nav('Prospecção')
    overflow = page.evaluate('document.documentElement.scrollWidth - window.innerWidth'); assert overflow <= 0, overflow
    assert not errors, errors
    browser.close()

with sync_playwright() as p:
    time.sleep(2)
    cases = [('chromium', 'android', p.devices['Pixel 7']), ('chromium', 'iphone-tamanho', {**p.devices['iPhone 13'], }), ('chromium', 'desktop', {'viewport': {'width': 1366, 'height': 820}}), ('webkit', 'safari-iphone', p.devices['iPhone 13']), ('webkit', 'safari-desktop', {'viewport': {'width': 1366, 'height': 820}})]
    cases = [c for c in cases if c[1] in (sys.argv[1:] or [x[1] for x in cases])]
    for engine, name, opts in cases:
        opts = {k: v for k, v in opts.items() if k != 'default_browser_type'}
        try: run(p, engine, name, opts); print('PASSOU', name)
        except Exception as e:
            msg = str(e).split('\n')[0][:220]
            if "Executable doesn't exist" in str(e): print('NAO TESTADO', name, '(motor não instalado)')
            else: failures += 1; print('FALHOU', name, repr(msg), type(e).__name__); __import__('traceback').print_exc(limit=-4)
os.killpg(server.pid, 15)
sys.exit(failures)
