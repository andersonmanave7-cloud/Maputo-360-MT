/** Motor de decisão: regras fixas e explicáveis sobre os registos. Não é aprendizagem automática. */
import { DB, Decision, PLANNED } from '../types';
import { live, now, today, uid, upsert, duplicates } from '../lib/store';
import { active } from '../lib/metrics';
import { assess, bairrosOf, tasksOf, territoryId } from '../lib/expansion';
import { DISTRICTS } from '../data/territory';
import { saveTask } from '../lib/workflow';

export interface Recommendation {
  id: string; rule: string; title: string; problem: string; evidence: string[]; justification: string; priority: 'Crítica' | 'Alta' | 'Média' | 'Baixa';
  confidence: 'alta' | 'média' | 'baixa'; impact: string; action: string; depends: string; responsible: string; company?: string; district?: string; bairro?: string;
}
export const RULES: Record<string, string> = {
  seguimento: 'Última visita realizada tem próxima acção com data vencida e não há visita planeada depois.',
  'sem-proximo-passo': 'Oportunidade aberta sem próximo passo ou sem prazo.',
  pendencia: 'Existe pendência crítica aberta num território.',
  'por-visitar': 'Bairro com empresas registadas que nunca foram visitadas.',
  'por-verificar': 'Bairro com empresas sem validação.',
  concluir: 'Bairro em expansão com todos os critérios cumpridos, à espera de validação.',
  duplicado: 'Duas fichas activas com o mesmo nome e bairro, ou o mesmo telefone.',
};
const rank = { Crítica: 0, Alta: 1, Média: 2, Baixa: 3 };

export function recommendations(db: DB, ref = today()): Recommendation[] {
  const out: Recommendation[] = [];
  const companies = active(db);
  const visits = live(db.visits);
  const add = (r: Omit<Recommendation, 'justification'>) => out.push({ ...r, justification: RULES[r.rule] });
  for (const b of companies) {
    const mine = visits.filter(v => v.businessId === b.id).sort((a, c) => (a.date + a.time).localeCompare(c.date + c.time));
    const last = mine.filter(v => v.status === 'realizada').at(-1);
    if (last?.nextDate && last.nextDate < ref && !mine.some(v => PLANNED.includes(v.status) && v.date >= last.nextDate))
      add({ id: `seguimento:${b.id}:${last.nextDate}`, rule: 'seguimento', title: `Retomar contacto com ${b.name}`, problem: 'Seguimento vencido', evidence: [`Visita de ${last.date}`, `Próxima acção: ${last.nextAction || 'sem descrição'} até ${last.nextDate}`], priority: 'Alta', confidence: 'alta', impact: 'Evita perder um contacto já iniciado', action: 'Agendar visita ou contacto', depends: b.phone || b.whatsapp ? 'Nenhuma' : 'Falta telefone na ficha', responsible: last.responsible || b.commercialOwner, company: b.id, district: b.district, bairro: b.bairro });
    for (const o of live(db.opportunities).filter(o => o.businessId === b.id && o.status === 'aberta' && (!o.nextAction || !o.due)))
      add({ id: `sem-proximo-passo:${o.id}`, rule: 'sem-proximo-passo', title: `Definir próximo passo: ${b.name}`, problem: 'Oportunidade sem seguimento definido', evidence: [`${o.service}, ${o.value} MZN, aberta a ${o.createdAt}`, o.need ? `Necessidade: ${o.need}` : 'Necessidade não registada'], priority: o.value > 0 ? 'Alta' : 'Média', confidence: 'alta', impact: `Valor potencial registado: ${o.value} MZN (hipótese)`, action: 'Registar próximo passo e prazo', depends: 'Nenhuma', responsible: o.owner || b.commercialOwner, company: b.id, district: b.district, bairro: b.bairro });
    const dup = duplicates(db, b).filter(d => !d.archived && d.id > b.id);
    if (dup.length) add({ id: `duplicado:${b.id}`, rule: 'duplicado', title: `Rever possível duplicado: ${b.name}`, problem: 'Fichas que podem ser a mesma empresa', evidence: [b.name, ...dup.map(d => `${d.name} (${d.bairro})`)], priority: 'Média', confidence: 'média', impact: 'Indicadores contam a empresa mais de uma vez', action: 'Comparar e arquivar a repetida', depends: 'Confirmação humana', responsible: '', company: b.id, district: b.district, bairro: b.bairro });
  }
  for (const d of DISTRICTS) {
    for (const t of tasksOf(db, d.name).filter(t => !t.done && t.critical && t.kind === 'pendencia'))
      add({ id: `pendencia:${t.id}`, rule: 'pendencia', title: `Resolver: ${t.title}`, problem: 'Pendência crítica', evidence: [`Território ${t.territoryId.split(':')[2] ?? d.name}`, t.due ? `Prazo ${t.due}` : 'Sem prazo'], priority: 'Crítica', confidence: 'alta', impact: 'O território fica vermelho e não pode ser concluído', action: 'Resolver a pendência', depends: 'Nenhuma', responsible: t.owner, district: d.name, bairro: t.territoryId.split(':')[2] });
    for (const bairro of bairrosOf(db, d.name)) {
      const here = companies.filter(b => b.bairro === bairro);
      const a = assess(db, d.name, bairro);
      if (a.op && a.ready && a.status !== 'COMPLETED' && a.status !== 'PENDING') add({ id: `concluir:${territoryId(d.name, bairro)}`, rule: 'concluir', title: `Validar conclusão de ${bairro}`, problem: 'Bairro pronto e por validar', evidence: a.checks.map(c => `${c.label}: ${c.current}`), priority: 'Média', confidence: 'alta', impact: 'O bairro passa a verde', action: 'Direcção valida a conclusão', depends: 'Perfil de direcção', responsible: a.op.responsible, district: d.name, bairro });
      if (!here.length) continue;
      const never = here.filter(b => !visits.some(v => v.businessId === b.id && v.status === 'realizada' && v.channel === 'Visita'));
      const unver = here.filter(b => b.validation !== 'Verificada');
      const conf = here.length >= 10 ? 'alta' : here.length >= 3 ? 'média' : 'baixa';
      if (never.length) add({ id: `por-visitar:${bairro}`, rule: 'por-visitar', title: `Visitar ${never.length} empresa(s) em ${bairro}`, problem: 'Empresas sem visita', evidence: never.slice(0, 8).map(b => b.name), priority: never.length >= 10 ? 'Alta' : 'Média', confidence: conf, impact: `Cobertura do bairro subiria de ${Math.round(((here.length - never.length) / here.length) * 100)}% para 100%`, action: 'Planear visitas', depends: 'Equipa disponível', responsible: a.op?.responsible ?? '', district: d.name, bairro });
      if (unver.length) add({ id: `por-verificar:${bairro}`, rule: 'por-verificar', title: `Verificar ${unver.length} registo(s) em ${bairro}`, problem: 'Dados sem validação', evidence: unver.slice(0, 8).map(b => b.name), priority: 'Baixa', confidence: conf, impact: 'Aumenta a fiabilidade dos indicadores', action: 'Confirmar no terreno e marcar como verificada', depends: 'Visita', responsible: a.op?.responsible ?? '', district: d.name, bairro });
    }
  }
  return out.sort((a, b) => rank[a.priority] - rank[b.priority]);
}

