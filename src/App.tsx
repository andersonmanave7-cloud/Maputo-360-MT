import { useCallback, useEffect, useMemo, useState } from 'react';
import { DB } from './types';
import { DISTRICTS, norm } from './data/territory';
import { load, persist } from './lib/store';
import { Layers, loadLayers } from './lib/geo';
import { active } from './lib/metrics';
import MapView, { Focus } from './components/MapView';
import { BusinessDetail, BusinessForm, Companies, Ctx } from './screens/Companies';
import { Costs, Opportunities, Prospecting } from './screens/Operations';
import { Districts, Neighbourhoods, Sel, Streets, TerritoryPanel } from './screens/Territory';
import { Overview, Reports, Settings } from './screens/Admin';

const PAGES = { geral: 'Visão geral', mapa: 'Mapa', distritos: 'Distritos', bairros: 'Bairros', ruas: 'Ruas', empresas: 'Empresas', registar: 'Registar', prospeccao: 'Prospecção', oportunidades: 'Oportunidades', custos: 'Custos', relatorios: 'Relatórios', config: 'Configurações', mais: 'Mais' } as const;
type Page = keyof typeof PAGES;
const ICON: Partial<Record<Page, string>> = { mapa: '◎', prospeccao: '➚', registar: '＋', empresas: '▦', mais: '≡' };
const BOTTOM: Page[] = ['mapa', 'prospeccao', 'registar', 'empresas', 'mais'];
const SIDE: Page[] = ['geral', 'mapa', 'distritos', 'bairros', 'ruas', 'empresas', 'registar', 'prospeccao', 'oportunidades', 'custos', 'relatorios', 'config'];
const MORE: Page[] = ['geral', 'distritos', 'bairros', 'ruas', 'oportunidades', 'custos', 'relatorios', 'config'];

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

  useEffect(() => { loadLayers().then(setLayers); }, []);
  // Se os dados antigos não puderam ser lidos, não gravamos por cima deles.
  const save = useCallback((next: DB) => {
    if (initial.error) { setError(initial.error); return false; }
    try { persist(next); setDb(next); setError(''); return true; }
    catch { setError('Não foi possível gravar neste dispositivo. Exporte uma cópia e liberte espaço.'); return false; }
  }, []);
  const bairros = useCallback((district?: string) => DISTRICTS.filter(d => !district || d.name === district).flatMap(d => [...d.bairros, ...db.extraBairros.filter(x => x.district === d.name).map(x => x.name)]), [db.extraBairros]);
  const companies = useMemo(() => active(db), [db]);

  const go = (p: Page) => { setPage(p); setOpen(''); setSel(undefined); if (p === 'empresas') setFilter({}); };
  const show = (s: Sel, point?: [number, number]) => { setPage('mapa'); setOpen(''); setSel(s.district || s.bairro || s.street ? s : undefined); setFocus({ ...s, point, n: Date.now() }); setQ(''); };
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
      default: return sel ? <TerritoryPanel {...ctx} sel={sel} listCompanies={listCompanies} /> : null;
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
        <MapView businesses={companies} layers={layers} focus={focus} onOpen={setOpen} onSelect={s => show(s)} onView={setView} />
        <div className="search">
          <input type="search" aria-label="Pesquisa geográfica" placeholder="Pesquisar empresa, rua, bairro…" value={q} onChange={e => setQ(e.target.value)} />
          {hits.length > 0 && <div className="card results">{hits.map((h, i) => <button key={i} onClick={h.run}><span>{h.label}</span><small>{h.kind}</small></button>)}</div>}
          <div className="chips">{DISTRICTS.map(d => <button key={d.code} className={sel?.district === d.name ? 'on' : ''} onClick={() => show({ district: d.name })}>{d.name}</button>)}</div>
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
