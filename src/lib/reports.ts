/** Indicadores do centro de comando, alertas e relatórios. Só contam registos existentes. */
import { DB, PLANNED } from '../types';
import { DISTRICTS } from '../data/territory';
import { live, today } from './store';
import { active, metrics } from './metrics';
import { assess, bairrosOf, STATUS, tasksOf } from './expansion';
import { phaseOf, priorityOf, stateOf } from './workflow';

export const PERIODS = ['Hoje', 'Últimos 7 dias', 'Últimos 30 dias', 'Últimos 90 dias', 'Personalizado', 'Todo o período'];
export interface Range { from: string; to: string }
export interface Area { district?: string; bairro?: string }
export const dayOf = (s: string) => (s && s.length > 10 ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date(s)) : s || '');
export function range(period: string, from = '', to = '', ref = today()): Range {
  const back = (n: number) => new Date(Date.parse(ref + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10);
  if (period === 'Hoje') return { from: ref, to: ref };
  if (period === 'Personalizado') return { from, to: to || '9999-12-31' };
  const n = ({ 'Últimos 7 dias': 7, 'Últimos 30 dias': 30, 'Últimos 90 dias': 90 } as Record<string, number>)[period];
  return n ? { from: back(n - 1), to: ref } : { from: '', to: '9999-12-31' };
}
export const within = (date: string, r: Range) => { const d = dayOf(date); return !!d && d >= r.from && d <= r.to; };

function scope(db: DB, area: Area) {
  const companies = active(db).filter(b => (!area.district || b.district === area.district) && (!area.bairro || b.bairro === area.bairro));
  const byId = new Map(companies.map(b => [b.id, b]));
  const visits = live(db.visits).filter(v => byId.has(v.businessId));
  const opps = live(db.opportunities).filter(o => byId.has(o.businessId));
  const districts = DISTRICTS.filter(d => !area.district || d.name === area.district);
  const tasks = area.district ? live(db.tasks).filter(t => byId.has(t.businessId) || tasksOf(db, area.district!, area.bairro).some(x => x.id === t.id)) : live(db.tasks);
  return { companies, byId, visits, opps, districts, tasks };
}

export interface Item { id: string; label: string; sub: string; company?: string; district?: string; bairro?: string; page?: string }
export interface Indicator { key: string; label: string; value: string; items: Item[] }
export function indicators(db: DB, r: Range, area: Area = {}): Indicator[] {
  const { companies, byId, visits, opps, districts, tasks } = scope(db, area);
  const co = (b: (typeof companies)[number], sub = `${b.bairro} · ${b.stage}`): Item => ({ id: b.id, label: b.name, sub, company: b.id });
  const vi = (v: (typeof visits)[number]): Item => ({ id: v.id, label: byId.get(v.businessId)!.name, sub: [v.date, v.status, v.responsible].filter(Boolean).join(' · '), company: v.businessId });
  const op = (o: (typeof opps)[number]): Item => ({ id: o.id, label: byId.get(o.businessId)!.name, sub: `${o.service} · ${phaseOf(o)} · ${o.value} MZN`, company: o.businessId });
  const bairros = districts.flatMap(d => bairrosOf(db, d.name).filter(b => !area.bairro || b === area.bairro).map(b => ({ d: d.name, b, a: assess(db, d.name, b), n: companies.filter(c => c.bairro === b).length })));
  const visited = new Set(visits.filter(v => v.channel === 'Visita' && v.status === 'realizada').map(v => v.businessId));
  const done = visits.filter(v => v.channel === 'Visita' && v.status === 'realizada' && within(v.date, r));
  const planned = visits.filter(v => v.channel === 'Visita' && PLANNED.includes(v.status));
  const opened = opps.filter(o => within(o.createdAt, r));
  const nego = opps.filter(o => phaseOf(o) === 'Negociação');
  const won = opps.filter(o => o.status === 'ganha' && within(o.closedAt || o.updatedAt, r));
  const open = opps.filter(o => o.status === 'aberta');
  const surveys = live(db.surveys).filter(s => (!area.district || s.district === area.district) && (!area.bairro || s.bairro === area.bairro));
  const issues = tasks.filter(t => !t.done && t.kind === 'pendencia');
  const team: Record<string, number> = {};
  for (const v of visits) if (v.responsible && within(v.date, r)) team[v.responsible] = (team[v.responsible] || 0) + 1;
  for (const t of tasks) if (t.owner && t.done && within(t.doneAt, r)) team[t.owner] = (team[t.owner] || 0) + 1;
  const mapped = bairros.filter(x => x.n > 0);
  const registered = companies.filter(b => within(b.createdAt, r));
  const verified = companies.filter(b => b.validation === 'Verificada');
  const toVisit = companies.filter(b => !visited.has(b.id));
  const ind = (key: string, label: string, items: Item[], value = String(items.length)): Indicator => ({ key, label, value, items });
  return [
    ind('cobertura', 'Cobertura (empresas visitadas)', companies.filter(b => visited.has(b.id)).map(b => co(b)), companies.length ? Math.round((companies.filter(b => visited.has(b.id)).length / companies.length) * 100) + '%' : 'Sem dados'),
    ind('distritos', 'Distritos', districts.map(d => ({ id: d.name, label: d.name, sub: STATUS[assess(db, d.name).status].label, district: d.name }))),
    ind('bairros', 'Bairros com empresas', mapped.map(x => ({ id: x.b, label: x.b, sub: `${x.d} · ${x.n} empresas · ${STATUS[x.a.status].label}`, district: x.d, bairro: x.b })), `${mapped.length}/${bairros.length}`),
    ind('ruas', 'Ruas levantadas', surveys.map(s => ({ id: s.id, label: s.name, sub: `${s.bairro} · ${s.survey}`, page: 'ruas' })), `${surveys.filter(s => s.survey === 'Levantada').length}/${surveys.length}`),
    ind('registadas', 'Empresas registadas', registered.map(b => co(b))),
    ind('verificadas', 'Empresas verificadas', verified.map(b => co(b))),
    ind('porvisitar', 'Empresas por visitar', toVisit.map(b => co(b))),
    ind('realizadas', 'Visitas realizadas', done.map(vi)),
    ind('pendentes', 'Visitas pendentes', planned.map(vi)),
    ind('identificadas', 'Oportunidades abertas no período', opened.map(op)),
    ind('negociacao', 'Em negociação', nego.map(op)),
    ind('convertidas', 'Convertidas', won.map(op)),
    ind('valor', 'Valor potencial em aberto', open.map(op), open.length ? new Intl.NumberFormat('pt-MZ').format(open.reduce((a, o) => a + o.value, 0)) + ' MZN' : 'Sem dados'),
    ind('equipa', 'Actividade da equipa', Object.entries(team).sort((a, b) => b[1] - a[1]).map(([n, c]) => ({ id: n, label: n, sub: `${c} registos`, page: 'tarefas' }))),
    ind('pendencias', 'Pendências territoriais', issues.map(t => ({ id: t.id, label: t.title, sub: `${priorityOf(t)}${t.due ? ' · prazo ' + t.due : ''}`, page: 'tarefas' }))),
  ];
}

export function alerts(db: DB, ref = today()): Item[] {
  const { byId, visits, opps, tasks } = scope(db, {});
  const out: Item[] = [];
  for (const v of visits) if (PLANNED.includes(v.status) && v.date && v.date < ref) out.push({ id: 'v' + v.id, label: byId.get(v.businessId)!.name, sub: `Visita de ${v.date} por fechar`, company: v.businessId });
  const last = new Map<string, (typeof visits)[number]>();
  [...visits].filter(v => v.status === 'realizada').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).forEach(v => last.set(v.businessId, v));
  for (const v of last.values()) if (v.nextDate && v.nextDate <= ref) out.push({ id: 's' + v.id, label: byId.get(v.businessId)!.name, sub: `Seguimento a ${v.nextDate}: ${v.nextAction || 'sem descrição'}`, company: v.businessId });
  for (const o of opps) if (o.status === 'aberta' && o.due && o.due < ref) out.push({ id: 'o' + o.id, label: byId.get(o.businessId)!.name, sub: `Oportunidade fora do prazo (${o.due})`, company: o.businessId });
  for (const t of tasks) if (!t.done && ((t.due && t.due < ref) || priorityOf(t) === 'Crítica')) out.push({ id: 't' + t.id, label: t.title, sub: t.due && t.due < ref ? `Tarefa atrasada (${t.due})` : 'Prioridade crítica', page: 'tarefas' });
  for (const d of DISTRICTS) for (const b of bairrosOf(db, d.name)) if (assess(db, d.name, b).stale) out.push({ id: 'z' + b, label: b, sub: 'Validação desactualizada', district: d.name, bairro: b });
  return out;
}

