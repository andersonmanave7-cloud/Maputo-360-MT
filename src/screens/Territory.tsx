import { useState } from 'react';
import { DISTRICTS, norm } from '../data/territory';
import { now, uid } from '../lib/store';
import { Layer, Layers, fetchStreets, saveLayer } from '../lib/geo';
import { active, metrics, monthly, mzn, pct } from '../lib/metrics';
import { Bars, Input, Select, Stat } from '../components/ui';
import { Ctx } from './Companies';

export type Sel = { district?: string; bairro?: string; street?: string };
type Nav = { show: (s: Sel) => void; listCompanies: (s: Sel) => void };

export function TerritoryPanel({ db, layers, sel, listCompanies }: Ctx & { sel: Sel; listCompanies: (s: Sel) => void }) {
  if (sel.street) {
    const f = layers.streets?.data.features.find(x => x.properties!.key === sel.street); if (!f) return null;
    const p = f.properties!; const n = active(db).filter(b => norm(b.street) === norm(p.name) && (!p.bairro || b.bairro === p.bairro)).length;
    return <div className="stack"><h1>{p.name}</h1><p className="hint">{[p.bairro, p.district].filter(Boolean).join(' · ') || 'Bairro por classificar'} · {p.survey}</p><Stat label="Estabelecimentos registados" value={n} /><button className="btn go" onClick={() => listCompanies({ street: p.name })}>Ver empresas</button></div>;
  }
  const name = sel.bairro || sel.district!; const m = metrics(db, sel);
  const time = monthly(db, sel.district);
  return <div className="stack">
    <h1>{name}</h1>
    <p className="hint">{sel.bairro ? DISTRICTS.find(d => d.bairros.includes(sel.bairro!))?.name : `Código ${DISTRICTS.find(d => d.name === name)?.code}`} · fonte: registos da MULT TRADE (não é o universo de empresas)</p>
    <div className="grid">
      <Stat label="Empresas identificadas" value={m.companies} /><Stat label="Visitadas" value={m.visited} /><Stat label="Por visitar" value={m.toVisit} /><Stat label="Visitas feitas" value={m.visits} />
      <Stat label="Oportunidades abertas" value={m.open} /><Stat label="Clientes" value={m.clients} /><Stat label="Conversão (clientes ÷ visitadas)" value={pct(m.conversion)} /><Stat label="Cobertura (visitadas ÷ identificadas)" value={pct(m.coverage)} />
      <Stat label="Valor esperado (estimativa)" value={m.open ? mzn(m.expected) : null} /><Stat label="Despesa" value={m.hasCost ? mzn(m.cost) : null} />
    </div>
    <h2>Empresas por sector</h2><Bars rows={m.sectors} />
    {!sel.bairro && <><h2>Evolução mensal: visitas</h2><Bars rows={time.map(([k, v]) => [k, v.visits])} /><h2>Evolução mensal: registos</h2><Bars rows={time.map(([k, v]) => [k, v.companies])} /></>}
    <button className="btn go" onClick={() => listCompanies(sel)}>Ver empresas</button>
  </div>;
}

export function Districts({ db, layers, show }: Ctx & Nav) {
  return <div className="stack"><h1>Distritos</h1><p className="hint">7 distritos municipais. {layers.districts ? `Limites: ${layers.districts.source} (por validar).` : 'Limites geográficos ainda não importados.'}</p>
    {DISTRICTS.map(d => { const m = metrics(db, { district: d.name }); return <button key={d.code} className="card item between" onClick={() => show({ district: d.name })}><span><b>{d.name}</b><small>{d.code} · {d.bairros.length} bairros · {m.visits} visitas · {m.open} oportunidades</small></span><b>{m.companies}</b></button>; })}</div>;
}

