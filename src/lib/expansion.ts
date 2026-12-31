/** Regras dos estados territoriais. A selecção (azul) é só visual e nunca entra aqui. */
import { Criteria, DB, Task, Territory } from '../types';
import { DISTRICTS } from '../data/territory';
import { active, metrics } from './metrics';
import { live, now, upsert } from './store';

export type Status = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'PENDING';
export const STATUS: Record<Status, { color: string; label: string }> = {
  NOT_STARTED: { color: '#64748B', label: 'Não iniciado' },
  IN_PROGRESS: { color: '#E9A321', label: 'Em expansão' },
  COMPLETED: { color: '#16A36A', label: 'Concluído' },
  PENDING: { color: '#DC4242', label: 'Com pendências' },
};
export const SELECTED = '#2878E8';
export const DEFAULT_CRITERIA: Criteria = { id: 'criteria', updatedAt: '1970-01-01T00:00:00Z', minCompanies: 1, visitedPct: 80, streetsPct: 100, verifiedPct: 50 };
export const criteriaOf = (db: DB) => live(db.criteria)[0] ?? DEFAULT_CRITERIA;
export const bairrosOf = (db: DB, district: string) => [...(DISTRICTS.find(d => d.name === district)?.bairros ?? []), ...live(db.extraBairros).filter(x => x.district === district).map(x => x.name)];
export const territoryId = (district: string, bairro = '') => `${bairro ? 'b' : 'd'}:${DISTRICTS.find(d => d.name === district)?.code}${bairro ? ':' + bairro : ''}`;
export const opOf = (db: DB, id: string): Territory | undefined => live(db.territories).find(t => t.id === id);
/** Tarefas do território; um distrito inclui as dos seus bairros. */
export function tasksOf(db: DB, district: string, bairro = ''): Task[] {
  const code = territoryId(district).slice(2);
  return live(db.tasks).filter(t => (bairro ? t.territoryId === territoryId(district, bairro) : t.territoryId === `d:${code}` || t.territoryId.startsWith(`b:${code}:`)));
}

export interface Check { label: string; current: string; ok: boolean; ratio: number }
function bairroChecks(db: DB, district: string, bairro: string): Check[] {
  const c = criteriaOf(db);
  const companies = active(db).filter(b => b.bairro === bairro);
  const m = metrics(db, { bairro });
  const streets = live(db.surveys).filter(s => s.bairro === bairro);
  const open = tasksOf(db, district, bairro).filter(t => !t.done);
  const share = (label: string, n: number, total: number, target: number): Check => {
    const p = total ? (n / total) * 100 : 0;
    return { label: `${label} ≥ ${target}%`, current: total ? `${Math.round(p)}% (${n}/${total})` : 'sem dados', ok: total > 0 && p >= target, ratio: total ? Math.min(1, target ? p / target : 1) : 0 };
  };
  return [
    { label: `Empresas registadas ≥ ${c.minCompanies}`, current: String(companies.length), ok: companies.length >= c.minCompanies, ratio: c.minCompanies ? Math.min(1, companies.length / c.minCompanies) : 1 },
    share('Ruas levantadas', streets.filter(s => s.survey === 'Levantada').length, streets.length, c.streetsPct),
    share('Empresas visitadas', m.visited, companies.length, c.visitedPct),
    share('Empresas verificadas', companies.filter(b => b.validation === 'Verificada').length, companies.length, c.verifiedPct),
    { label: 'Sem tarefas ou pendências abertas', current: String(open.length), ok: open.length === 0, ratio: open.length ? 0 : 1 },
  ];
}
export function assess(db: DB, district: string, bairro = ''): { status: Status; progress: number; checks: Check[]; ready: boolean; stale: boolean; op?: Territory } {
  const op = opOf(db, territoryId(district, bairro));
  const critical = tasksOf(db, district, bairro).some(t => t.kind === 'pendencia' && t.critical && !t.done);
  let checks: Check[], progress: number, started: boolean;
  if (bairro) {
    checks = bairroChecks(db, district, bairro);
    started = !!op?.startedAt;
    progress = started ? checks.reduce((a, c) => a + c.ratio, 0) / checks.length : 0;
  } else {
    const all = bairrosOf(db, district).map(b => assess(db, district, b));
    const done = all.filter(a => a.status === 'COMPLETED').length;
    const open = tasksOf(db, district).filter(t => !t.done).length;
    checks = [
      { label: 'Todos os bairros concluídos e validados', current: `${done}/${all.length}`, ok: all.length > 0 && done === all.length, ratio: all.length ? done / all.length : 0 },
      { label: 'Sem tarefas ou pendências abertas', current: String(open), ok: open === 0, ratio: open ? 0 : 1 },
    ];
    started = !!op?.startedAt || all.some(a => a.op?.startedAt);
    progress = all.length ? all.reduce((a, x) => a + (x.status === 'COMPLETED' ? 1 : x.progress / 100), 0) / all.length : 0;
  }
  const ready = started && checks.every(c => c.ok);
  const completed = !!op?.validatedAt && ready;
  const status: Status = critical ? 'PENDING' : completed ? 'COMPLETED' : started ? 'IN_PROGRESS' : 'NOT_STARTED';
  return { status, progress: completed ? 100 : Math.round(progress * 100), checks, ready, stale: !!op?.validatedAt && !ready, op };
}
export function setOperation(db: DB, district: string, bairro: string, patch: Partial<Territory>, text: string): DB {
  const id = territoryId(district, bairro);
  const base = opOf(db, id) ?? { district, bairro, startedAt: '', suspended: false, responsible: '', validatedAt: '', validatedBy: '' };
  return upsert(db, 'territories', { ...base, ...patch, id, deleted: false }, `${text}: ${bairro || district}`);
}
export const start = (db: DB, district: string, bairro = '') => {
  let d = setOperation(db, district, bairro, { startedAt: now(), suspended: false }, 'Expansão iniciada');
  if (bairro && !opOf(d, territoryId(district))?.startedAt) d = setOperation(d, district, '', { startedAt: now() }, 'Expansão iniciada');
  return d;
};

/** Uma validação deixa de contar quando os critérios falham: depois é preciso validar de novo, mesmo que voltem a cumprir-se. */
export function reconcile(db: DB): DB {
  const list = live(db.territories).filter(t => t.validatedAt).sort((a, b) => Number(!a.bairro) - Number(!b.bairro));
  return list.reduce((d, t) => (assess(d, t.district, t.bairro).ready ? d : setOperation(d, t.district, t.bairro, { validatedAt: '', validatedBy: '' }, 'Validação anulada: critérios deixaram de ser cumpridos')), db);
}
