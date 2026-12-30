"""Fluxos principais num navegador real. Os serviços externos são substituídos por respostas de TESTE (não são dados reais)."""
import json, subprocess, time, sys, os
from playwright.sync_api import sync_playwright

URL = 'http://localhost:4173'
STYLE = {"version": 8, "sources": {}, "layers": [{"id": "bg", "type": "background", "paint": {"background-color": "#0d1218"}}]}
BOX = [[[32.55, -25.99], [32.62, -25.99], [32.62, -25.92], [32.55, -25.92], [32.55, -25.99]]]
poly = lambda n: {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {"NOME": n}, "geometry": {"type": "Polygon", "coordinates": BOX}}]}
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
    page.on('dialog', lambda d: d.accept())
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
    inputs.nth(0).set_input_files(files=[{"name": "d.geojson", "mimeType": "application/json", "buffer": json.dumps(poly('KaMpfumu')).encode()}]); page.get_by_text('1 elementos importados').wait_for()
    inputs.nth(1).set_input_files(files=[{"name": "b.geojson", "mimeType": "application/json", "buffer": json.dumps(poly('Central A')).encode()}]); page.get_by_text('d.geojson').wait_for(); page.get_by_text('b.geojson').wait_for()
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
    assert page.get_by_label('Estado comercial').input_value() == 'Interessada'
    page.get_by_label('Situação').select_option('ganha')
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
    # persistência após recarregar, arquivo, exportação
    page.reload(); nav('Empresas'); page.get_by_text('Loja Teste').click(); page.get_by_role('button', name='Arquivar empresa').click(); nav('Empresas')
    assert page.locator('.item', has_text='Loja Teste').count() == 0
    more('Visão geral'); page.screenshot(path=f'tests/shots/{name}-geral.png')
    more('Configurações')
    with page.expect_download() as dl: page.get_by_role('button', name='Exportar cópia').click()
    data = json.load(open(dl.value.path())); assert data['version'] == 2 and len(data['businesses']) == 2
    for label in ['Distritos', 'Bairros', 'Relatórios', 'Oportunidades']: more(label); page.get_by_role('heading', name=label if label != 'Oportunidades' else 'Oportunidades', level=1).wait_for()
    nav('Prospecção')
    overflow = page.evaluate('document.documentElement.scrollWidth - window.innerWidth'); assert overflow <= 0, overflow
    assert not errors, errors
    browser.close()

with sync_playwright() as p:
    time.sleep(2)
    cases = [('chromium', 'android', p.devices['Pixel 7']), ('chromium', 'iphone-tamanho', {**p.devices['iPhone 13'], }), ('chromium', 'desktop', {'viewport': {'width': 1366, 'height': 820}}), ('webkit', 'safari-iphone', p.devices['iPhone 13']), ('webkit', 'safari-desktop', {'viewport': {'width': 1366, 'height': 820}})]
    for engine, name, opts in cases:
        opts = {k: v for k, v in opts.items() if k != 'default_browser_type'}
        try: run(p, engine, name, opts); print('PASSOU', name)
        except Exception as e:
            msg = str(e).split('\n')[0][:220]
            if "Executable doesn't exist" in str(e): print('NAO TESTADO', name, '(motor não instalado)')
            else: failures += 1; print('FALHOU', name, repr(msg), type(e).__name__)
os.killpg(server.pid, 15)
sys.exit(failures)