export const REPORTS = ['Cobertura territorial', 'Empresas registadas', 'Empresas verificadas', 'Visitas realizadas', 'Visitas pendentes', 'Oportunidades', 'Conversão', 'Desempenho por responsável', 'Actividade por distrito', 'Actividade por bairro', 'Pendências', 'Resumo mensal', 'Mercado por sector'];
export interface Table { head: string[]; rows: (string | number)[][] }
export function report(db: DB, type: string, r: Range, area: Area = {}): Table {
  const { companies, byId, visits, opps, districts, tasks } = scope(db, area);
  const t = (head: string[], rows: (string | number)[][]): Table => ({ head, rows });
  const made = companies.filter(b => within(b.createdAt, r));
  const done = visits.filter(v => v.channel === 'Visita' && v.status === 'realizada' && within(v.date, r));
  const inOpps = opps.filter(o => within(o.createdAt, r));
  const visitedIds = new Set(visits.filter(v => v.channel === 'Visita' && v.status === 'realizada').map(v => v.businessId));
  const company = (l: typeof companies) => t(['Nome', 'Sector', 'Distrito', 'Bairro', 'Rua', 'Telefone', 'Estado', 'Validação', 'Registo'], l.map(b => [b.name, b.sector, b.district, b.bairro, b.street, b.phone, b.stage, b.validation, dayOf(b.createdAt)]));
  const visit = (l: typeof visits) => t(['Data', 'Hora', 'Empresa', 'Bairro', 'Canal', 'Tipo', 'Objectivo', 'Estado', 'Responsável', 'Resultado', 'Próxima acção'], l.map(v => { const b = byId.get(v.businessId)!; return [v.date, v.time, b.name, b.bairro, v.channel, v.visitType ?? '', v.objective ?? '', v.status, v.responsible, v.result, v.nextAction]; }));
  const activity = (names: string[], key: 'district' | 'bairro') => t([key === 'district' ? 'Distrito' : 'Bairro', 'Empresas', 'Novas no período', 'Visitas no período', 'Oportunidades abertas', 'Ganhas'], names.map(n => {
    const ids = new Set(companies.filter(b => b[key] === n).map(b => b.id));
    return [n, ids.size, made.filter(b => ids.has(b.id)).length, done.filter(v => ids.has(v.businessId)).length, opps.filter(o => ids.has(o.businessId) && o.status === 'aberta').length, opps.filter(o => ids.has(o.businessId) && o.status === 'ganha').length] as (string | number)[];
  }).filter(x => key === 'district' || (x[1] as number) > 0));
  switch (type) {
    case 'Cobertura territorial': return t(['Distrito', 'Bairro', 'Estado', 'Progresso %', 'Empresas', 'Visitadas'], districts.flatMap(d => bairrosOf(db, d.name).filter(b => !area.bairro || b === area.bairro).map(b => { const a = assess(db, d.name, b), m = metrics(db, { bairro: b }); return [d.name, b, STATUS[a.status].label, a.progress, m.companies, m.visited]; })));
    case 'Empresas registadas': return company(made);
    case 'Empresas verificadas': return company(made.filter(b => b.validation === 'Verificada'));
    case 'Visitas realizadas': return visit(done);
    case 'Visitas pendentes': return visit(visits.filter(v => PLANNED.includes(v.status) && within(v.date, r)));
    case 'Oportunidades': return t(['Empresa', 'Serviço', 'Fase', 'Valor MZN', 'Probabilidade %', 'Responsável', 'Aberta em', 'Próxima acção', 'Prazo', 'Motivo de perda'], inOpps.map(o => [byId.get(o.businessId)!.name, o.service, phaseOf(o), o.value, o.probability, o.owner ?? '', o.createdAt, o.nextAction ?? '', o.due ?? '', o.lossReason ?? '']));
    case 'Conversão': { const won = inOpps.filter(o => o.status === 'ganha').length, lost = inOpps.filter(o => o.status === 'perdida').length;
      return t(['Indicador', 'Valor'], [['Empresas registadas no período', made.length], ['Destas, visitadas', made.filter(b => visitedIds.has(b.id)).length], ['Oportunidades abertas no período', inOpps.length], ['Ganhas', won], ['Perdidas', lost], ['Taxa de ganho sobre fechadas %', won + lost ? Math.round((won / (won + lost)) * 100) : 'sem dados']]); }
    case 'Desempenho por responsável': {
      const names = new Set([...done.map(v => v.responsible), ...inOpps.map(o => o.owner), ...tasks.map(x => x.owner)].filter(Boolean) as string[]);
      return t(['Responsável', 'Visitas', 'Oportunidades', 'Ganhas', 'Tarefas concluídas', 'Tarefas abertas'], [...names].sort().map(n => [n, done.filter(v => v.responsible === n).length, inOpps.filter(o => o.owner === n).length, inOpps.filter(o => o.owner === n && o.status === 'ganha').length, tasks.filter(x => x.owner === n && x.done && within(x.doneAt, r)).length, tasks.filter(x => x.owner === n && !x.done).length]));
    }
    case 'Actividade por distrito': return activity(districts.map(d => d.name), 'district');
    case 'Actividade por bairro': return activity([...new Set(companies.map(b => b.bairro))].sort(), 'bairro');
    case 'Pendências': return t(['Título', 'Tipo', 'Prioridade', 'Estado', 'Responsável', 'Prazo', 'Empresa', 'Território'], tasks.filter(x => !x.done).map(x => [x.title, x.kind === 'pendencia' ? 'Pendência' : 'Tarefa', priorityOf(x), stateOf(x), x.owner ?? '', x.due, byId.get(x.businessId)?.name ?? '', x.territoryId.split(':')[2] ?? DISTRICTS.find(d => x.territoryId === `d:${d.code}`)?.name ?? '']));
    case 'Resumo mensal': {
      const m: Record<string, number[]> = {};
      const add = (date: string, i: number) => { if (!within(date, r)) return; (m[dayOf(date).slice(0, 7)] ||= [0, 0, 0, 0])[i]++; };
      companies.forEach(b => add(b.createdAt, 0)); visits.filter(v => v.channel === 'Visita' && v.status === 'realizada').forEach(v => add(v.date, 1)); opps.forEach(o => add(o.createdAt, 2)); opps.filter(o => o.status === 'ganha').forEach(o => add(o.closedAt || o.updatedAt, 3));
      return t(['Mês', 'Empresas', 'Visitas', 'Oportunidades', 'Ganhas'], Object.entries(m).sort().map(([k, v]) => [k, ...v]));
    }
    default: {
      const sectors = [...new Set(companies.map(b => b.sector || 'Sem sector'))];
      return t(['Sector', 'Empresas', 'Verificadas', 'Por verificar', 'Visitadas', 'Oportunidades abertas', 'Clientes', 'Bairros com presença', 'Bairro com maior concentração'], sectors.map(s => {
        const l = companies.filter(b => (b.sector || 'Sem sector') === s), ids = new Set(l.map(b => b.id));
        const where = l.reduce<Record<string, number>>((a, b) => ((a[b.bairro] = (a[b.bairro] || 0) + 1), a), {});
        const top = Object.entries(where).sort((a, b) => b[1] - a[1])[0];
        return [s, l.length, l.filter(b => b.validation === 'Verificada').length, l.filter(b => b.validation !== 'Verificada').length, l.filter(b => visitedIds.has(b.id)).length, opps.filter(o => ids.has(o.businessId) && o.status === 'aberta').length, l.filter(b => b.stage === 'Cliente').length, Object.keys(where).length, top ? `${top[0]} (${top[1]})` : ''];
      }).sort((a, b) => (b[1] as number) - (a[1] as number)));
    }
  }
}
export const toCsv = (t: Table) => '\ufeff' + [t.head, ...t.rows].map(r => r.map(c => { let s = String(c ?? ''); if (typeof c === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; }).join(';')).join('\n');
