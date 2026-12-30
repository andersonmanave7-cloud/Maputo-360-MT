export const STAGES = ['Identificada', 'Por visitar', 'Visitada', 'Contactada', 'Interessada', 'Em negociação', 'Cliente', 'Perdida', 'Inactiva'] as const;
export type Stage = (typeof STAGES)[number];
export const SECTORS = ['Comércio', 'Restauração', 'Hotelaria', 'Saúde', 'Educação', 'Construção', 'Imobiliário', 'Indústria', 'Transportes', 'Logística', 'Serviços profissionais', 'Finanças', 'Tecnologia', 'Distribuição', 'Administração pública', 'Outros'];
export const SERVICES = ['Sites e lojas online', 'Sistemas de vendas e gestão', 'Contabilidade e finanças', 'Logística e compras', 'Outro'];
export const COST_CATEGORIES = ['Transporte', 'Combustível', 'Alimentação', 'Comunicação', 'Materiais comerciais', 'Outros custos'];
export const SIZES = ['Micro (1–4)', 'Pequena (5–19)', 'Média (20–99)', 'Grande (100+)'];
export const ORIGINS = ['Observado no terreno', 'Indicação', 'Contacto directo', 'Redes sociais', 'Directório público', 'Outro'];

interface Base { id: string; updatedAt: string; deleted?: boolean }
export interface Business extends Base {
  name: string; legalName: string; sector: string; subsector: string;
  district: string; bairro: string; street: string; lat: number | null; lng: number | null;
  phone: string; whatsapp: string; email: string; website: string; social: string;
  contact: string; role: string; size: string; origin: string; surveyor: string; notes: string;
  stage: Stage; qualified: boolean; archived: boolean; createdAt: string; photos: string[];
  history: { at: string; text: string }[];
}
export interface Visit extends Base { businessId: string; date: string; time: string; status: 'agendada' | 'realizada' | 'cancelada'; responsible: string; result: string; need: string; notes: string; minutes: number; nextAction: string; nextDate: string }
export interface Opportunity extends Base { businessId: string; service: string; value: number; probability: number; status: 'aberta' | 'ganha' | 'perdida'; received: number; createdAt: string }
export interface Expense extends Base { date: string; category: string; amount: number; district: string; bairro: string; visitId: string; responsible: string; note: string }
export interface DB { version: 2; businesses: Business[]; visits: Visit[]; opportunities: Opportunity[]; expenses: Expense[]; extraBairros: { id: string; district: string; name: string }[]; log: { at: string; text: string }[] }
export const COLLECTIONS = ['businesses', 'visits', 'opportunities', 'expenses'] as const;
export type Collection = (typeof COLLECTIONS)[number];
