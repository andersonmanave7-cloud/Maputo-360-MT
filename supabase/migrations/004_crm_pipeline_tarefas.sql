-- Fases de oportunidades, estados de visita, tarefas com responsável e estados comerciais adicionais.
-- Só acrescenta colunas e alarga restrições: não apaga nem reescreve registos.
alter table businesses drop constraint businesses_stage_check;
alter table businesses add constraint businesses_stage_check check (stage in ('Identificada','Por verificar','Verificada','Por contactar','Contactada','Visita agendada','Visitada','Oportunidade','Proposta','Negociação','Cliente','Perdida','Inactiva'));

alter table business_visits drop constraint business_visits_status_check;
alter table business_visits add constraint business_visits_status_check check (status in ('planeada','agendada','em curso','realizada','reagendada','cancelada'));
alter table business_visits
  add column objective text not null default '',
  add column visit_type text not null default '',
  add column photos jsonb not null default '[]';

alter table sales_opportunities
  add column phase text not null default '' check (phase in ('','Oportunidade identificada','Qualificação','Primeiro contacto','Reunião','Proposta','Negociação','Fechada — ganha','Fechada — perdida')),
  add column need text not null default '',
  add column owner text not null default '',
  add column next_action text not null default '',
  add column due date,
  add column closed_at date,
  add column loss_reason text not null default '',
  add column history jsonb not null default '[]';

alter table territorial_tasks
  add column priority text not null default '' check (priority in ('','Crítica','Alta','Média','Baixa')),
  add column owner text not null default '',
  add column started boolean not null default false,
  add column business_id text not null default '',
  add column opportunity_id text not null default '',
  add column comments jsonb not null default '[]',
  add column history jsonb not null default '[]';
