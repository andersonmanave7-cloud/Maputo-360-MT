import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Command, Help, Palette } from './components/Command';
import { Crumbs, TerritoryContext } from './screens/Context';
import { Camera, read, View, write } from './lib/ui';
import { download } from './screens/Admin';
import { today } from './lib/store';
import { DB } from './types';
import { DISTRICTS, norm } from './data/territory';
import { load, persist, upsert } from './lib/store';
import { Layers, loadLayers } from './lib/geo';
import { active } from './lib/metrics';
import { assess, bairrosOf, reconcile, STATUS, Status } from './lib/expansion';
import { fetchMozgis, fetchOsmBoundaries, saveLayer } from './lib/geo';
import { Expansion } from './screens/Expansion';
import { live } from './lib/store';
import MapView, { Focus } from './components/MapView';
import { BusinessDetail, BusinessForm, Companies, Ctx } from './screens/Companies';
import { Costs, Prospecting } from './screens/Operations';
import { Districts, Neighbourhoods, Sel, Streets, TerritoryPanel } from './screens/Territory';
import { Reports, Settings } from './screens/Admin';
import { Center } from './screens/Center';
import { Pipeline, Tasks } from './screens/Work';
import { Decisions, Workspace } from './screens/Intelligence';
import { PLANNED } from './types';
import { phaseOf, priorityOf } from './lib/workflow';
import { alerts } from './lib/reports';

const PAGES = { geral: 'Centro de comando', mapa: 'Mapa', expansao: 'Expansão', distritos: 'Distritos', bairros: 'Bairros', ruas: 'Ruas', empresas: 'Empresas', registar: 'Registar', prospeccao: 'Prospecção', oportunidades: 'Oportunidades', tarefas: 'Tarefas', inteligencia: 'Inteligência', decisoes: 'Decisões', custos: 'Custos', relatorios: 'Relatórios', config: 'Configurações', mais: 'Mais' } as const;
type Page = keyof typeof PAGES;
const ICON: Partial<Record<Page, string>> = { mapa: '◎', prospeccao: '➚', registar: '＋', empresas: '▦', mais: '≡' };
const BOTTOM: Page[] = ['mapa', 'prospeccao', 'registar', 'empresas', 'mais'];
const SIDE: Page[] = ['geral', 'mapa', 'inteligencia', 'decisoes', 'expansao', 'distritos', 'bairros', 'ruas', 'empresas', 'registar', 'prospeccao', 'oportunidades', 'tarefas', 'custos', 'relatorios', 'config'];
const MORE: Page[] = ['geral', 'inteligencia', 'decisoes', 'expansao', 'distritos', 'bairros', 'ruas', 'oportunidades', 'tarefas', 'custos', 'relatorios', 'config'];

