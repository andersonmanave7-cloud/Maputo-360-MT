import { useCallback, useEffect, useMemo, useState } from 'react';
import { DB } from './types';
import { DISTRICTS, norm } from './data/territory';
import { load, persist, upsert } from './lib/store';
import { Layers, loadLayers } from './lib/geo';
import { active } from './lib/metrics';
import { assess, bairrosOf, STATUS, Status } from './lib/expansion';
import { fetchMozgis, fetchOsmBoundaries, saveLayer } from './lib/geo';
import { Expansion } from './screens/Expansion';
import { live } from './lib/store';
import MapView, { Focus } from './components/MapView';
import { BusinessDetail, BusinessForm, Companies, Ctx } from './screens/Companies';
import { Costs, Opportunities, Prospecting } from './screens/Operations';
import { Districts, Neighbourhoods, Sel, Streets, TerritoryPanel } from './screens/Territory';
import { Overview, Reports, Settings } from './screens/Admin';

const PAGES = { geral: 'Visão geral', mapa: 'Mapa', expansao: 'Expansão', distritos: 'Distritos', bairros: 'Bairros', ruas: 'Ruas', empresas: 'Empresas', registar: 'Registar', prospeccao: 'Prospecção', oportunidades: 'Oportunidades', custos: 'Custos', relatorios: 'Relatórios', config: 'Configurações', mais: 'Mais' } as const;
type Page = keyof typeof PAGES;
const ICON: Partial<Record<Page, string>> = { mapa: '◎', prospeccao: '➚', registar: '＋', empresas: '▦', mais: '≡' };
const BOTTOM: Page[] = ['mapa', 'prospeccao', 'registar', 'empresas', 'mais'];
const SIDE: Page[] = ['geral', 'mapa', 'expansao', 'distritos', 'bairros', 'ruas', 'empresas', 'registar', 'prospeccao', 'oportunidades', 'custos', 'relatorios', 'config'];
const MORE: Page[] = ['geral', 'expansao', 'distritos', 'bairros', 'ruas', 'oportunidades', 'custos', 'relatorios', 'config'];

