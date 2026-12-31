/** Ligação real ao Supabase. Sem as variáveis de ambiente, a aplicação funciona só neste dispositivo. */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { DB, COLLECTIONS, Collection } from '../types';
import { parse } from './store';

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

export const TABLES: Record<Collection, string> = { businesses: 'businesses', visits: 'business_visits', opportunities: 'sales_opportunities', expenses: 'prospecting_costs', territories: 'territorial_operations', tasks: 'territorial_tasks', surveys: 'territory_surveys', criteria: 'territorial_criteria', extraBairros: 'custom_neighborhoods', marks: 'territorial_marks', decisions: 'intelligence_decisions', relations: 'business_relations' };
const snake = (s: string) => s.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
const camel = (s: string) => s.replace(/_(\w)/g, (_, c) => c.toUpperCase());
const DATES = ['date', 'nextDate', 'due', 'startedAt', 'validatedAt', 'doneAt', 'closedAt'];
export const toRow = (r: any, org: string) => ({ organization_id: org, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [snake(k), DATES.includes(k) && v === '' ? null : v])), deleted: !!r.deleted });
export const fromRow = (r: any) => Object.fromEntries(Object.entries(r).filter(([k]) => !['organization_id', 'location', 'created_by', 'synced_at'].includes(k)).map(([k, v]) => [camel(k), v === null && k !== 'lat' && k !== 'lng' ? '' : v]));

type Snapshot = Record<string, string>;
export interface Conflict { collection: Collection; at: string; other: any }
/** Versão de cada registo na última sincronização: é assim que se sabe o que mudou de cada lado. */
export const snapshot = (db: DB): Snapshot => Object.fromEntries(COLLECTIONS.flatMap(c => (db[c] as any[]).map(r => [`${c}:${r.id}`, String(Date.parse(r.updatedAt))])));
const changed = (base: Snapshot, c: string, r: any) => { const b = base[`${c}:${r.id}`]; return !b || Date.parse(r.updatedAt) !== (Number(b) || Date.parse(b)); };
export const pending = (db: DB, base: Snapshot) => COLLECTIONS.reduce((n, c) => n + (db[c] as any[]).filter(r => changed(base, c, r)).length, 0);

/** Vence a alteração mais recente; se os dois lados mudaram, a preterida fica guardada para revisão. */
export function merge(c: Collection, local: any[], remote: any[], base: Snapshot) {
  const merged = new Map<string, any>(remote.map(r => [r.id, r]));
  const push: any[] = [], conflicts: Conflict[] = [];
  for (const l of local) {
    const r = merged.get(l.id);
    const newer = !r || Date.parse(l.updatedAt) > Date.parse(r.updatedAt);
    if (r && base[`${c}:${l.id}`] && changed(base, c, l) && changed(base, c, r) && Date.parse(l.updatedAt) !== Date.parse(r.updatedAt)) conflicts.push({ collection: c, at: new Date().toISOString(), other: newer ? r : l });
    if (newer) { merged.set(l.id, l); push.push(l); }
  }
  return { merged: [...merged.values()], push, conflicts };
}
/** Junta o resultado com o que foi gravado enquanto a sincronização decorria. */
export function absorb(current: DB, synced: DB): DB {
  const out: any = { ...current };
  for (const c of COLLECTIONS) {
    const map = new Map<string, any>((synced[c] as any[]).map(r => [r.id, r]));
    for (const r of current[c] as any[]) { const s = map.get(r.id); if (!s || Date.parse(r.updatedAt) > Date.parse(s.updatedAt)) map.set(r.id, r); }
    out[c] = [...map.values()];
  }
  return out;
}
/** Repete apenas falhas de rede, esperando cada vez mais. */
export async function retry<T extends { error: { message: string } | null }>(call: () => PromiseLike<T>, delay = 800): Promise<T> {
  let out = await call();
  for (let i = 0; i < 2 && out.error && /fetch|network|timeout/i.test(out.error.message); i++) {
    await new Promise(r => setTimeout(r, delay * 2 ** i)); out = await call();
  }
  return out;
}

export async function sync(db: DB, base: Snapshot = {}): Promise<{ db: DB; conflicts: Conflict[]; sent: number }> {
  if (!supabase) throw new Error('Supabase não está configurado.');
  const { data: profile, error: pe } = await supabase.from('profiles').select('organization_id').single();
  if (pe || !profile) throw new Error('A sua conta ainda não tem perfil numa organização. Veja o README.');
  const out: any = { ...db }; const conflicts: Conflict[] = []; let sent = 0;
  for (const c of COLLECTIONS) {
    const remote: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await retry(() => supabase!.from(TABLES[c]).select('*').order('id').range(from, from + 999));
      if (error) throw new Error(error.message);
      remote.push(...data!.map(fromRow));
      if (data!.length < 1000) break;
    }
    const r = merge(c, db[c] as any[], remote, base);
    if (r.push.length) { const { error } = await retry(() => supabase!.from(TABLES[c]).upsert(r.push.map(x => toRow(x, profile.organization_id)))); if (error) throw new Error(error.message); }
    out[c] = r.merged; conflicts.push(...r.conflicts); sent += r.push.length;
  }
  return { db: parse(JSON.stringify(out)), conflicts, sent };
}
