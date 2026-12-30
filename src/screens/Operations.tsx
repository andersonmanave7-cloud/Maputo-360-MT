import { useState } from 'react';
import { COST_CATEGORIES, STAGES } from '../types';
import { DISTRICTS } from '../data/territory';
import { districtOf, live, today, upsert } from '../lib/store';
import { active, metrics, mzn, pct } from '../lib/metrics';
import { Input, Select, Stat } from '../components/ui';
import { Ctx } from './Companies';

export function Prospecting({ db, open }: Ctx) {
  const names = new Map(active(db).map(b => [b.id, b]));
  const visits = live(db.visits).filter(v => names.has(v.businessId));
  const t = today();
  const planned = visits.filter(v => v.status === 'agendada').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const last = new Map<string, (typeof visits)[number]>();
  visits.filter(v => v.status === 'realizada').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).forEach(v => last.set(v.businessId, v));
  const follow = [...last.values()].filter(v => v.nextDate).sort((a, b) => a.nextDate.localeCompare(b.nextDate));
  const done = visits.filter(v => v.status === 'realizada').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  const row = (id: string, key: string, date: string, extra: string) => <button key={key} className="card item between" onClick={() => open(id)}><span><b>{names.get(id)!.name}</b><small>{extra}</small></span><span className={date < t ? 'badc' : date === t ? 'warn' : 'soft'}>{date}</span></button>;
  return <div className="stack">
    <h1>Prospecção</h1>
    <p className="hint">Para registar ou agendar uma visita, abra a empresa.</p>
    <h2>Agenda</h2>{!planned.length && <p className="hint">Sem visitas agendadas.</p>}
    {planned.map(v => row(v.businessId, v.id, v.date, [v.time, v.responsible].filter(Boolean).join(' · ')))}
    <h2>Seguimentos</h2>{!follow.length && <p className="hint">Sem seguimentos marcados.</p>}
    {follow.map(v => row(v.businessId, v.id, v.nextDate, v.nextAction))}
    <h2>Pipeline</h2>
    {STAGES.map(s => { const l = active(db).filter(b => b.stage === s); return <details key={s} className="card"><summary><span>{s}</span><b>{l.length}</b></summary>{l.map(b => <button key={b.id} className="btn full" onClick={() => open(b.id)}>{b.name}</button>)}</details>; })}
    <h2>Visitas realizadas</h2>{!done.length && <p className="hint">Ainda nenhuma.</p>}
    {done.map(v => row(v.businessId, v.id, v.date, [v.responsible, v.result].filter(Boolean).join(' · ')))}
  </div>;
}

export function Opportunities({ db, open }: Ctx) {
  const names = new Map(active(db).map(b => [b.id, b.name]));
  const list = live(db.opportunities).filter(o => names.has(o.businessId));
  const m = metrics(db);
  return <div className="stack">
    <h1>Oportunidades</h1>
    <div className="grid"><Stat label="Pipeline aberto" value={mzn(m.pipeline)} /><Stat label="Valor esperado (hipótese)" value={m.open ? mzn(m.expected) : null} /><Stat label="Contratado" value={mzn(m.contracted)} /><Stat label="Recebido" value={mzn(m.received)} /></div>
    {!list.length && <p className="card hint">Crie a primeira oportunidade na ficha de uma empresa.</p>}
    {(['aberta', 'ganha', 'perdida'] as const).map(s => list.some(o => o.status === s) && <div className="stack" key={s}><h2>{s}</h2>{list.filter(o => o.status === s).map(o => <button key={o.id} className="card item between" onClick={() => open(o.businessId)}><span><b>{names.get(o.businessId)}</b><small>{o.service} · {o.probability}%</small></span><b>{mzn(o.value)}</b></button>)}</div>)}
  </div>;
}

export function Costs({ db, save, bairros }: Ctx) {
  const blank = { date: today(), category: COST_CATEGORIES[0], amount: '', district: '', bairro: '', visitId: '', responsible: '', note: '' };
  const [f, setF] = useState(blank);
  const names = new Map(active(db).map(b => [b.id, b.name]));
  const visits = live(db.visits).filter(v => names.has(v.businessId)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 50);
  const label = (v: (typeof visits)[number]) => `${v.date} · ${names.get(v.businessId)} · ${v.id.slice(-4)}`;
  const m = metrics(db);
  const valid = +f.amount > 0 && f.bairro && f.date;
  return <div className="stack">
    <h1>Custos de prospecção</h1>
    <div className="grid"><Stat label="Total gasto" value={m.hasCost ? mzn(m.cost) : null} /><Stat label="Custo por visita" value={mzn(m.costPerVisit)} /><Stat label="Por empresa identificada" value={mzn(m.costPerCompany)} /><Stat label="Por oportunidade" value={mzn(m.costPerOpportunity)} /><Stat label="Por cliente adquirido" value={mzn(m.cac)} /><Stat label="Rentabilidade (contratado)" value={pct(m.roi)} /></div>
    <div className="card stack">
      <Input label="Data" type="date" value={f.date} onChange={date => setF({ ...f, date })} />
      <Select label="Categoria" value={f.category} onChange={category => setF({ ...f, category })} options={COST_CATEGORIES} />
      <Input label="Valor (MZN)" type="number" inputMode="decimal" value={f.amount} onChange={amount => setF({ ...f, amount })} />
      <Select label="Distrito" value={f.district} onChange={district => setF({ ...f, district, bairro: '' })} options={DISTRICTS.map(d => d.name)} placeholder="Todos" />
      <Select label="Bairro *" value={f.bairro} onChange={bairro => setF({ ...f, bairro, district: districtOf(bairro) || f.district })} options={bairros(f.district)} placeholder="Escolher" />
      <Select label="Visita associada" value={visits.find(v => v.id === f.visitId) ? label(visits.find(v => v.id === f.visitId)!) : ''} onChange={x => setF({ ...f, visitId: visits.find(v => label(v) === x)?.id || '' })} options={visits.map(label)} placeholder="Nenhuma" />
      <Input label="Responsável" value={f.responsible} onChange={responsible => setF({ ...f, responsible })} />
      <Input label="Actividade / nota" value={f.note} onChange={note => setF({ ...f, note })} />
      <button className="btn go" disabled={!valid} onClick={() => save(upsert(db, 'expenses', { ...f, amount: +f.amount }, `Despesa ${f.category}`)) && setF({ ...blank, district: f.district, bairro: f.bairro })}>Gravar despesa</button>
    </div>
    {live(db.expenses).sort((a, b) => b.date.localeCompare(a.date)).map(e => <div className="card row between" key={e.id}><span><b>{e.category} · {mzn(e.amount)}</b><small className="block">{[e.date, e.bairro, e.responsible, e.note].filter(Boolean).join(' · ')}</small></span><button className="btn" aria-label="Apagar despesa" onClick={() => confirm('Apagar esta despesa?') && save(upsert(db, 'expenses', { id: e.id, deleted: true }, 'Despesa apagada'))}>✕</button></div>)}
  </div>;
}
