export const STAGES = ['Identificada', 'Por verificar', 'Verificada', 'Por contactar', 'Contactada', 'Visita agendada', 'Visitada', 'Oportunidade', 'Proposta', 'Negociação', 'Cliente', 'Perdida', 'Inactiva'] as const;
export type Stage = (typeof STAGES)[number];
export const SECTORS = ['Comércio', 'Restauração', 'Hotelaria', 'Saúde', 'Educação', 'Construção', 'Imobiliário', 'Indústria', 'Transportes', 'Logística', 'Serviços profissionais', 'Finanças', 'Tecnologia', 'Distribuição', 'Administração pública', 'Agricultura', 'Outros'];
export const SERVICES = ['Sites e lojas online', 'Sistemas de vendas e gestão', 'Contabilidade e finanças', 'Logística e compras', 'Outro'];
export const VISIT_STATUSES = ['planeada', 'agendada', 'em curso', 'realizada', 'reagendada', 'cancelada'] as const;
export const PLANNED: readonly string[] = ['planeada', 'agendada', 'em curso', 'reagendada'];
export const VISIT_TYPES = ['Primeira visita', 'Seguimento', 'Demonstração', 'Recolha de informação', 'Entrega de proposta', 'Outra'];
export const PHASES = ['Oportunidade identificada', 'Qualificação', 'Primeiro contacto', 'Reunião', 'Proposta', 'Negociação', 'Fechada — ganha', 'Fechada — perdida'] as const;
export type Phase = (typeof PHASES)[number];
export const PRIORITIES = ['Crítica', 'Alta', 'Média', 'Baixa'];
export const COST_CATEGORIES = ['Transporte', 'Combustível', 'Alimentação', 'Comunicação', 'Materiais comerciais', 'Outros custos'];
export const VALIDATIONS = ['Identificada', 'Verificada', 'Importada'] as const;
export const POTENTIALS = ['Alto', 'Médio', 'Baixo'];
export const CHANNELS = ['Visita', 'Telefone', 'WhatsApp', 'Email'];
export const SIZES = ['Micro (1–4)', 'Pequena (5–19)', 'Média (20–99)', 'Grande (100+)'];
export const ORIGINS = ['Observado no terreno', 'Indicação', 'Contacto directo', 'Redes sociais', 'Directório público', 'Outro'];

interface Base { id: string; updatedAt: string; deleted?: boolean }
export interface Business extends Base {
  name: string; legalName: string; sector: string; subsector: string;
  district: string; bairro: string; street: string; lat: number | null; lng: number | null;
  phone: string; whatsapp: string; email: string; website: string; social: string;
  contact: string; role: string; size: string; origin: string; surveyor: string; notes: string;
  commercialOwner: string; validation: (typeof VALIDATIONS)[number]; potential: string;
  stage: Stage; qualified: boolean; archived: boolean; createdAt: string; photos: string[];
  history: { at: string; text: string }[];
}
export interface Visit extends Base { businessId: string; channel: string; date: string; time: string; status: (typeof VISIT_STATUSES)[number]; objective: string; visitType: string; photos: string[]; responsible: string; result: string; need: string; notes: string; minutes: number; nextAction: string; nextDate: string }
export interface Opportunity extends Base { businessId: string; service: string; value: number; probability: number; status: 'aberta' | 'ganha' | 'perdida'; received: number; createdAt: string; phase: Phase | ''; need: string; owner: string; nextAction: string; due: string; closedAt: string; lossReason: string; history: { at: string; text: string }[] }
export interface Expense extends Base { date: string; category: string; amount: number; district: string; bairro: string; visitId: string; responsible: string; note: string }
/** Operação de expansão de um distrito (id "d:CODE") ou bairro (id "b:CODE:nome"). O estado visual é calculado, não escolhido. */
export interface Territory extends Base { district: string; bairro: string; startedAt: string; suspended: boolean; responsible: string; validatedAt: string; validatedBy: string }
export interface Task extends Base { territoryId: string; title: string; kind: 'tarefa' | 'pendencia'; critical: boolean; done: boolean; doneAt: string; due: string; priority: string; owner: string; started: boolean; businessId: string; opportunityId: string; comments: { at: string; text: string }[]; history: { at: string; text: string }[] }
export interface Survey extends Base { name: string; district: string; bairro: string; survey: 'Por levantar' | 'Em curso' | 'Levantada' }
export interface Criteria extends Base { minCompanies: number; visitedPct: number; streetsPct: number; verifiedPct: number }
export interface ExtraBairro extends Base { district: string; name: string }
/** Zona anotada no mapa; não entra na expansão nem muda estados. */
export interface Mark extends Base { name: string; lat: number; lng: number; radius: number; note: string }
/** Decisão humana sobre uma recomendação, com a fotografia do que foi recomendado na altura. */
export interface Decision extends Base { recId: string; rule: string; title: string; problem: string; evidence: string[]; justification: string; priority: string; confidence: string; impact: string; action: string; status: 'aprovada' | 'rejeitada' | 'executada'; responsible: string; note: string; taskId: string; outcome: string; met: string; history: { at: string; text: string }[] }
/** Ligação entre duas empresas. Sem confirmação é uma hipótese. */
export interface Relation extends Base { fromId: string; toId: string; kind: string; state: 'Hipótese' | 'Confirmada'; origin: string; history: { at: string; text: string }[] }
export const RELATION_KINDS = ['Cliente de', 'Fornecedor de', 'Parceiro de', 'Mesmo grupo', 'Indicou'];
export interface DB { version: 2; marks: Mark[]; decisions: Decision[]; relations: Relation[]; businesses: Business[]; visits: Visit[]; opportunities: Opportunity[]; expenses: Expense[]; territories: Territory[]; tasks: Task[]; surveys: Survey[]; criteria: Criteria[]; extraBairros: ExtraBairro[]; log: { at: string; text: string }[] }
export const COLLECTIONS = ['businesses', 'visits', 'opportunities', 'expenses', 'territories', 'tasks', 'surveys', 'criteria', 'extraBairros', 'marks', 'decisions', 'relations'] as const;
export type Collection = (typeof COLLECTIONS)[number];
