import { DB, Business, Stage } from '../types';
import { live } from './store';

const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
const div = (a: number, b: number) => (b > 0 ? a / b : null);
export const mzn = (n: number | null) => (n === null ? null : new Intl.NumberFormat('pt-MZ', { maximumFractionDigits: 0 }).format(n) + ' MZN');
export const pct = (n: number | null) => (n === null ? null : n.toFixed(1) + '%');
export const stageColor = (s: Stage) => (s === 'Cliente' ? '#72B99A' : s === 'Perdida' || s === 'Inactiva' ? '#D86F75' : s === 'Identificada' ? '#8a9aa8' : s === 'Negociação' || s === 'Proposta' || s === 'Oportunidade' ? '#D9AD59' : '#3d9bff');
export const active = (db: DB) => live(db.businesses).filter(b => !b.archived);

export function metrics(db: DB, filter?: { district?: string; bairro?: string }) {
  const ok = (x: { district: string; bairro: string }) => (!filter?.district || x.district === filter.district) && (!filter?.bairro || x.bairro === filter.bairro);
  const companies = active(db).filter(ok);
  const ids = new Set(companies.map(b => b.id));
  const visits = live(db.visits).filter(v => ids.has(v.businessId) && v.status === 'realizada' && v.channel === 'Visita');
  const opps = live(db.opportunities).filter(o => ids.has(o.businessId));
  const expenses = live(db.expenses).filter(ok);
  const cost = sum(expenses.map(e => e.amount));
  const visited = new Set(visits.map(v => v.businessId)).size;
  const won = opps.filter(o => o.status === 'ganha');
  const clients = new Set([...won.map(o => o.businessId), ...companies.filter(b => b.stage === 'Cliente').map(b => b.id)]).size;
  const open = opps.filter(o => o.status === 'aberta');
  const contracted = sum(won.map(o => o.value));
  const per = (n: number) => (expenses.length ? div(cost, n) : null);
  const conv = div(clients * 100, visited);
  return {
    companies: companies.length, visited, toVisit: companies.length - visited, visits: visits.length, qualified: companies.filter(b => b.qualified).length,
    open: open.length, opportunities: opps.length, clients, withPhone: companies.filter(b => b.phone.trim()).length,
    coverage: div(visited * 100, companies.length), conversion: conv === null ? null : Math.min(100, conv),
    cost, hasCost: expenses.length > 0, pipeline: sum(open.map(o => o.value)), expected: sum(open.map(o => (o.value * o.probability) / 100)),
    contracted, received: sum(won.map(o => o.received)),
    costPerVisit: per(visits.length), costPerCompany: per(companies.length), costPerOpportunity: per(opps.length), cac: per(clients),
    roi: cost > 0 ? ((contracted - cost) / cost) * 100 : null,
    sectors: Object.entries(companies.reduce<Record<string, number>>((a, b) => ((a[b.sector || 'Sem sector'] = (a[b.sector || 'Sem sector'] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1]),
  };
}
export function monthly(db: DB, district?: string) {
  const ids = new Set(active(db).filter(b => !district || b.district === district).map(b => b.id));
  const m: Record<string, { companies: number; visits: number }> = {};
  const add = (date: string, k: 'companies' | 'visits') => { const key = date.slice(0, 7); (m[key] ||= { companies: 0, visits: 0 })[k]++; };
  active(db).filter(b => ids.has(b.id)).forEach((b: Business) => add(b.createdAt || b.updatedAt, 'companies'));
  live(db.visits).filter(v => ids.has(v.businessId) && v.status === 'realizada' && v.channel === 'Visita').forEach(v => add(v.date, 'visits'));
  return Object.entries(m).sort().slice(-12);
}
export const WEIGHTS = { density: ['Empresas identificadas', 20], opportunities: ['Oportunidades abertas', 20], potential: ['Valor esperado', 20], contacts: ['Contactos com telefone', 10], access: ['Baixo custo por visita', 15], gap: ['Empresas por visitar', 15] } as const;
export type WeightKey = keyof typeof WEIGHTS;
export function priority(db: DB, bairros: string[], weights: Record<WeightKey, number>) {
  const rows = bairros.map(name => ({ name, m: metrics(db, { bairro: name }) })).filter(r => r.m.companies > 0);
  if (rows.length < 2) return [];
  const vals: Record<WeightKey, number | null>[] = rows.map(({ m }) => ({ density: m.companies, opportunities: m.open, potential: m.open ? m.expected : null, contacts: m.withPhone / m.companies, access: m.costPerVisit, gap: m.toVisit / m.companies }));
  const keys = Object.keys(weights) as WeightKey[];
  const total = sum(Object.values(weights));
  return rows.map((r, i) => {
    let s = 0, used = 0;
    for (const k of keys) {
      const v = vals[i][k]; const col = vals.map(x => x[k]).filter((x): x is number => x !== null);
      if (v === null || col.length < 2) continue;
      const min = Math.min(...col), max = Math.max(...col);
      let n = max === min ? 0.5 : (v - min) / (max - min);
      if (k === 'access' && max !== min) n = 1 - n;
      s += n * weights[k]; used += weights[k];
    }
    const score = used ? Math.round((s / used) * 100) : 0, cover = total ? used / total : 0;
    return { name: r.name, score, sample: r.m.companies, cover, confidence: r.m.companies >= 30 && cover > 0.8 ? 'alta' : r.m.companies >= 10 && cover > 0.6 ? 'média' : 'baixa' };
  }).sort((a, b) => b.score - a.score);
}
