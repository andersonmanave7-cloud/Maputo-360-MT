import { useState } from 'react';
import { DB, Opportunity, Phase, PHASES, PRIORITIES, Task } from '../types';
import { DISTRICTS } from '../data/territory';
import { live, now, today } from '../lib/store';
import { active, metrics, mzn } from '../lib/metrics';
import { territoryId } from '../lib/expansion';
import { phaseOf, priorityOf, saveTask, setPhase, stateOf } from '../lib/workflow';
import { Field, Input, Select, Stat } from '../components/ui';
import { Ctx } from './Companies';

/** Uma oportunidade: fase, responsável, próxima acção, prazo, motivo de perda e histórico. */
export function OpportunityCard({ db, save, o }: { db: DB; save: (d: DB) => boolean; o: Opportunity }) {
  const phase = phaseOf(o);
  const set = (p: Partial<Opportunity>) => save({ ...db, opportunities: db.opportunities.map(x => (x.id === o.id ? { ...x, ...p, updatedAt: now() } : x)) });
  const keep = (k: 'need' | 'owner' | 'nextAction' | 'lossReason', label: string) => <Field label={label}><input defaultValue={o[k] ?? ''} onBlur={e => e.target.value !== (o[k] ?? '') && set({ [k]: e.target.value })} /></Field>;
  return <div className="card stack opp">
    <div className="row between"><span>{o.service}<small className="block">Aberta a {o.createdAt} · {o.probability}%</small></span><b>{mzn(o.value)}</b></div>
    <Select label="Fase" value={phase} options={PHASES} onChange={p => save(setPhase(db, o.id, p as Phase))} />
    {o.status === 'perdida' && keep('lossReason', 'Motivo da perda')}
    {o.status === 'ganha' && <Field label="Valor já recebido (MZN)"><input type="number" min="0" defaultValue={o.received || ''} onBlur={e => set({ received: Math.max(0, +e.target.value || 0) })} /></Field>}
    <details><summary>Detalhes e histórico</summary><div className="stack">
      {keep('need', 'Necessidade identificada')}{keep('owner', 'Responsável pela oportunidade')}{keep('nextAction', 'Próximo passo')}
      <Field label="Prazo"><input type="date" defaultValue={o.due ?? ''} onBlur={e => e.target.value !== (o.due ?? '') && set({ due: e.target.value })} /></Field>
      {(o.history ?? []).slice().reverse().map((h, i) => <small className="block" key={i}>{new Date(h.at).toLocaleString('pt-PT')} · {h.text}</small>)}
    </div></details>
  </div>;
}

export function Pipeline({ db, save, open }: Ctx) {
  const [district, setDistrict] = useState('');
  const names = new Map(active(db).filter(b => !district || b.district === district).map(b => [b.id, b]));
  const list = live(db.opportunities).filter(o => names.has(o.businessId));
  const m = metrics(db, { district });
  const won = list.filter(o => o.status === 'ganha').length, lost = list.filter(o => o.status === 'perdida').length;
  return <div className="stack">
    <h1>Oportunidades</h1>
    <Select label="Território" value={district} onChange={setDistrict} options={DISTRICTS.map(d => d.name)} placeholder="Toda a cidade" />
    <div className="grid"><Stat label="Pipeline aberto" value={mzn(m.pipeline)} /><Stat label="Valor esperado (hipótese)" value={m.open ? mzn(m.expected) : null} /><Stat label="Contratado" value={mzn(m.contracted)} /><Stat label="Recebido" value={mzn(m.received)} /><Stat label="Taxa de ganho (fechadas)" value={won + lost ? Math.round((won / (won + lost)) * 100) + '%' : null} /><Stat label="Valor médio" value={list.length ? mzn(list.reduce((a, o) => a + o.value, 0) / list.length) : null} /></div>
    {!list.length && <p className="card hint">Crie a primeira oportunidade na ficha de uma empresa.</p>}
    <div className="kanban">{PHASES.map(p => { const col = list.filter(o => phaseOf(o) === p); return <details key={p} className="card column" open={col.length > 0}><summary><span>{p}</span><b>{col.length}</b></summary>
      <small className="block">{mzn(col.reduce((a, o) => a + o.value, 0))}</small>
      {col.map(o => <div className="card stack" key={o.id}><button className="link" onClick={() => open(o.businessId)}><b>{names.get(o.businessId)!.name}</b><small>{o.service} · {mzn(o.value)}</small></button>
        <Select label="Mover para" value={p} options={PHASES} onChange={x => save(setPhase(db, o.id, x as Phase))} /></div>)}
    </details>; })}</div>
  </div>;
}

