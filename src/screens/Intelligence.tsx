import { useState } from 'react';
import { RELATION_KINDS } from '../types';
import { DISTRICTS } from '../data/territory';
import { live, now, uid, upsert } from '../lib/store';
import { active } from '../lib/metrics';
import { PERIODS, range, Table } from '../lib/reports';
import { decide, feedback, Recommendation, recommendations, recordOutcome, RULES } from '../core/recommend';
import { answer, Assumptions, compare, observed, quality, QUESTIONS, SCENARIOS, simulate, timeline } from '../core/analysis';
import { useAnalysisContext } from '../core/context';
import { Input, Select, Stat } from '../components/ui';
import { Ctx } from './Companies';

const Grid = ({ t }: { t: Table }) => <div className="card scroll"><table><thead><tr>{t.head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{t.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table></div>;
const TABS = ['Analista', 'Comparar', 'Cenários', 'Relações', 'Memória', 'Qualidade'];

export function Workspace(ctx: Ctx) {
  const [tab, setTab] = useState(TABS[0]);
  return <div className="stack"><h1>Inteligência</h1>
    <div className="tabs" role="tablist">{TABS.map(x => <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}>{x}</button>)}</div>
    {tab === 'Analista' ? <Analyst {...ctx} /> : tab === 'Comparar' ? <Compare {...ctx} /> : tab === 'Cenários' ? <Scenarios {...ctx} /> : tab === 'Relações' ? <Relations {...ctx} /> : tab === 'Memória' ? <Memory {...ctx} /> : <Quality {...ctx} />}
  </div>;
}
function Analyst({ db }: Ctx) {
  const [q, setQ] = useState(''); const [asked, setAsked] = useState('');
  const a = asked ? answer(db, asked) : undefined;
  return <div className="stack">
    <p className="hint">Perguntas guiadas, respondidas por regras sobre os seus registos. Não há nenhum modelo de IA ligado.</p>
    <form className="row" onSubmit={e => { e.preventDefault(); setAsked(q); }}><input aria-label="Pergunta" placeholder="Pergunte sobre os dados" value={q} onChange={e => setQ(e.target.value)} /><button className="btn go">Perguntar</button></form>
    <div className="row wrap">{QUESTIONS.map(x => <button key={x} className="btn" onClick={() => { setQ(x); setAsked(x); }}>{x}</button>)}</div>
    {a && <section className="stack" aria-label="Resposta"><p>{a.text}</p>{a.table && !!a.table.rows.length && <Grid t={a.table} />}<p className="hint">{a.limits}</p></section>}
  </div>;
}
function Compare({ db, bairros }: Ctx) {
  const [a, setA] = useState(''); const [b, setB] = useState('');
  return <div className="stack">
    <Select label="Bairro A" value={a} onChange={setA} options={bairros()} placeholder="Escolher" />
    <Select label="Bairro B" value={b} onChange={setB} options={bairros()} placeholder="Escolher" />
    {a && b ? <Grid t={compare(db, a, b)} /> : <p className="card hint">Escolha dois bairros.</p>}
  </div>;
}
function Scenarios({ db }: Ctx) {
  const o = observed(db);
  const [f, setF] = useState<Assumptions>({ bairros: 5, companies: o.companies || 20, team: 2, visitsPerDay: 8, costPerVisit: o.costPerVisit });
  const [s, setS] = useState<keyof typeof SCENARIOS>('Base');
  const r = simulate(f, s);
  const field = (k: keyof Assumptions, label: string) => <Input label={label} type="number" value={f[k]} onChange={v => setF({ ...f, [k]: Math.max(0, +v || 0) })} />;
  return <div className="stack">
    <p className="card warn">Simulação: não altera os dados e não é uma previsão.</p>
    <Select label="Cenário" value={s} onChange={v => setS(v as keyof typeof SCENARIOS)} options={Object.keys(SCENARIOS)} />
    {field('bairros', 'Bairros a cobrir')}{field('companies', 'Empresas por bairro (pressuposto)')}{field('team', 'Pessoas na equipa')}{field('visitsPerDay', 'Visitas por pessoa por dia')}{field('costPerVisit', 'Custo por visita (MZN)')}
    <div className="grid"><Stat label="Visitas necessárias" value={r.visits} /><Stat label="Dias de trabalho" value={r.days} /><Stat label="Custo estimado (MZN)" value={r.cost} /></div>
    <p className="hint">Visitas = bairros × empresas. Dias = visitas ÷ (pessoas × visitas/dia × {SCENARIOS[s]}). {o.companies ? `Média observada: ${o.companies} empresas por bairro com registos.` : 'Sem registos: o número de empresas é só um pressuposto.'} {o.costPerVisit ? `Custo observado: ${o.costPerVisit} MZN.` : 'Sem custos registados.'}</p>
  </div>;
}
function Relations({ db, save, open }: Ctx) {
  const list = active(db); const label = (b: (typeof list)[number]) => `${b.name} · ${b.bairro}`;
  const by = new Map(list.map(b => [b.id, b]));
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [kind, setKind] = useState(RELATION_KINDS[0]); const [origin, setOrigin] = useState('');
  const rel = live(db.relations).filter(r => by.has(r.fromId) && by.has(r.toId));
  const nodes = [...new Set(rel.flatMap(r => [r.fromId, r.toId]))];
  const at = (id: string) => { const a = (nodes.indexOf(id) / nodes.length) * 2 * Math.PI; return [170 + 110 * Math.cos(a), 150 + 110 * Math.sin(a)]; };
  const a = list.find(b => label(b) === from), b = list.find(x => label(x) === to);
  return <div className="stack">
    <div className="card stack">
      <Select label="De" value={from} onChange={setFrom} options={list.map(label)} placeholder="Escolher" />
      <Select label="Relação" value={kind} onChange={setKind} options={RELATION_KINDS} />
      <Select label="Para" value={to} onChange={setTo} options={list.map(label)} placeholder="Escolher" />
      <Input label="Origem da informação" value={origin} onChange={setOrigin} />
      <button className="btn go" disabled={!a || !b || a.id === b.id || !origin.trim()} onClick={() => save(upsert(db, 'relations', { id: uid(), fromId: a!.id, toId: b!.id, kind, state: 'Hipótese', origin: origin.trim(), history: [{ at: now(), text: 'Registada como hipótese' }] }, `Relação registada: ${a!.name} · ${kind} · ${b!.name}`)) && (setTo(''), setOrigin(''))}>Registar relação</button>
    </div>
    {!rel.length ? <p className="card hint">Ainda sem relações.</p> : <svg className="card network" viewBox="0 0 340 300" role="img" aria-label="Rede de relações">
      {rel.map(r => { const [x1, y1] = at(r.fromId), [x2, y2] = at(r.toId); return <line key={r.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke={r.state === 'Confirmada' ? '#72B99A' : '#D9AD59'} strokeDasharray={r.state === 'Confirmada' ? undefined : '5 4'} strokeWidth="2" />; })}
      {nodes.map(id => { const [x, y] = at(id); return <g key={id} onClick={() => open(id)} style={{ cursor: 'pointer' }}><circle cx={x} cy={y} r="8" fill="#3d9bff" /><text x={x} y={y - 13} textAnchor="middle" fontSize="11" fill="currentColor">{by.get(id)!.name.slice(0, 22)}</text></g>; })}
    </svg>}
    {rel.map(r => <div className="card row between" key={r.id}><span><b>{by.get(r.fromId)!.name} · {r.kind} · {by.get(r.toId)!.name}</b><small className="block">{r.state} · origem: {r.origin}</small></span>
      <span className="row">{r.state === 'Hipótese' && <button className="btn" onClick={() => save(upsert(db, 'relations', { id: r.id, state: 'Confirmada', history: [...r.history, { at: now(), text: 'Confirmada' }] }, 'Relação confirmada'))}>Confirmar</button>}<button className="btn" aria-label="Apagar relação" onClick={() => confirm('Apagar esta relação?') && save(upsert(db, 'relations', { id: r.id, deleted: true }, 'Relação apagada'))}>✕</button></span></div>)}
  </div>;
}
function Memory({ db, open, bairros }: Ctx) {
  const [c, set] = useAnalysisContext(); const [bairro, setBairro] = useState('');
  const events = timeline(db, range(c.period === 'Personalizado' ? 'Todo o período' : c.period), { district: c.district, bairro });
  return <div className="stack">
    <Select label="Período" value={c.period} onChange={period => set({ period })} options={PERIODS.filter(p => p !== 'Personalizado')} />
    <Select label="Distrito" value={c.district} onChange={district => { set({ district }); setBairro(''); }} options={DISTRICTS.map(d => d.name)} placeholder="Toda a cidade" />
    <Select label="Bairro" value={bairro} onChange={setBairro} options={bairros(c.district)} placeholder="Todos" />
    <p className="hint">{events.length} acontecimentos</p>
    {events.slice(0, 200).map((e, i) => <button key={i} className="card item" disabled={!e.company} onClick={() => e.company && open(e.company)}><span><b>{e.type}: {e.label}</b><small>{[e.date, e.bairro || e.district, e.origin].filter(Boolean).join(' · ')}</small></span></button>)}
  </div>;
}
function Quality({ db, open }: Ctx) {
  const list = quality(db);
  return <div className="stack">{!list.length && <p className="card hint">Sem problemas detectados.</p>}
    {list.slice(0, 200).map((x, i) => <button key={i} className="card item" onClick={() => x.company && open(x.company)}><span><b>{x.priority} · {x.cause}</b><small>{x.entity} · {x.action}</small></span></button>)}</div>;
}

function Rec({ r, db, save, open }: Ctx & { r: Recommendation }) {
  const [who, setWho] = useState(r.responsible); const [note, setNote] = useState('');
  return <div className="card stack rec">
    <b>{r.title}</b><small>{r.priority} · confiança {r.confidence} · {r.problem}</small>
    <details><summary>Porquê</summary><div className="stack"><small>Regra: {r.justification}</small>{r.evidence.map((e, i) => <small key={i} className="block">• {e}</small>)}<small>Impacto: {r.impact}</small><small>Acção: {r.action}</small><small>Depende de: {r.depends}</small><small>Identificador: {r.id}</small></div></details>
    <Input label="Responsável" value={who} onChange={setWho} /><Input label="Nota da decisão" value={note} onChange={setNote} />
    <div className="row wrap"><button className="btn go" onClick={() => save(decide(db, r, 'aprovada', who, note))}>Aprovar e criar tarefa</button><button className="btn" onClick={() => save(decide(db, r, 'rejeitada', who, note))}>Rejeitar</button>{r.company && <button className="btn" onClick={() => open(r.company!)}>Abrir empresa</button>}</div>
  </div>;
}
export function Decisions(ctx: Ctx) {
  const { db, save } = ctx;
  const decided = live(db.decisions);
  const open = recommendations(db).filter(r => !decided.some(d => d.recId === r.id));
  const [result, setResult] = useState<Record<string, { text: string; met: string }>>({});
  return <div className="stack"><h1>Decisões</h1>
    <h2>Recomendações por decidir ({open.length})</h2>{!open.length && <p className="card hint">Nada por decidir com os dados actuais.</p>}
    {open.slice(0, 40).map(r => <Rec key={r.id} r={r} {...ctx} />)}
    <h2>Rasto das decisões</h2>{!decided.length && <p className="card hint">Ainda não há decisões.</p>}
    {[...decided].reverse().map(d => { const v = result[d.id] ?? { text: '', met: 'sim' }; return <div className="card stack decision" key={d.id}>
      <b>{d.title}</b><small>{d.status} · {d.responsible || 'sem responsável'}{d.met && ` · esperado cumprido: ${d.met}`}</small>
      <details><summary>Rasto</summary><div className="stack"><small>Regra: {RULES[d.rule]}</small>{d.evidence.map((e, i) => <small key={i} className="block">• {e}</small>)}<small>Confiança {d.confidence} · prioridade {d.priority}</small><small>Impacto esperado: {d.impact}</small>{d.history.map((h, i) => <small key={i} className="block">{new Date(h.at).toLocaleString('pt-PT')} · {h.text}</small>)}</div></details>
      {d.status === 'aprovada' && <><Input label="Resultado obtido" value={v.text} onChange={text => setResult({ ...result, [d.id]: { ...v, text } })} /><Select label="Cumpriu o esperado?" value={v.met} onChange={met => setResult({ ...result, [d.id]: { ...v, met } })} options={['sim', 'parcial', 'não']} /><button className="btn" disabled={!v.text.trim()} onClick={() => save(recordOutcome(db, d.id, v.text.trim(), v.met))}>Registar resultado</button></>}
    </div>; })}
    {!!feedback(db).length && <><h2>Retorno por regra</h2><p className="hint">Contagem das suas decisões. As regras não se ajustam sozinhas.</p><Grid t={{ head: ['Regra', 'Decisões', 'Rejeitadas', 'Cumpriu', 'Parcial', 'Não'], rows: feedback(db).map(x => [x.rule, x.total, x.rejected, x.met, x.partial, x.failed]) }} /></>}
  </div>;
}