/** Aprovar cria uma tarefa; nada é executado sozinho. */
export function decide(db: DB, r: Recommendation, status: 'aprovada' | 'rejeitada', responsible = '', note = ''): DB {
  let d = db, taskId = '';
  if (status === 'aprovada') {
    taskId = uid();
    d = saveTask(d, { id: taskId, title: r.title, priority: r.priority, owner: responsible || r.responsible, businessId: r.company ?? '', territoryId: r.district ? territoryId(r.district, r.bairro) : '' }, 'Criada a partir de recomendação');
  }
  const { id: recId, depends: _d, company: _c, district: _di, bairro: _b, ...rest } = r;
  return upsert(d, 'decisions', { ...rest, id: uid(), recId, status, responsible: responsible || r.responsible, note, taskId, outcome: '', met: '', history: [{ at: now(), text: `Recomendação ${status}${note ? ': ' + note : ''}` }] }, `Recomendação ${status}: ${r.title}`);
}
export function recordOutcome(db: DB, id: string, outcome: string, met: string): DB {
  const x = db.decisions.find(d => d.id === id)!;
  return upsert(db, 'decisions', { id, status: 'executada', outcome, met, history: [...x.history, { at: now(), text: `Resultado (${met}): ${outcome}` }] }, `Resultado registado: ${x.title}`);
}
/** Retorno por regra: o que foi aprovado, rejeitado e se produziu o esperado. */
export function feedback(db: DB) {
  const list: Decision[] = live(db.decisions);
  return Object.keys(RULES).map(rule => { const l = list.filter(d => d.rule === rule); return { rule, total: l.length, rejected: l.filter(d => d.status === 'rejeitada').length, met: l.filter(d => d.met === 'sim').length, partial: l.filter(d => d.met === 'parcial').length, failed: l.filter(d => d.met === 'não').length }; }).filter(x => x.total);
}