export function Tasks({ db, save, open, bairros }: Ctx) {
  const blank = { title: '', kind: 'Tarefa', priority: 'Média', owner: '', due: '', district: '', bairro: '', company: '' };
  const [f, setF] = useState(blank);
  const [state, setState] = useState('Abertas'); const [priority, setPriority] = useState(''); const [owner, setOwner] = useState('');
  const companies = active(db);
  const label = (b: (typeof companies)[number]) => `${b.name} · ${b.bairro}`;
  const all = live(db.tasks);
  const owners = [...new Set(all.map(t => t.owner).filter(Boolean))].sort();
  const list = all.filter(t => (state === 'Todas' || (state === 'Abertas' ? !t.done : stateOf(t) === state)) && (!priority || priorityOf(t) === priority) && (!owner || t.owner === owner))
    .sort((a, b) => Number(a.done) - Number(b.done) || PRIORITIES.indexOf(priorityOf(a)) - PRIORITIES.indexOf(priorityOf(b)) || (a.due || '9').localeCompare(b.due || '9'));
  const add = () => {
    const b = companies.find(x => label(x) === f.company);
    const district = b?.district || f.district, bairro = b?.bairro || f.bairro;
    const t: Partial<Task> = { title: f.title.trim(), kind: f.kind === 'Pendência' ? 'pendencia' : 'tarefa', priority: f.priority, owner: f.owner.trim(), due: f.due, businessId: b?.id ?? '', territoryId: district ? territoryId(district, bairro) : '' };
    if (save(saveTask(db, t, 'Criada'))) setF(blank);
  };
  const where = (t: Task) => companies.find(b => b.id === t.businessId)?.name ?? t.territoryId.split(':')[2] ?? DISTRICTS.find(d => t.territoryId === `d:${d.code}`)?.name ?? '';
  return <div className="stack">
    <h1>Tarefas e pendências</h1>
    <div className="card stack">
      <Input label="Título da tarefa" value={f.title} onChange={title => setF({ ...f, title })} />
      <Select label="Natureza" value={f.kind} onChange={kind => setF({ ...f, kind })} options={['Tarefa', 'Pendência']} />
      <Select label="Prioridade" value={f.priority} onChange={p => setF({ ...f, priority: p })} options={PRIORITIES} />
      <Input label="Responsável pela tarefa" value={f.owner} onChange={o => setF({ ...f, owner: o })} />
      <Input label="Prazo da tarefa" type="date" value={f.due} onChange={due => setF({ ...f, due })} />
      <Select label="Empresa ligada" value={f.company} onChange={company => setF({ ...f, company })} options={companies.map(label)} placeholder="Nenhuma" />
      {!f.company && <><Select label="Distrito da tarefa" value={f.district} onChange={district => setF({ ...f, district, bairro: '' })} options={DISTRICTS.map(d => d.name)} placeholder="Nenhum" />
        {f.district && <Select label="Bairro da tarefa" value={f.bairro} onChange={bairro => setF({ ...f, bairro })} options={bairros(f.district)} placeholder="Todo o distrito" />}</>}
      <small className="hint">Uma tarefa aberta num território impede a sua conclusão. Uma pendência crítica fica vermelha no mapa.</small>
      <button className="btn go" disabled={!f.title.trim()} onClick={add}>Criar tarefa</button>
    </div>
    <div className="row wrap"><Select label="Estado" value={state} onChange={setState} options={['Abertas', 'Por fazer', 'Em curso', 'Concluída', 'Todas']} /><Select label="Filtrar prioridade" value={priority} onChange={setPriority} options={PRIORITIES} placeholder="Todas" /><Select label="Filtrar responsável" value={owner} onChange={setOwner} options={owners} placeholder="Todos" /></div>
    {!list.length && <p className="card hint">Sem tarefas neste filtro.</p>}
    {list.map(t => <div className="card stack task" key={t.id}>
      <div className="row between"><span><b>{t.title}</b><small className="block">{[t.kind === 'pendencia' ? 'Pendência' : 'Tarefa', priorityOf(t), stateOf(t), t.owner, t.due && (t.due < today() && !t.done ? `atrasada (${t.due})` : `prazo ${t.due}`), where(t)].filter(Boolean).join(' · ')}</small></span></div>
      <div className="row wrap">
        {!t.done && !t.started && <button className="btn" onClick={() => save(saveTask(db, { id: t.id, started: true }, 'Iniciada'))}>Começar</button>}
        {!t.done && <button className="btn" onClick={() => save(saveTask(db, { id: t.id, done: true, doneAt: now() }, 'Concluída'))}>Concluir</button>}
        {t.done && <button className="btn" onClick={() => save(saveTask(db, { id: t.id, done: false, doneAt: '', started: false }, 'Reaberta'))}>Reabrir</button>}
        {t.businessId && <button className="btn" onClick={() => open(t.businessId)}>Abrir empresa</button>}
      </div>
      <details><summary>Comentários e histórico ({(t.comments ?? []).length})</summary><div className="stack">
        {(t.comments ?? []).map((c, i) => <div key={i} className="event"><small>{new Date(c.at).toLocaleString('pt-PT')}</small><div>{c.text}</div></div>)}
        <input aria-label="Novo comentário" placeholder="Escreva e prima Enter" onKeyDown={e => { const v = e.currentTarget.value.trim(); if (e.key === 'Enter' && v) { if (save(saveTask(db, { id: t.id, comments: [...(t.comments ?? []), { at: now(), text: v }] }, 'Comentada'))) e.currentTarget.value = ''; } }} />
        {(t.history ?? []).map((h, i) => <small className="block" key={i}>{new Date(h.at).toLocaleString('pt-PT')} · {h.text}</small>)}
      </div></details>
    </div>)}
  </div>;
}
