import { PLANNED } from '../types';
import { useState } from 'react';
import { DB } from '../types';
import { live, now, today, upsert } from '../lib/store';
import { assess, bairrosOf, criteriaOf, setOperation, start, STATUS, Status, tasksOf, territoryId } from '../lib/expansion';
import { active, metrics } from '../lib/metrics';
import { Input, Stat } from '../components/ui';
import { Ctx } from './Companies';

export const Badge = ({ status, note }: { status: Status; note?: string }) => <span className="badge" style={{ background: STATUS[status].color }}>{STATUS[status].label}{note && ` · ${note}`}</span>;
export const Progress = ({ value, status }: { value: number; status: Status }) => <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}><u style={{ width: `${value}%`, background: STATUS[status].color }} /></div>;

export function Operation({ db, save, district, bairro = '' }: { db: DB; save: (d: DB) => boolean; district: string; bairro?: string }) {
  const a = assess(db, district, bairro);
  const [title, setTitle] = useState(''); const [critical, setCritical] = useState(true); const [due, setDue] = useState('');
  const [who, setWho] = useState('');
  const tasks = tasksOf(db, district, bairro);
  const m = metrics(db, bairro ? { bairro } : { district });
  const companies = active(db).filter(b => (bairro ? b.bairro === bairro : b.district === district));
  const ids = new Set(companies.map(b => b.id));
  const streets = live(db.surveys).filter(s => (bairro ? s.bairro === bairro : s.district === district));
  const add = (kind: 'tarefa' | 'pendencia') => save(upsert(db, 'tasks', { territoryId: territoryId(district, bairro), title: title.trim(), kind, critical: kind === 'pendencia' && critical, done: false, doneAt: '', due }, `${kind === 'pendencia' ? 'Pendência' : 'Tarefa'} em ${bairro || district}: ${title.trim()}`)) && setTitle('');
  const history = db.log.filter(l => l.text.includes(bairro || district)).slice(-12).reverse();
  return <div className="stack">
    <div className="row wrap"><Badge status={a.status} note={a.op?.suspended ? 'suspensa' : undefined} /><b>{a.progress}%</b></div>
    <Progress value={a.progress} status={a.status} />
    {a.stale && <p className="warn hint">Validado antes, mas os critérios deixaram de ser cumpridos. É preciso validar de novo.</p>}
    {a.op?.startedAt && <p className="hint">Início: {a.op.startedAt.slice(0, 10)}{a.op.responsible && ` · Responsável: ${a.op.responsible}`}{a.status === 'COMPLETED' && ` · Validado a ${a.op.validatedAt.slice(0, 10)} por ${a.op.validatedBy || 'não indicado'}`}</p>}
    <Input label="Responsável pela operação" value={who || a.op?.responsible || ''} onChange={setWho} />
    <div className="row wrap">
      {who && who !== a.op?.responsible && <button className="btn" onClick={() => save(setOperation(db, district, bairro, { responsible: who }, 'Responsável definido')) && setWho('')}>Guardar responsável</button>}
      {!a.op?.startedAt && <button className="btn go" onClick={() => save(start(db, district, bairro))}>Iniciar expansão</button>}
      {a.op?.startedAt && !a.op.suspended && <button className="btn" onClick={() => save(setOperation(db, district, bairro, { suspended: true }, 'Expansão suspensa'))}>Suspender</button>}
      {a.op?.suspended && <button className="btn go" onClick={() => save(setOperation(db, district, bairro, { suspended: false }, 'Expansão retomada'))}>Retomar expansão</button>}
      {a.op?.startedAt && a.status !== 'COMPLETED' && <button className="btn" disabled={!a.ready || a.status === 'PENDING'} onClick={() => confirm(`Validar a conclusão de ${bairro || district}?`) && save(setOperation(db, district, bairro, { validatedAt: now(), validatedBy: who || a.op?.responsible || '' }, 'Conclusão validada'))}>Validar conclusão</button>}
      {a.status === 'COMPLETED' && <button className="btn" onClick={() => confirm('Anular a validação?') && save(setOperation(db, district, bairro, { validatedAt: '', validatedBy: '' }, 'Validação anulada'))}>Anular validação</button>}
    </div>
    <h2>Critérios de conclusão</h2>
    <div className="card">{a.checks.map(c => <div className="row between" key={c.label}><span><span className={c.ok ? 'ok' : 'soft'}>{c.ok ? '✓' : '○'}</span> {c.label}</span><small>{c.current}</small></div>)}</div>
    <h2>Pendências e tarefas</h2>
    <div className="card stack">
      <Input label="Descrição" value={title} onChange={setTitle} />
      <Input label="Prazo" type="date" value={due} onChange={setDue} />
      <label className="check"><input type="checkbox" checked={critical} onChange={e => setCritical(e.target.checked)} />Pendência crítica (fica vermelho)</label>
      <div className="row wrap"><button className="btn bad" disabled={!title.trim()} onClick={() => add('pendencia')}>Marcar pendência</button><button className="btn" disabled={!title.trim()} onClick={() => add('tarefa')}>Criar tarefa</button></div>
    </div>
    {tasks.map(t => <div className="card row between" key={t.id}><span className={t.done ? 'soft' : ''}><b>{t.title}</b><small className="block">{t.kind === 'pendencia' ? (t.critical ? 'Pendência crítica' : 'Pendência') : 'Tarefa'}{t.territoryId.startsWith('b:') && !bairro && ` · ${t.territoryId.split(':')[2]}`}{t.due && ` · ${t.due < today() && !t.done ? 'atrasada, ' : ''}prazo ${t.due}`}{t.done && ` · resolvida ${t.doneAt.slice(0, 10)}`}</small></span>
      {!t.done && <button className="btn" onClick={() => save(upsert(db, 'tasks', { id: t.id, done: true, doneAt: now() }, `Resolvida em ${bairro || district}: ${t.title}`))}>Resolver</button>}</div>)}
    <h2>Indicadores</h2>
    <div className="grid">
      <Stat label="Ruas identificadas" value={streets.length} /><Stat label="Ruas levantadas" value={streets.filter(s => s.survey === 'Levantada').length} />
      <Stat label="Empresas identificadas" value={companies.length} /><Stat label="Empresas verificadas" value={companies.filter(b => b.validation === 'Verificada').length} />
      <Stat label="Visitas realizadas" value={m.visits} /><Stat label="Visitas pendentes" value={live(db.visits).filter(v => ids.has(v.businessId) && PLANNED.includes(v.status)).length} />
      <Stat label="Contactos com telefone" value={m.withPhone} /><Stat label="Oportunidades abertas" value={m.open} />
      <Stat label="Tarefas concluídas" value={tasks.filter(t => t.done).length} /><Stat label="Tarefas pendentes" value={tasks.filter(t => !t.done).length} />
    </div>
    <h2>Histórico</h2>
    <div className="card">{history.length ? history.map((l, i) => <div key={i}><small>{new Date(l.at).toLocaleString('pt-PT')}</small> {l.text}</div>) : <small>Sem alterações.</small>}</div>
  </div>;
}

