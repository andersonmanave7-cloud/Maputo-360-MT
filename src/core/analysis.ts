/** Comparação, memória da cidade, qualidade de dados, cenários e perguntas guiadas. Só leitura. */
import { DB } from '../types';
import { live, today, duplicates } from '../lib/store';
import { active, metrics } from '../lib/metrics';
import { assess, bairrosOf, STATUS, tasksOf } from '../lib/expansion';
import { DISTRICTS, norm } from '../data/territory';
import { dayOf, Range, report, Table, within } from '../lib/reports';
import { recommendations } from './recommend';
import { phaseOf } from '../lib/workflow';

export function compare(db: DB, a: string, b: string): Table {
  const col = (bairro: string) => { const m = metrics(db, { bairro }); const d = DISTRICTS.find(x => bairrosOf(db, x.name).includes(bairro))!; return [STATUS[assess(db, d.name, bairro).status].label, m.companies, m.visited, m.companies ? Math.round((m.visited / m.companies) * 100) + '%' : 'sem dados', m.sectors.length, m.open, m.clients]; };
  const x = col(a), y = col(b);
  return { head: ['Indicador', a, b], rows: ['Estado', 'Empresas', 'Visitadas', 'Cobertura', 'Sectores', 'Oportunidades abertas', 'Clientes'].map((n, i) => [n, x[i], y[i]]) };
}

