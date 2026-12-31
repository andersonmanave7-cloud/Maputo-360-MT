/** Regras de visitas, oportunidades e tarefas. */
import { Business, DB, Opportunity, Phase, Stage, Task, Visit } from '../types';
import { now, today, uid, upsert } from './store';

export const BEFORE_CONTACT: readonly Stage[] = ['Identificada', 'Por verificar', 'Verificada', 'Por contactar'];
export const BEFORE_VISIT: readonly Stage[] = [...BEFORE_CONTACT, 'Contactada'];
export const BEFORE_OPPORTUNITY: readonly Stage[] = [...BEFORE_VISIT, 'Visita agendada', 'Visitada'];
const OPEN_PHASES_TO_STAGE: Partial<Record<Phase, Stage>> = { 'Proposta': 'Proposta', 'Negociação': 'Negociação', 'Fechada — ganha': 'Cliente' };

export const phaseOf = (o: Pick<Opportunity, 'phase' | 'status'>): Phase => o.phase || (o.status === 'ganha' ? 'Fechada — ganha' : o.status === 'perdida' ? 'Fechada — perdida' : 'Oportunidade identificada');
export const statusOfPhase = (p: Phase): Opportunity['status'] => (p === 'Fechada — ganha' ? 'ganha' : p === 'Fechada — perdida' ? 'perdida' : 'aberta');
export const priorityOf = (t: Task) => t.priority || (t.critical ? 'Crítica' : 'Média');
export const stateOf = (t: Task) => (t.done ? 'Concluída' : t.started ? 'Em curso' : 'Por fazer');

function patchBusiness(db: DB, id: string, patch: Partial<Business>, text: string): DB {
  const b = db.businesses.find(x => x.id === id);
  if (!b) return db;
  return upsert(db, 'businesses', { id, ...patch, history: [...b.history, { at: now(), text }] }, `${text}: ${b.name}`);
}

export function recordVisit(db: DB, businessId: string, v: Partial<Visit>): DB {
  const b = db.businesses.find(x => x.id === businessId)!;
  const visit = v.channel === 'Visita', planned = v.status !== 'realizada' && v.status !== 'cancelada';
  const next: Stage | '' = v.status === 'cancelada' ? '' : !visit ? (!planned && BEFORE_CONTACT.includes(b.stage) ? 'Contactada' : '')
    : planned ? (BEFORE_VISIT.includes(b.stage) ? 'Visita agendada' : '') : [...BEFORE_VISIT, 'Visita agendada' as Stage].includes(b.stage) ? 'Visitada' : '';
  return patchBusiness(upsert(db, 'visits', { ...v, businessId }), businessId, next ? { stage: next } : {}, planned ? `${v.channel} ${v.status} para ${v.date}` : `${v.channel} ${v.status === 'cancelada' ? 'cancelado' : 'registado'} em ${v.date}`);
}
export function changeVisit(db: DB, id: string, patch: Partial<Visit>): DB {
  const v = db.visits.find(x => x.id === id)!, b = db.businesses.find(x => x.id === v.businessId)!;
  const done = patch.status === 'realizada' && v.channel === 'Visita' && [...BEFORE_VISIT, 'Visita agendada' as Stage].includes(b.stage);
  return patchBusiness(upsert(db, 'visits', { id, ...patch }), v.businessId, done ? { stage: 'Visitada' } : {}, `Visita de ${v.date}: ${patch.status ?? v.status}${patch.date && patch.date !== v.date ? ` para ${patch.date}` : ''}`);
}

export function createOpportunity(db: DB, businessId: string, o: Partial<Opportunity>): DB {
  const b = db.businesses.find(x => x.id === businessId)!;
  const item = { need: '', owner: b.commercialOwner, nextAction: '', due: '', lossReason: '', ...o, businessId, phase: 'Oportunidade identificada' as Phase, status: 'aberta' as const, received: 0, closedAt: '', createdAt: today(), history: [{ at: now(), text: 'Oportunidade aberta' }] };
  return patchBusiness(upsert(db, 'opportunities', item), businessId, { qualified: true, ...(BEFORE_OPPORTUNITY.includes(b.stage) ? { stage: 'Oportunidade' as Stage } : {}) }, 'Oportunidade criada');
}
/** Mudar de fase actualiza a situação, a data de fecho, o histórico e o estado comercial da empresa. */
export function setPhase(db: DB, id: string, phase: Phase, lossReason = ''): DB {
  const o = db.opportunities.find(x => x.id === id)!;
  const from = phaseOf(o); if (from === phase && !lossReason) return db;
  const status = statusOfPhase(phase);
  const d = upsert(db, 'opportunities', { id, phase, status, closedAt: status === 'aberta' ? '' : today(), lossReason: status === 'perdida' ? lossReason || o.lossReason : '', history: [...(o.history ?? []), { at: now(), text: `Fase: ${from} → ${phase}${lossReason ? ` (${lossReason})` : ''}` }] });
  const stage = OPEN_PHASES_TO_STAGE[phase];
  const b = d.businesses.find(x => x.id === o.businessId)!;
  return stage && b.stage !== 'Cliente' ? patchBusiness(d, o.businessId, { stage }, stage === 'Cliente' ? 'Convertida em cliente' : `Oportunidade em ${phase}`) : d;
}

export function saveTask(db: DB, task: Partial<Task>, what: string): DB {
  const old = db.tasks.find(t => t.id === task.id);
  const id = task.id || uid();
  const next = { ...old, ...task } as Task;
  return upsert(db, 'tasks', { territoryId: '', kind: 'tarefa', done: false, doneAt: '', due: '', priority: 'Média', owner: '', started: false, businessId: '', opportunityId: '', comments: [], ...(old ?? {}), ...task, id, critical: priorityOf(next) === 'Crítica', history: [...(old?.history ?? []), { at: now(), text: what }] }, `${what}: ${next.title}`);
}