export function Expansion({ db, save, show }: Ctx & { show: (s: { district?: string; bairro?: string }) => void }) {
  const c = criteriaOf(db);
  const field = (k: 'minCompanies' | 'visitedPct' | 'streetsPct' | 'verifiedPct', label: string, max: number) => <Input label={label} type="number" value={c[k]} onChange={v => save(upsert(db, 'criteria', { ...c, [k]: Math.min(max, Math.max(k === 'minCompanies' ? 1 : 0, Math.round(+v) || 0)), id: 'criteria' }, `Critério alterado: ${label}`))} />;
  return <div className="stack"><h1>Expansão</h1>
    <Legend />
    {['KaMpfumu', 'Nlhamankulu', 'KaMaxakeni', 'KaMavota', 'KaMubukwana', 'KaTembe', 'KaNyaka'].map(d => {
      const a = assess(db, d); const list = bairrosOf(db, d).map(b => assess(db, d, b).status);
      return <button key={d} className="card item column" onClick={() => show({ district: d })}>
        <span className="row between"><b>{d}</b><Badge status={a.status} /></span><Progress value={a.progress} status={a.status} />
        <small>{a.progress}% · {list.filter(s => s === 'COMPLETED').length} concluídos · {list.filter(s => s === 'IN_PROGRESS').length} em curso · {list.filter(s => s === 'PENDING').length} com pendências · {list.filter(s => s === 'NOT_STARTED').length} por iniciar</small>
      </button>;
    })}
    <details className="card"><summary>Critérios de conclusão (configuráveis)</summary><div className="stack">{field('minCompanies', 'Mínimo de empresas por bairro', 10000)}{field('streetsPct', '% de ruas levantadas', 100)}{field('visitedPct', '% de empresas visitadas', 100)}{field('verifiedPct', '% de empresas verificadas', 100)}</div></details>
  </div>;
}
export const Legend = () => <div className="legend"><span><i style={{ background: '#2878E8' }} />Seleccionado</span>{Object.values(STATUS).map(s => <span key={s.label}><i style={{ background: s.color }} />{s.label}</span>)}</div>;
