import { useState } from 'react';
import { DISTRICTS, norm } from '../data/territory';
import { now, uid } from '../lib/store';

const SURVEYS = ['Por levantar', 'Em curso', 'Levantada'];
/** Importa ruas e regista-as no catálogo partilhável (sem alterar o estado das que já existem). */
async function importArea(ctx: Ctx & { setLayers: (l: Layers) => void }, bbox: [number, number, number, number]) {
  const l = await fetchStreets(bbox, ctx.layers); await saveLayer('streets', l); ctx.setLayers({ ...ctx.layers, streets: l });
  const known = new Set(ctx.db.surveys.map(s => s.id));
  const add: Survey[] = l.data.features.filter(f => !known.has(f.properties!.key)).map(f => ({ id: f.properties!.key, name: f.properties!.name, district: f.properties!.district, bairro: f.properties!.bairro, survey: 'Por levantar', updatedAt: now() }));
  if (!ctx.save({ ...ctx.db, surveys: [...ctx.db.surveys, ...add], log: [...ctx.db.log, { at: now(), text: `Ruas importadas: ${add.length} novas` }] })) throw new Error('Não foi possível gravar.');
  return `Catálogo actualizado: ${add.length} ruas novas.`;
}
import { Layer, Layers, fetchStreets, saveLayer } from '../lib/geo';
import { active, metrics } from '../lib/metrics';
import { Input, Select } from '../components/ui';
import { Ctx } from './Companies';
import { Badge, Operation } from './Expansion';
import { assess } from '../lib/expansion';
import { live, upsert } from '../lib/store';
import { bounds } from '../lib/geo';
import { Survey } from '../types';

export type Sel = { district?: string; bairro?: string; street?: string };
type Nav = { show: (s: Sel) => void; listCompanies: (s: Sel) => void };

function StreetRow({ db, save, s, show }: Pick<Ctx, 'db' | 'save'> & { s: Survey; show: (x: Sel) => void }) {
  const here = active(db).filter(b => norm(b.street) === norm(s.name) && (!s.bairro || b.bairro === s.bairro));
  const ids = new Set(here.map(b => b.id));
  return <div className="card stack">
    <button className="link" onClick={() => show({ street: s.id })}><b>{s.name}</b><small>{[s.bairro, s.district].filter(Boolean).join(' · ') || 'Por classificar'} · {here.length} empresas · {live(db.visits).filter(v => ids.has(v.businessId) && v.channel === 'Visita' && v.status === 'realizada').length} visitas · {live(db.opportunities).filter(o => ids.has(o.businessId) && o.status === 'aberta').length} oportunidades</small></button>
    <Select value={s.survey} options={SURVEYS} onChange={survey => save(upsert(db, 'surveys', { id: s.id, survey: survey as Survey['survey'] }, `Rua ${s.name} (${s.bairro || s.district}): ${survey}`))} />
  </div>;
}

export function TerritoryPanel(ctx: Ctx & { sel: Sel; listCompanies: (s: Sel) => void; show: (s: Sel) => void; setLayers: (l: Layers) => void }) {
  const { db, save, layers, sel, listCompanies, show } = ctx;
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  if (sel.street) {
    const s = live(db.surveys).find(x => x.id === sel.street); if (!s) return null;
    return <div className="stack"><h1>{s.name}</h1><StreetRow db={db} save={save} s={s} show={show} /><button className="btn go" onClick={() => listCompanies({ street: s.name })}>Ver empresas</button></div>;
  }
  const district = sel.district || DISTRICTS.find(d => ctx.bairros(d.name).includes(sel.bairro!))?.name || '';
  const bairro = sel.bairro || '';
  const streets = live(db.surveys).filter(s => s.bairro === bairro);
  const shape = layers.bairros?.data.features.find(f => f.properties!.name === bairro);
  const pull = async () => {
    setBusy(true); setMsg('A pedir ruas ao OpenStreetMap…');
    try { const [[w, s], [e, n]] = bounds(shape!); setMsg(await importArea(ctx, [w, s, e, n])); } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  };
  return <div className="stack">
    <h1>{bairro || district}</h1>
    <p className="hint">{bairro ? `Bairro de ${district}` : `Distrito municipal · ${DISTRICTS.find(d => d.name === district)?.code}`}</p>
    <Operation key={bairro || district} db={db} save={save} district={district} bairro={bairro} />
    {!bairro && <><h2>Bairros</h2>{ctx.bairros(district).map(b => { const a = assess(db, district, b); return <button key={b} className="card item between" onClick={() => show({ district, bairro: b })}><b>{b}</b><span className="row"><small>{a.progress}%</small><Badge status={a.status} /></span></button>; })}</>}
    {bairro && <><h2>Ruas</h2>
      {shape ? <button className="btn" disabled={busy} onClick={pull}>Importar ruas deste bairro</button> : <p className="hint">Sem polígono do bairro. Importe as ruas em Mais › Ruas.</p>}
      {msg && <p role="status" className="hint">{msg}</p>}
      {!streets.length && <p className="hint">Nenhuma rua conhecida neste bairro.</p>}
      {streets.slice(0, 80).map(s => <StreetRow key={s.id} db={db} save={save} s={s} show={show} />)}
    </>}
    <button className="btn go" onClick={() => listCompanies(sel)}>Ver empresas</button>
  </div>;
}