export function Neighbourhoods({ db, save, layers, bairros, show }: Ctx & Nav) {
  const [district, setDistrict] = useState(''); const [q, setQ] = useState(''); const [name, setName] = useState('');
  const known = new Set((layers.bairros?.data.features || []).map(f => f.properties!.name));
  const all = DISTRICTS.flatMap(d => bairros(d.name).map(b => ({ b, d }))).filter(x => (!district || x.d.name === district) && norm(x.b).includes(norm(q)));
  const exists = DISTRICTS.some(d => bairros(d.name).some(b => norm(b) === norm(name)));
  return <div className="stack"><h1>Bairros</h1>
    <p className="hint">{DISTRICTS.flatMap(d => bairros(d.name)).length} no catálogo (lista herdada, por confirmar com o Conselho Municipal).</p>
    <input type="search" aria-label="Pesquisar bairro" placeholder="Pesquisar bairro" value={q} onChange={e => setQ(e.target.value)} />
    <Select value={district} onChange={setDistrict} options={DISTRICTS.map(d => d.name)} placeholder="Todos os distritos" />
    {district && <div className="card stack"><Input label={`Acrescentar bairro a ${district}`} value={name} onChange={setName} /><button className="btn" disabled={!name.trim() || exists} onClick={() => save({ ...db, extraBairros: [...db.extraBairros, { id: uid(), district, name: name.trim() }], log: [...db.log, { at: now(), text: `Bairro acrescentado: ${name.trim()}` }] }) && setName('')}>Acrescentar</button></div>}
    {all.map(({ b, d }) => <button key={d.code + b} className="card item between" onClick={() => show({ bairro: b, district: d.name })}><span><b>{b}</b><small>{d.name} · {d.code}-{String(bairros(d.name).indexOf(b) + 1).padStart(2, '0')} · {known.has(b) ? 'com polígono' : 'sem polígono validado'}</small></span><b>{metrics(db, { bairro: b }).companies}</b></button>)}
  </div>;
}

export function Streets({ db, layers, setLayers, view, show }: Ctx & Nav & { setLayers: (l: Layers) => void; view?: [number, number, number, number] }) {
  const [q, setQ] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const feats = layers.streets?.data.features || [];
  const list = feats.filter(f => norm(`${f.properties!.name} ${f.properties!.bairro} ${f.properties!.district}`).includes(norm(q)));
  const store = async (l: Layer) => { await saveLayer('streets', l); setLayers({ ...layers, streets: l }); };
  const pull = async () => {
    setBusy(true); setMsg('A pedir ruas ao OpenStreetMap…');
    try { if (!view) throw new Error('Abra primeiro o Mapa e aproxime a zona a levantar.'); const l = await fetchStreets(view, layers); await store(l); setMsg(`Catálogo com ${l.data.features.length} ruas.`); }
    catch (e: any) { setMsg(e.message); }
    setBusy(false);
  };
  return <div className="stack"><h1>Ruas</h1>
    <p className="hint">Aproxime o mapa a um bairro e importe as ruas com nome dessa área.</p>
    <button className="btn go" disabled={busy} onClick={pull}>Importar ruas da área do mapa</button>
    {msg && <p role="status" className="hint">{msg}</p>}
    <input type="search" aria-label="Pesquisar rua" placeholder="Pesquisar rua" value={q} onChange={e => setQ(e.target.value)} />
    {!feats.length && <p className="card hint">Nenhuma rua no catálogo.</p>}
    {layers.streets && <p className="hint">{list.length} ruas · {layers.streets.source}</p>}
    {list.slice(0, 100).map(f => { const p = f.properties!; const n = active(db).filter(b => norm(b.street) === norm(p.name) && (!p.bairro || b.bairro === p.bairro)).length; return <div className="card stack" key={p.key}>
      <button className="link" onClick={() => show({ street: p.key })}><b>{p.name}</b><small>{[p.bairro, p.district].filter(Boolean).join(' · ') || 'Por classificar'} · {n} empresas</small></button>
      <Select value={p.survey} options={['Por levantar', 'Em curso', 'Levantada']} onChange={survey => store({ ...layers.streets!, data: { type: 'FeatureCollection', features: feats.map(x => x === f ? { ...x, properties: { ...p, survey } } : x) } })} />
    </div>; })}
  </div>;
}