export interface Event { date: string; type: string; label: string; origin: string; district: string; bairro: string; company?: string }
export function timeline(db: DB, r: Range, area: { district?: string; bairro?: string } = {}): Event[] {
  const out: Event[] = [];
  const by = new Map(live(db.businesses).map(b => [b.id, b]));
  const add = (date: string, type: string, label: string, origin: string, district = '', bairro = '', company?: string) => { if (date && within(date, r) && (!area.district || district === area.district) && (!area.bairro || bairro === area.bairro)) out.push({ date: dayOf(date), type, label, origin, district, bairro, company }); };
  const co = (date: string, type: string, id: string, origin: string, extra = '') => { const b = by.get(id); if (b) add(date, type, b.name + extra, origin, b.district, b.bairro, id); };
  for (const b of by.values()) { co(b.createdAt, 'Empresa registada', b.id, b.origin || 'Ficha da empresa'); for (const h of b.history) if (h.text.startsWith('Validação:') && h.text.endsWith('Verificada')) co(h.at, 'Empresa validada', b.id, 'Histórico da empresa'); }
  for (const v of live(db.visits)) if (v.status === 'realizada') co(v.date, v.channel === 'Visita' ? 'Visita realizada' : 'Contacto realizado', v.businessId, v.responsible || 'Sem responsável');
  for (const o of live(db.opportunities)) { co(o.createdAt, 'Oportunidade identificada', o.businessId, o.owner || 'Ficha da empresa', ` · ${o.service}`); for (const h of o.history ?? []) if (h.text.includes('→')) co(h.at, phaseOf(o) === 'Proposta' && h.text.includes('→ Proposta') ? 'Proposta criada' : 'Oportunidade mudou', o.businessId, 'Histórico da oportunidade', ` · ${h.text}`); }
  const place = (id: string): [string, string] => [DISTRICTS.find(d => d.code === id.split(':')[1])?.name ?? '', id.split(':')[2] ?? ''];
  for (const t of live(db.tasks)) { const b = by.get(t.businessId); const [d, n] = b ? [b.district, b.bairro] : place(t.territoryId); add(t.history?.[0]?.at ?? t.updatedAt, 'Tarefa criada', t.title, t.owner || 'Sem responsável', d, n); if (t.done) add(t.doneAt, t.kind === 'pendencia' ? 'Pendência resolvida' : 'Tarefa concluída', t.title, t.owner || 'Sem responsável', d, n); }
  for (const t of live(db.territories)) { add(t.startedAt, 'Território iniciado', t.bairro || t.district, t.responsible || 'Expansão', t.district, t.bairro); add(t.validatedAt, 'Território concluído', t.bairro || t.district, t.validatedBy || 'Validação', t.district, t.bairro); }
  for (const d of live(db.decisions)) add(d.history[0]?.at ?? d.updatedAt, `Decisão ${d.status}`, d.title, d.responsible || 'Direcção');
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export interface Issue { priority: string; cause: string; entity: string; action: string; company?: string }
export function quality(db: DB, ref = today()): Issue[] {
  const out: Issue[] = [];
  const list = active(db), ids = new Set(list.map(b => b.id));
  const old = new Date(Date.parse(ref) - 180 * 864e5).toISOString().slice(0, 10);
  for (const b of list) {
    const add = (priority: string, cause: string, action: string) => out.push({ priority, cause, action, entity: b.name, company: b.id });
    if (b.lat !== null && (b.lat < -26.4 || b.lat > -25.6 || b.lng! < 32.3 || b.lng! > 33.1)) add('Alta', 'Coordenadas fora de Maputo', 'Corrigir o ponto');
    if (duplicates(db, b).some(d => !d.archived)) add('Alta', 'Possível duplicado', 'Comparar e arquivar a repetida');
    if (b.lat === null) add('Média', 'Sem localização', 'Marcar no mapa');
    if (!b.phone && !b.whatsapp && !b.email) add('Média', 'Sem contacto', 'Recolher um contacto');
    if (b.validation !== 'Verificada') add('Baixa', 'Sem validação', 'Confirmar no terreno');
    if (dayOf(b.updatedAt) < old) add('Baixa', 'Sem actualização há mais de 180 dias', 'Rever a ficha');
  }
  for (const r of live(db.relations)) if (!ids.has(r.fromId) || !ids.has(r.toId)) out.push({ priority: 'Média', cause: 'Relação com empresa arquivada ou inexistente', entity: r.kind, action: 'Rever a relação' });
  const order = ['Alta', 'Média', 'Baixa'];
  return out.sort((a, b) => order.indexOf(a.priority) - order.indexOf(b.priority));
}

export interface Assumptions { bairros: number; companies: number; team: number; visitsPerDay: number; costPerVisit: number }
export const SCENARIOS = { Conservador: 0.75, Base: 1, Expansivo: 1.25, Personalizado: 1 };
/** Contas transparentes. O factor do cenário multiplica a produtividade da equipa. */
export function simulate(a: Assumptions, scenario: keyof typeof SCENARIOS) {
  const visits = Math.round(a.bairros * a.companies);
  const perDay = a.team * a.visitsPerDay * SCENARIOS[scenario];
  return { visits, days: perDay > 0 ? Math.ceil(visits / perDay) : null, cost: a.costPerVisit > 0 ? Math.round(visits * a.costPerVisit) : null };
}
export function observed(db: DB) {
  const m = metrics(db), mapped = new Set(active(db).map(b => b.bairro).filter(Boolean)).size;
  return { companies: mapped ? Math.round(m.companies / mapped) : 0, costPerVisit: m.costPerVisit ? Math.round(m.costPerVisit) : 0 };
}

export interface Answer { text: string; table?: Table; limits: string }
export const QUESTIONS = ['Qual é o estado actual do levantamento territorial?', 'Que bairros apresentam mais pendências?', 'Que sectores estão menos representados?', 'Que empresas precisam de seguimento?', 'Onde existem oportunidades registadas?', 'Que operações estão atrasadas?', 'Qual deve ser a próxima prioridade territorial?'];
/** Perguntas reconhecidas por palavras-chave e respondidas por regras. Nenhum modelo de IA é usado. */
export function answer(db: DB, question: string, ref = today()): Answer {
  const q = norm(question), has = (...w: string[]) => w.some(x => q.includes(x));
  const all: Range = { from: '', to: '9999-12-31' };
  const limits = `Base: ${active(db).length} empresas registadas pela equipa. Não representa o total do mercado.`;
  const t = (head: string[], rows: (string | number)[][]) => ({ head, rows });
  const done = (text: string, table?: Table): Answer => ({ text: table && !table.rows.length ? 'Os dados registados não chegam para responder.' : text, table, limits });
  if (has('pendencia')) return done('Pendências abertas por bairro.', t(['Bairro', 'Abertas', 'Críticas'], DISTRICTS.flatMap(d => bairrosOf(db, d.name).map(b => { const l = tasksOf(db, d.name, b).filter(x => !x.done); return [b, l.length, l.filter(x => x.critical).length] as (string | number)[]; })).filter(r => r[1]).sort((a, b) => (b[1] as number) - (a[1] as number))));
  if (has('sector')) { const m = report(db, 'Mercado por sector', all); return done('Sectores por ordem crescente de registos. Um sector sem linha não tem nenhum registo, o que não prova que não exista.', t(['Sector', 'Empresas'], m.rows.map(r => [r[0], r[1]]).reverse())); }
  if (has('seguimento', 'contacto')) return done('Empresas com seguimento vencido ou oportunidade sem próximo passo.', t(['Recomendação', 'Motivo'], recommendations(db, ref).filter(r => r.rule === 'seguimento' || r.rule === 'sem-proximo-passo').map(r => [r.title, r.problem])));
  if (has('oportunidade')) { const by = new Map(active(db).map(b => [b.id, b])); return done('Oportunidades abertas por empresa.', t(['Bairro', 'Empresa', 'Serviço', 'Fase', 'Valor MZN'], live(db.opportunities).filter(o => o.status === 'aberta' && by.has(o.businessId)).map(o => { const b = by.get(o.businessId)!; return [b.bairro, b.name, o.service, phaseOf(o), o.value]; }))); }
  if (has('atrasad')) return done('Tarefas, visitas e oportunidades fora do prazo.', t(['Operação', 'Prazo'], [...live(db.tasks).filter(x => !x.done && x.due && x.due < ref).map(x => [x.title, x.due]), ...live(db.visits).filter(v => ['planeada', 'agendada', 'reagendada', 'em curso'].includes(v.status) && v.date < ref).map(v => [`Visita: ${active(db).find(b => b.id === v.businessId)?.name ?? ''}`, v.date]), ...live(db.opportunities).filter(o => o.status === 'aberta' && o.due && o.due < ref).map(o => [`Oportunidade: ${o.service}`, o.due])]));
  if (has('prioridade', 'proxim')) { const r = recommendations(db, ref)[0]; return r ? done(`${r.title}. ${r.justification}`, t(['Evidência'], r.evidence.map(e => [e]))) : done('Sem recomendações: não há dados suficientes ou nada está em falta.'); }
  if (has('estado', 'levantamento', 'cobertura')) return done('Situação por distrito.', t(['Distrito', 'Estado', 'Progresso %', 'Empresas'], DISTRICTS.map(d => { const a = assess(db, d.name); return [d.name, STATUS[a.status].label, a.progress, metrics(db, { district: d.name }).companies]; })));
  return { text: 'Não reconheço essa pergunta. Use uma das perguntas sugeridas ou as palavras: estado, pendências, sectores, seguimento, oportunidades, atrasadas, prioridade.', limits };
}