export default function App() {
  const [initial] = useState(load);
  const [db, setDb] = useState<DB>(initial.db);
  const [error, setError] = useState(initial.error);
  const [layers, setLayers] = useState<Layers>({});
  const [start0] = useState(() => read<{ page?: Page; sel?: Sel }>('place', {}));
  const [page, setPage] = useState<Page>(start0.page && start0.page in PAGES ? start0.page : 'mapa');
  const [openId, setOpen] = useState('');
  const [sel, setSel] = useState<Sel | undefined>(start0.sel);
  const [palette, setPalette] = useState(false); const [help, setHelp] = useState(false); const [full, setFull] = useState(false);
  const [preset, setPreset] = useState<Sel>(); const [markNow, setMarkNow] = useState(0);
  const [views, setViews] = useState(() => read<View[]>('views', []));
  const [restore, setRestore] = useState<{ camera?: Camera; layers?: Record<string, boolean>; n: number }>();
  const [width, setWidth] = useState(() => read('width', 400));
  const camera = useRef<{ camera?: Camera; layers?: Record<string, boolean> }>({});
  const history = useRef<{ page: Page; openId: string; sel?: Sel }[]>([]); const current = useRef({ page, openId, sel }); const going = useRef(false); const [depth, setDepth] = useState(0);
  const [filter, setFilter] = useState<Sel>({});
  const [focus, setFocus] = useState<Focus>();
  const [view, setView] = useState<[number, number, number, number]>();
  const [q, setQ] = useState('');

  useEffect(() => {
    loadLayers().then(async l => {
      setLayers(l);
      // Primeira abertura: tenta obter os limites reais dos distritos (MozGIS, depois OpenStreetMap). Se falhar, o mapa avisa.
      if (l.districts) return;
      for (const get of [fetchMozgis, fetchOsmBoundaries]) {
        try { const d = await get('districts'); await saveLayer('districts', d).catch(() => {}); setLayers(x => ({ ...x, districts: d })); break; } catch { /* tenta a fonte seguinte */ }
      }
    });
  }, []);
  // Se os dados antigos não puderam ser lidos, não gravamos por cima deles.
  const save = useCallback((next: DB) => {
    if (initial.error) { setError(initial.error); return false; }
    try { const checked = reconcile(next); persist(checked); setDb(checked); setError(''); return true; }
    catch { setError('Não foi possível gravar neste dispositivo. Exporte uma cópia e liberte espaço.'); return false; }
  }, []);
  const bairros = useCallback((district?: string) => DISTRICTS.filter(d => !district || d.name === district).flatMap(d => [...d.bairros, ...db.extraBairros.filter(x => x.district === d.name).map(x => x.name)]), [db.extraBairros]);
  const companies = useMemo(() => active(db), [db]);

  const statuses = useMemo(() => {
    const out = { districts: {} as Record<string, Status>, bairros: {} as Record<string, Status> };
    for (const d of DISTRICTS) { out.districts[d.name] = assess(db, d.name).status; for (const b of bairrosOf(db, d.name)) out.bairros[b] = assess(db, d.name, b).status; }
    return out;
  }, [db]);
  const flags = useMemo(() => {
    const visits = live(db.visits).filter(v => v.channel === 'Visita');
    const done = new Set(visits.filter(v => v.status === 'realizada').map(v => v.businessId)), pending = new Set(visits.filter(v => PLANNED.includes(v.status)).map(v => v.businessId));
    const opp = new Set(live(db.opportunities).filter(o => o.status === 'aberta').map(o => o.businessId));
    const issue = new Set(live(db.tasks).filter(t => !t.done && t.businessId).map(t => t.businessId));
    return Object.fromEntries(companies.map(b => [b.id, { client: b.stage === 'Cliente', tocontact: ['Identificada', 'Por verificar', 'Verificada', 'Por contactar'].includes(b.stage), issue: issue.has(b.id), verified: b.validation === 'Verificada', opportunity: opp.has(b.id), visited: done.has(b.id), pending: pending.has(b.id) }]));
  }, [db, companies]);
  const marks = useMemo(() => live(db.marks), [db.marks]);
  const surveys = useMemo(() => Object.fromEntries(live(db.surveys).map(s => [s.id, s.survey])), [db.surveys]);
  const go = (p: Page) => { setPreset(undefined); setPage(p); setOpen(''); setSel(undefined); if (p === 'empresas') setFilter({}); };
  const show = (s: Sel, point?: [number, number]) => {
    const full = s.bairro && !s.district ? { ...s, district: DISTRICTS.find(d => bairros(d.name).includes(s.bairro!))?.name } : s;
    setPage('mapa'); setOpen(''); setSel(full.district || full.bairro || full.street ? full : undefined); setFocus({ ...full, point, n: Date.now() }); setQ('');
  };
  const listCompanies = (s: Sel) => { setFilter(s); setSel(undefined); setOpen(''); setPage('empresas'); };
  const ctx: Ctx = { db, save, layers, bairros, open: setOpen };

  const names = new Map(companies.map(b => [b.id, b.name]));
  const openCompany = (id: string) => { setOpen(id); setQ(''); };
  const owners = [...new Set([...companies.map(b => b.commercialOwner), ...live(db.visits).map(v => v.responsible), ...live(db.opportunities).map(o => o.owner), ...live(db.tasks).map(t => t.owner)].filter(Boolean))];
  const records = () => [
    ...companies.filter(b => b.contact).map(b => ({ id: `c:${b.id}`, label: `${b.contact} · ${b.name}`, kind: 'Contacto', alias: `${b.phone} ${b.email}`, run: () => openCompany(b.id) })),
    ...live(db.visits).filter(v => names.has(v.businessId)).map(v => ({ id: `vi:${v.id}`, label: `${names.get(v.businessId)} · ${v.date}`, kind: 'Visita', alias: `${v.responsible} ${v.objective ?? ''} ${v.result} ${v.status}`, run: () => openCompany(v.businessId) })),
    ...live(db.opportunities).filter(o => names.has(o.businessId)).map(o => ({ id: `o:${o.id}`, label: `${names.get(o.businessId)} · ${o.service}`, kind: 'Oportunidade', alias: `${phaseOf(o)} ${o.need ?? ''} ${o.owner ?? ''}`, run: () => openCompany(o.businessId) })),
    ...live(db.tasks).map(t => ({ id: `t:${t.id}`, label: t.title, kind: 'Tarefa', alias: `${t.owner ?? ''} ${priorityOf(t)}`, run: () => { setQ(''); go('tarefas'); } })),
    ...owners.map(n => ({ id: `r:${n}`, label: n, kind: 'Responsável', alias: '', run: () => { setQ(''); go('tarefas'); } })),
  ];
  const found = q.trim().length < 2 ? [] : records().filter(x => norm(`${x.label} ${x.alias}`).includes(norm(q)));
  const hits = q.trim().length < 2 ? [] : [
    ...companies.filter(b => norm(b.name).includes(norm(q))).map(b => ({ label: b.name, kind: 'Empresa', run: () => { setOpen(b.id); setQ(''); if (b.lat !== null) setFocus({ point: [b.lng!, b.lat], n: Date.now() }); } })),
    ...DISTRICTS.filter(d => norm(d.name).includes(norm(q))).map(d => ({ label: d.name, kind: 'Distrito', run: () => show({ district: d.name }) })),
    ...bairros().filter(b => norm(b).includes(norm(q))).map(b => ({ label: b, kind: 'Bairro', run: () => show({ bairro: b }) })),
    ...(layers.streets?.data.features || []).filter(f => norm(f.properties!.name).includes(norm(q))).map(f => ({ label: `${f.properties!.name} ${f.properties!.bairro}`, kind: 'Rua', run: () => show({ street: f.properties!.key }) })),
    ...found,
  ].slice(0, 12);

  useEffect(() => {
    const now = { page, openId, sel }, before = current.current;
    if (JSON.stringify(now) === JSON.stringify(before)) return;
    if (!going.current) history.current = [...history.current, before].slice(-30);
    going.current = false; current.current = now; setDepth(history.current.length); write('place', { page, sel });
  }, [page, openId, sel]);
  const back = () => {
    const last = history.current.pop(); if (!last) return;
    going.current = true; setPage(last.page); setOpen(last.openId); setSel(last.sel);
    if (last.page === 'mapa' && last.sel) setFocus({ ...last.sel, n: Date.now() });
  };
  const addCompany = (s: Sel) => { setPreset(s); setSel(undefined); setOpen(''); setPage('registar'); };
  const markZone = () => { setPage('mapa'); setOpen(''); setSel(undefined); setMarkNow(Date.now()); };
  const fullscreen = () => {
    const next = !full; setFull(next);
    if (next) { setPage('mapa'); setOpen(''); setSel(undefined); document.documentElement.requestFullscreen?.().catch(() => {}); }
    else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  };
  const exportData = () => download(`maputo360-${today()}.json`, JSON.stringify(db, null, 2), 'application/json');
  const saveView = () => {
    const name = prompt('Nome da vista')?.trim(); if (!name) return;
    const next = [...views.filter(v => v.name !== name), { name, page, sel, ...camera.current }]; setViews(next); write('views', next);
  };
  const openView = (v: View) => { setPage((v.page as Page) in PAGES ? (v.page as Page) : 'mapa'); setOpen(''); setSel(v.sel); setRestore({ camera: v.camera, layers: v.layers, n: Date.now() }); };
  const commands: Command[] = !palette ? [] : [
    ...DISTRICTS.map(d => ({ id: `d:${d.name}`, label: `Abrir ${d.name}`, kind: 'Distrito', run: () => show({ district: d.name }) })),
    ...SIDE.map(p => ({ id: `p:${p}`, label: PAGES[p], kind: 'Módulo', alias: 'abrir ir para', run: () => go(p) })),
    { id: 'a:empresa', label: sel?.district ? `Adicionar empresa em ${sel.bairro || sel.district}` : 'Adicionar empresa', kind: 'Acção', alias: 'registar novo negocio', run: () => addCompany(sel ?? {}) },
    { id: 'a:zona', label: 'Marcar zona', kind: 'Acção', run: markZone },
    { id: 'a:ecra', label: 'Ecrã completo do mapa', kind: 'Acção', run: fullscreen },
    { id: 'a:exportar', label: 'Exportar cópia dos dados', kind: 'Acção', alias: 'descarregar', run: exportData },
    { id: 'a:vista', label: 'Guardar vista actual', kind: 'Acção', run: saveView },
    { id: 'a:atalhos', label: 'Atalhos de teclado', kind: 'Ajuda', run: () => setHelp(true) },
    ...views.map(v => ({ id: `v:${v.name}`, label: v.name, kind: 'Vista guardada', run: () => openView(v) })),
    ...views.map(v => ({ id: `x:${v.name}`, label: `Apagar vista ${v.name}`, kind: 'Vista guardada', run: () => { const next = views.filter(x => x.name !== v.name); setViews(next); write('views', next); } })),
    ...bairros().map(b => ({ id: `b:${b}`, label: b, kind: 'Bairro', alias: 'abrir', run: () => show({ bairro: b }) })),
    ...records(),
    ...companies.map(b => ({ id: `e:${b.id}`, label: b.name, kind: 'Empresa', alias: `${b.bairro} ${b.sector} ${b.contact} ${b.phone} ${b.street}`, run: () => setOpen(b.id) })),
  ];
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = e => {
    const mod = e.ctrlKey || e.metaKey, key = e.key.toLowerCase();
    if (mod && key === 'k') { e.preventDefault(); setPalette(!palette); return; }
    if (e.key === 'Escape') { if (palette || help) { setPalette(false); setHelp(false); } else if (full) fullscreen(); else if (openId || sel) { setOpen(''); setSel(undefined); } return; }
    if (mod && e.shiftKey && key === 'e') { e.preventDefault(); exportData(); return; }
    if (mod || e.altKey || palette || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
    if (e.key === '/') { e.preventDefault(); setPage('mapa'); setOpen(''); setTimeout(() => document.querySelector<HTMLInputElement>('.search input')?.focus(), 50); }
    else if (key === 'm') go('mapa'); else if (key === 'f') fullscreen(); else if (e.key === '?') setHelp(true);
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const resize = (e: React.PointerEvent) => {
    const move = (ev: PointerEvent) => { const w = Math.round(Math.min(Math.max(innerWidth - ev.clientX, 320), innerWidth * 0.65)); setWidth(w); write('width', w); };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    e.preventDefault(); addEventListener('pointermove', move); addEventListener('pointerup', up);
  };

  const content = () => {
    if (openId) return <BusinessDetail key={openId} {...ctx} id={openId} back={() => setOpen('')} />;
    switch (page) {
      case 'geral': return <Center {...ctx} show={show} go={p => go(p as Page)} />;
      case 'inteligencia': return <Workspace {...ctx} />;
      case 'decisoes': return <Decisions {...ctx} />;
      case 'tarefas': return <Tasks {...ctx} />;
      case 'expansao': return <Expansion {...ctx} show={show} />;
      case 'distritos': return <Districts {...ctx} show={show} listCompanies={listCompanies} />;
      case 'bairros': return <Neighbourhoods {...ctx} show={show} listCompanies={listCompanies} />;
      case 'ruas': return <Streets {...ctx} show={show} listCompanies={listCompanies} setLayers={setLayers} view={view} />;
      case 'empresas': return <Companies key={JSON.stringify(filter)} {...ctx} initial={filter} />;
      case 'registar': return <BusinessForm key={JSON.stringify(preset)} {...ctx} preset={preset?.district ? { district: preset.district, bairro: preset.bairro ?? '' } : undefined} done={id => { setPreset(undefined); setPage('empresas'); setOpen(id); }} />;
      case 'prospeccao': return <Prospecting {...ctx} />;
      case 'oportunidades': return <Pipeline {...ctx} />;
      case 'custos': return <Costs {...ctx} />;
      case 'relatorios': return <Reports {...ctx} />;
      case 'config': return <Settings {...ctx} setLayers={setLayers} />;
      case 'mais': return <div className="stack"><h1>Mais</h1><div className="grid">{MORE.map(p => <button key={p} className="card tile" onClick={() => go(p)}>{PAGES[p]}</button>)}</div></div>;
      default: {
        if (!sel) return null;
        const panelBody = <TerritoryPanel key={JSON.stringify(sel)} {...ctx} sel={sel} listCompanies={listCompanies} show={show} setLayers={setLayers} />;
        return sel.street || !sel.district ? panelBody : <TerritoryContext key={JSON.stringify(sel)} {...ctx} sel={sel} listCompanies={listCompanies} addCompany={addCompany} markZone={markZone}>{panelBody}</TerritoryContext>;
      }
    }
  };
  const onMap = page === 'mapa';
  const panel = !onMap || openId || sel;
  const nav = (list: Page[], cls: string) => <nav aria-label="Janelas" className={cls}>{list.map(p => <button key={p} aria-current={page === p || (p === 'mais' && MORE.includes(page)) ? 'page' : undefined} onClick={() => go(p)}>{ICON[p] && <i aria-hidden>{ICON[p]}</i>}<span>{PAGES[p]}</span></button>)}</nav>;

  const company = openId ? companies.find(b => b.id === openId) : undefined;
  const where: Sel = company ? { district: company.district, bairro: company.bairro } : sel ?? {};
  return <div className={full ? 'app immersive' : 'app'} style={{ '--panel': `${width}px` } as React.CSSProperties}>
    <aside className="side"><div className="brand">MULT TRADE<small>MAPUTO 360°</small></div><button className="btn command" onClick={() => setPalette(true)}>Comandos <kbd>⌘K</kbd></button>{nav(SIDE, 'sidenav')}</aside>
    <main>
      {error && <div role="alert" className="alert">{error}</div>}
      <div className={onMap ? 'mappage' : 'mappage off'}>
        <MapView restore={restore} onCamera={(c, l) => { camera.current = { camera: c, layers: l }; }} markNow={markNow} fullscreen={fullscreen} marks={marks} saveMark={(m, log) => save(upsert(db, 'marks', m, log))} statuses={statuses} flags={flags} surveys={surveys} selected={onMap ? sel : undefined} businesses={companies} layers={layers} focus={focus} onOpen={setOpen} onSelect={s => show(s)} onView={setView} />
        <div className="search">
          <button className="btn cmd" aria-label="Comandos" onClick={() => setPalette(true)}>⌘</button>
          <input type="search" aria-label="Pesquisa geográfica" placeholder="Pesquisar empresa, rua, bairro…" value={q} onChange={e => setQ(e.target.value)} />
          {hits.length > 0 && <div className="card results">{hits.map((h, i) => <button key={i} onClick={h.run}><span>{h.label}</span><small>{h.kind}</small></button>)}</div>}
          <div className="chips">{DISTRICTS.map(d => <button key={d.code} className={sel?.district === d.name ? 'on' : ''} onClick={() => show({ district: d.name })}><i style={{ background: STATUS[statuses.districts[d.name]].color }} />{d.name}</button>)}</div>
        </div>
      </div>
      {panel && <section className={onMap ? 'panel' : 'page'} key={page + openId}>
        {onMap && <button className="close btn" aria-label="Fechar painel" onClick={() => { setOpen(''); setSel(undefined); }}>✕</button>}
        {onMap && <div className="resizer" role="separator" aria-label="Redimensionar painel" onPointerDown={resize} />}
        <div className="inner">
          <div className="trail">{depth > 0 && <button className="btn" onClick={back}>← Voltar</button>}{(where.district || company) && <Crumbs sel={where} company={company?.name} go={s => (s ? show(s) : go('mapa'))} />}</div>
          {content()}</div>
      </section>}
    </main>
    {nav(BOTTOM, 'bottom')}
    {!onMap && <button className="btn fab" aria-label="Comandos" onClick={() => setPalette(true)}>⌘</button>}
    {full && <button className="btn exit" onClick={fullscreen}>Sair do ecrã completo</button>}
    {palette && <Palette commands={commands} close={() => setPalette(false)} />}
    {help && <Help close={() => setHelp(false)} />}
  </div>;
}