export default function App() {
  const [initial] = useState(load);
  const [db, setDb] = useState<DB>(initial.db);
  const [error, setError] = useState(initial.error);
  const [layers, setLayers] = useState<Layers>({});
  const [page, setPage] = useState<Page>('mapa');
  const [openId, setOpen] = useState('');
  const [sel, setSel] = useState<Sel>();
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
    try { persist(next); setDb(next); setError(''); return true; }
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
    const done = new Set(visits.filter(v => v.status === 'realizada').map(v => v.businessId)), pending = new Set(visits.filter(v => v.status === 'agendada').map(v => v.businessId));
    const opp = new Set(live(db.opportunities).filter(o => o.status === 'aberta').map(o => o.businessId));
    return Object.fromEntries(companies.map(b => [b.id, { verified: b.validation === 'Verificada', opportunity: opp.has(b.id), visited: done.has(b.id), pending: pending.has(b.id) }]));
  }, [db, companies]);
  const marks = useMemo(() => live(db.marks), [db.marks]);
  const surveys = useMemo(() => Object.fromEntries(live(db.surveys).map(s => [s.id, s.survey])), [db.surveys]);
  const go = (p: Page) => { setPage(p); setOpen(''); setSel(undefined); if (p === 'empresas') setFilter({}); };
  const show = (s: Sel, point?: [number, number]) => {
    const full = s.bairro && !s.district ? { ...s, district: DISTRICTS.find(d => bairros(d.name).includes(s.bairro!))?.name } : s;
    setPage('mapa'); setOpen(''); setSel(full.district || full.bairro || full.street ? full : undefined); setFocus({ ...full, point, n: Date.now() }); setQ('');
  };
  const listCompanies = (s: Sel) => { setFilter(s); setSel(undefined); setOpen(''); setPage('empresas'); };
  const ctx: Ctx = { db, save, layers, bairros, open: setOpen };

  const hits = q.trim().length < 2 ? [] : [
    ...companies.filter(b => norm(b.name).includes(norm(q))).map(b => ({ label: b.name, kind: 'Empresa', run: () => { setOpen(b.id); setQ(''); if (b.lat !== null) setFocus({ point: [b.lng!, b.lat], n: Date.now() }); } })),
    ...DISTRICTS.filter(d => norm(d.name).includes(norm(q))).map(d => ({ label: d.name, kind: 'Distrito', run: () => show({ district: d.name }) })),
    ...bairros().filter(b => norm(b).includes(norm(q))).map(b => ({ label: b, kind: 'Bairro', run: () => show({ bairro: b }) })),
    ...(layers.streets?.data.features || []).filter(f => norm(f.properties!.name).includes(norm(q))).map(f => ({ label: `${f.properties!.name} ${f.properties!.bairro}`, kind: 'Rua', run: () => show({ street: f.properties!.key }) })),
  ].slice(0, 8);

  const content = () => {
    if (openId) return <BusinessDetail key={openId} {...ctx} id={openId} back={() => setOpen('')} />;
    switch (page) {
      case 'geral': return <Overview {...ctx} />;
      case 'expansao': return <Expansion {...ctx} show={show} />;
      case 'distritos': return <Districts {...ctx} show={show} listCompanies={listCompanies} />;
      case 'bairros': return <Neighbourhoods {...ctx} show={show} listCompanies={listCompanies} />;
      case 'ruas': return <Streets {...ctx} show={show} listCompanies={listCompanies} setLayers={setLayers} view={view} />;
      case 'empresas': return <Companies key={JSON.stringify(filter)} {...ctx} initial={filter} />;
      case 'registar': return <BusinessForm {...ctx} done={id => { setPage('empresas'); setOpen(id); }} />;
      case 'prospeccao': return <Prospecting {...ctx} />;
      case 'oportunidades': return <Opportunities {...ctx} />;
      case 'custos': return <Costs {...ctx} />;
      case 'relatorios': return <Reports {...ctx} />;
      case 'config': return <Settings {...ctx} setLayers={setLayers} />;
      case 'mais': return <div className="stack"><h1>Mais</h1><div className="grid">{MORE.map(p => <button key={p} className="card tile" onClick={() => go(p)}>{PAGES[p]}</button>)}</div></div>;
      default: return sel ? <TerritoryPanel key={JSON.stringify(sel)} {...ctx} sel={sel} listCompanies={listCompanies} show={show} setLayers={setLayers} /> : null;
    }
  };
  const onMap = page === 'mapa';
  const panel = !onMap || openId || sel;
  const nav = (list: Page[], cls: string) => <nav aria-label="Janelas" className={cls}>{list.map(p => <button key={p} aria-current={page === p || (p === 'mais' && MORE.includes(page)) ? 'page' : undefined} onClick={() => go(p)}>{ICON[p] && <i aria-hidden>{ICON[p]}</i>}<span>{PAGES[p]}</span></button>)}</nav>;

  return <div className="app">
    <aside className="side"><div className="brand">MULT TRADE<small>MAPUTO 360°</small></div>{nav(SIDE, 'sidenav')}</aside>
    <main>
      {error && <div role="alert" className="alert">{error}</div>}
      <div className={onMap ? 'mappage' : 'mappage off'}>
        <MapView marks={marks} saveMark={(m, log) => save(upsert(db, 'marks', m, log))} statuses={statuses} flags={flags} surveys={surveys} selected={onMap ? sel : undefined} businesses={companies} layers={layers} focus={focus} onOpen={setOpen} onSelect={s => show(s)} onView={setView} />
        <div className="search">
          <input type="search" aria-label="Pesquisa geográfica" placeholder="Pesquisar empresa, rua, bairro…" value={q} onChange={e => setQ(e.target.value)} />
          {hits.length > 0 && <div className="card results">{hits.map((h, i) => <button key={i} onClick={h.run}><span>{h.label}</span><small>{h.kind}</small></button>)}</div>}
          <div className="chips">{DISTRICTS.map(d => <button key={d.code} className={sel?.district === d.name ? 'on' : ''} onClick={() => show({ district: d.name })}><i style={{ background: STATUS[statuses.districts[d.name]].color }} />{d.name}</button>)}</div>
        </div>
      </div>
      {panel && <section className={onMap ? 'panel' : 'page'} key={page + openId}>
        {onMap && <button className="close btn" aria-label="Fechar painel" onClick={() => { setOpen(''); setSel(undefined); }}>✕</button>}
        <div className="inner">{content()}</div>
      </section>}
    </main>
    {nav(BOTTOM, 'bottom')}
  </div>;
}
