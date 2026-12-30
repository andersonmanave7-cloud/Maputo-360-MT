/** Ligação real ao Supabase. Sem as variáveis de ambiente, a aplicação funciona só neste dispositivo. */
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { DB, COLLECTIONS, Collection } from '../types';
import { parse } from './store';

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

export const TABLES: Record<Collection, string> = { businesses: 'businesses', visits: 'business_visits', opportunities: 'sales_opportunities', expenses: 'prospecting_costs', territories: 'territorial_operations', tasks: 'territorial_tasks', surveys: 'territory_surveys', criteria: 'territorial_criteria', extraBairros: 'custom_neighborhoods', marks: 'territorial_marks' };
const snake = (s: string) => s.replace(/[A-Z]/g, c => '_' + c.toLowerCase());
const camel = (s: string) => s.replace(/_(\w)/g, (_, c) => c.toUpperCase());
const DATES = ['date', 'nextDate', 'due', 'startedAt', 'validatedAt', 'doneAt'];
export const toRow = (r: any, org: string) => ({ organization_id: org, ...Object.fromEntries(Object.entries(r).map(([k, v]) => [snake(k), DATES.includes(k) && v === '' ? null : v])), deleted: !!r.deleted });
export const fromRow = (r: any) => Object.fromEntries(Object.entries(r).filter(([k]) => !['organization_id', 'location', 'created_by', 'synced_at'].includes(k)).map(([k, v]) => [camel(k), v === null && k !== 'lat' && k !== 'lng' ? '' : v]));

/** Envia o que é mais recente aqui e recebe o que é mais recente no servidor (vence a última alteração). */
export async function sync(db: DB): Promise<DB> {
  if (!supabase) throw new Error('Supabase não está configurado.');
  const { data: profile, error: pe } = await supabase.from('profiles').select('organization_id').single();
  if (pe || !profile) throw new Error('A sua conta ainda não tem perfil numa organização. Veja o README.');
  const out: any = { ...db };
  for (const c of COLLECTIONS) {
    const remote: any[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(TABLES[c]).select('*').order('id').range(from, from + 999);
      if (error) throw new Error(error.message);
      remote.push(...data.map(fromRow));
      if (data.length < 1000) break;
    }
    const merged = new Map<string, any>(remote.map(r => [r.id, r]));
    const push = (db[c] as any[]).filter(l => { const r = merged.get(l.id); const newer = !r || Date.parse(l.updatedAt) > Date.parse(r.updatedAt); if (newer) merged.set(l.id, l); return newer; });
    if (push.length) { const { error } = await supabase.from(TABLES[c]).upsert(push.map(r => toRow(r, profile.organization_id))); if (error) throw new Error(error.message); }
    out[c] = [...merged.values()];
  }
  return parse(JSON.stringify(out));
}