export function Districts({ db, layers, show }: Ctx & Nav) {
  return <div className="stack"><h1>Distritos</h1><p className="hint">7 distritos municipais. {layers.districts ? `Limites: ${layers.districts.source} (por validar).` : 'Limites geográficos ainda não importados.'}</p>
    {DISTRICTS.map(d => { const m = metrics(db, { district: d.name }); return <button key={d.code} className="card item between" onClick={() => show({ district: d.name })}><span><b>{d.name}</b><small>{d.code} · {d.bairros.length} bairros · {m.visits} visitas · {m.open} oportunidades</small></span><span className="row"><Badge status={assess(db, d.name).status} /><b>{m.companies}</b></span></button>; })}</div>;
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
    {district && <div className="card stack"><Input label={`Acrescentar bairro a ${district}`} value={name} onChange={setName} /><button className="btn" disabled={!name.trim() || exists} onClick={() => save({ ...db, extraBairros: [...db.extraBairros, { id: uid(), district, name: name.trim(), updatedAt: now() }], log: [...db.log, { at: now(), text: `Bairro acrescentado: ${name.trim()}` }] }) && setName('')}>Acrescentar</button></div>}
    {all.map(({ b, d }) => <button key={d.code + b} className="card item between" onClick={() => show({ bairro: b, district: d.name })}><span><b>{b}</b><small>{d.name} · {d.code}-{String(bairros(d.name).indexOf(b) + 1).padStart(2, '0')} · {known.has(b) ? 'com polígono' : 'sem polígono validado'}</small></span><span className="row"><Badge status={assess(db, d.name, b).status} /><b>{metrics(db, { bairro: b }).companies}</b></span></button>)}
  </div>;
}

export function Streets(ctx: Ctx & Nav & { setLayers: (l: Layers) => void; view?: [number, number, number, number] }) {
  const { db, save, layers, view, show } = ctx;
  const [q, setQ] = useState(''); const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false);
  const all = live(db.surveys);
  const list = all.filter(s => norm(`${s.name} ${s.bairro} ${s.district}`).includes(norm(q)));
  const pull = async () => {
    setBusy(true); setMsg('A pedir ruas ao OpenStreetMap…');
    try { if (!view) throw new Error('Abra primeiro o Mapa e aproxime a zona a levantar.'); setMsg(await importArea(ctx, view)); }
    catch (e: any) { setMsg(e.message); }
    setBusy(false);
  };
  return <div className="stack"><h1>Ruas</h1>
    <p className="hint">Aproxime o mapa a um bairro e importe as ruas com nome dessa área.</p>
    <button className="btn go" disabled={busy} onClick={pull}>Importar ruas da área do mapa</button>
    {msg && <p role="status" className="hint">{msg}</p>}
    <input type="search" aria-label="Pesquisar rua" placeholder="Pesquisar rua" value={q} onChange={e => setQ(e.target.value)} />
    {!all.length && <p className="card hint">Nenhuma rua no catálogo.</p>}
    {layers.streets && <p className="hint">{list.length} ruas · {layers.streets.source}</p>}
    {list.slice(0, 100).map(s => <StreetRow key={s.id} db={db} save={save} s={s} show={show} />)}
  </div>;
}
