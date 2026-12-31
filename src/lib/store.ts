import { Business, DB, Stage, STAGES, Collection } from '../types';
import { DISTRICTS, norm } from '../data/territory';

/** Mesma chave da versão anterior: os registos existentes são lidos e convertidos. */
export const KEY = 'm360.db.v1';
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export const now = () => new Date().toISOString();
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Maputo' }).format(new Date());
export const empty = (): DB => ({ version: 2, businesses: [], visits: [], opportunities: [], expenses: [], territories: [], tasks: [], surveys: [], criteria: [], extraBairros: [], marks: [], decisions: [], relations: [], log: [] });

const OLD: Record<string, Stage> = { 'Identificado': 'Identificada', 'Por visitar': 'Por contactar', 'Contactado': 'Contactada', 'Qualificado': 'Oportunidade', 'Interessada': 'Oportunidade', 'Reunião marcada': 'Visita agendada', 'Proposta enviada': 'Proposta', 'Em negociação': 'Negociação', 'Conquistado': 'Cliente', 'Perdido': 'Perdida' };
export const districtOf = (bairro: string) => DISTRICTS.find(d => d.bairros.includes(bairro))?.name ?? '';
export const blankBusiness = (): Business => ({
  id: '', updatedAt: '', name: '', legalName: '', sector: '', subsector: '', district: '', bairro: '', street: '', lat: null, lng: null,
  phone: '', whatsapp: '', email: '', website: '', social: '', contact: '', role: '', size: '', origin: 'Observado no terreno', surveyor: '', notes: '', commercialOwner: '', validation: 'Identificada', potential: '',
  stage: 'Identificada', qualified: false, archived: false, createdAt: '', photos: [], history: [],
});

export function parse(text: string): DB {
  const raw = JSON.parse(text);
  if ((raw?.version !== 1 && raw?.version !== 2) || !['businesses', 'visits', 'opportunities', 'expenses'].every(k => Array.isArray(raw[k]))) throw new Error('Isto não é uma cópia do Maputo 360.');
  if (!raw.businesses.every((b: any) => typeof b.id === 'string' && typeof b.name === 'string')) throw new Error('A cópia tem empresas incompletas.');
  const stamp = (r: any) => ({ ...r, updatedAt: r.updatedAt || r.createdAt || now() });
  return {
    ...empty(), ...raw, version: 2,
    businesses: raw.businesses.map((b: any) => stamp({ ...blankBusiness(), ...b, stage: STAGES.includes(b.stage) ? b.stage : OLD[b.stage] ?? 'Identificada', district: b.district && b.district !== 'Por classificar' ? b.district : districtOf(b.bairro) })),
    visits: raw.visits.map((v: any) => stamp({ channel: 'Visita', time: '', status: 'realizada', responsible: '', result: '', need: '', notes: '', minutes: 0, nextAction: '', nextDate: '', objective: '', visitType: '', photos: [], ...v })),
    opportunities: raw.opportunities.map((o: any) => stamp({ phase: '', need: '', owner: '', nextAction: '', due: '', closedAt: '', lossReason: '', history: [], ...o })),
    expenses: raw.expenses.map((e: any) => stamp({ district: districtOf(e.bairro), visitId: '', responsible: '', note: '', ...e })),
    territories: (raw.territories || []).map(stamp), tasks: (raw.tasks || []).map((t: any) => stamp({ priority: '', owner: '', started: false, businessId: '', opportunityId: '', comments: [], history: [], ...t })), surveys: (raw.surveys || []).map(stamp), criteria: (raw.criteria || []).map(stamp),
    extraBairros: (raw.extraBairros || []).map(stamp), marks: (raw.marks || []).map(stamp),
    decisions: (raw.decisions || []).map((d: any) => stamp({ evidence: [], history: [], ...d })), relations: (raw.relations || []).map((r: any) => stamp({ history: [], ...r })),
  };
}
export function load(): { db: DB; error: string } {
  try { const t = localStorage.getItem(KEY); return { db: t ? parse(t) : empty(), error: '' }; }
  catch { return { db: empty(), error: 'Não foi possível ler os dados guardados. Nada será substituído; exporte o texto em Configurações.' }; }
}
export function persist(db: DB) { localStorage.setItem(KEY, JSON.stringify(db)); }

export function upsert<K extends Collection>(db: DB, key: K, item: Partial<DB[K][number]> & { id?: string }, log?: string): DB {
  const list = db[key] as any[];
  const id = item.id || uid();
  const found = list.find(x => x.id === id);
  const next = { ...found, ...item, id, updatedAt: now() };
  return { ...db, [key]: found ? list.map(x => (x.id === id ? next : x)) : [...list, next], log: log ? [...db.log, { at: now(), text: log }].slice(-500) : db.log };
}
/** Registos apagados ficam marcados (para a sincronização os propagar). */
export const live = <T extends { deleted?: boolean }>(l: T[]) => l.filter(x => !x.deleted);
export function duplicates(db: DB, b: Business) {
  const digits = (s: string) => s.replace(/\D/g, '').slice(-9);
  return live(db.businesses).filter(o => o.id !== b.id && ((norm(o.name) === norm(b.name) && o.bairro === b.bairro) || (digits(b.phone).length === 9 && digits(o.phone) === digits(b.phone))));
}
