-- Decisões sobre recomendações e relações entre empresas. Só acrescenta tabelas.
create table intelligence_decisions (
  id text not null, organization_id uuid not null references organizations(id), rec_id text not null, rule text not null default '',
  title text not null, problem text not null default '', evidence jsonb not null default '[]', justification text not null default '',
  priority text not null default '', confidence text not null default '', impact text not null default '', action text not null default '',
  status text not null check (status in ('aprovada','rejeitada','executada')), responsible text not null default '', note text not null default '',
  task_id text not null default '', outcome text not null default '', met text not null default '', history jsonb not null default '[]',
  deleted boolean not null default false, updated_at timestamptz not null default now(), primary key (organization_id, id)
);
create table business_relations (
  id text not null, organization_id uuid not null references organizations(id), from_id text not null references businesses(id) on delete cascade,
  to_id text not null references businesses(id) on delete cascade, kind text not null, state text not null default 'Hipótese' check (state in ('Hipótese','Confirmada')),
  origin text not null default '', history jsonb not null default '[]',
  deleted boolean not null default false, updated_at timestamptz not null default now(), primary key (organization_id, id), check (from_id <> to_id)
);
-- Uma relação só liga empresas da própria organização.
create function guard_relation() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from businesses where id in (new.from_id, new.to_id) and organization_id = new.organization_id) <> 2 then raise exception 'Empresa de outra organização'; end if;
  return new;
end $$;
create trigger guard before insert or update on business_relations for each row execute function guard_relation();

-- Aprovar ou rejeitar é da direcção e da administração.
create function guard_decision() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and coalesce(my_role(),'') not in ('admin','director')
     and not exists (select 1 from intelligence_decisions d where d.organization_id = new.organization_id and d.id = new.id and d.status = new.status) then
    raise exception 'Só a direcção decide sobre recomendações';
  end if;
  return new;
end $$;
create trigger guard before insert or update on intelligence_decisions for each row execute function guard_decision();

do $$
declare t text;
begin
  foreach t in array array['intelligence_decisions','business_relations'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy read on %I for select to authenticated using (organization_id = my_org())', t);
    execute format('create policy ins on %I for insert to authenticated with check (organization_id = my_org() and my_role() in (''admin'',''director'',''field''))', t);
    execute format('create policy upd on %I for update to authenticated using (organization_id = my_org() and my_role() in (''admin'',''director'',''field'')) with check (organization_id = my_org())', t);
    execute format('create policy del on %I for delete to authenticated using (organization_id = my_org() and my_role() = ''admin'')', t);
    execute format('create trigger newest before update on %I for each row execute function keep_newest()', t);
    execute format('create trigger audit after insert or update or delete on %I for each row execute function audit()', t);
  end loop;
end $$;
revoke all on intelligence_decisions, business_relations from anon;
grant select, insert, update, delete on intelligence_decisions, business_relations to authenticated;
