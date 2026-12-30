-- Funções auxiliares (security definer para não haver recursão nas políticas de profiles)
create function my_org() returns uuid language sql stable security definer set search_path = public as $$ select organization_id from profiles where id = auth.uid() $$;
create function my_role() returns text language sql stable security definer set search_path = public as $$ select role from profiles where id = auth.uid() $$;

alter table organizations enable row level security;
alter table profiles enable row level security;
alter table districts enable row level security;
alter table neighborhoods enable row level security;
alter table activity_logs enable row level security;

create policy org_read on organizations for select to authenticated using (id = my_org());
create policy profile_read on profiles for select to authenticated using (id = auth.uid() or (organization_id = my_org() and my_role() = 'admin'));
create policy profile_admin on profiles for update to authenticated using (organization_id = my_org() and my_role() = 'admin') with check (organization_id = my_org());
create policy geo_read on districts for select to authenticated using (true);
create policy geo_read on neighborhoods for select to authenticated using (true);
create policy log_read on activity_logs for select to authenticated using (organization_id = my_org() and my_role() in ('admin','director'));

do $$
declare t text;
begin
  foreach t in array array['streets','businesses','business_contacts','business_visits','sales_opportunities','prospecting_costs','territory_surveys','attachments'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy read on %I for select to authenticated using (organization_id = my_org())', t);
    execute format('create policy ins on %I for insert to authenticated with check (organization_id = my_org() and my_role() in (''admin'',''director'',''field''))', t);
    execute format('create policy upd on %I for update to authenticated using (organization_id = my_org() and my_role() in (''admin'',''director'',''field'')) with check (organization_id = my_org())', t);
    execute format('create policy del on %I for delete to authenticated using (organization_id = my_org() and my_role() = ''admin'')', t);
  end loop;
end $$;

-- Última alteração vence: uma actualização mais antiga é ignorada.
create function keep_newest() returns trigger language plpgsql as $$ begin if new.updated_at < old.updated_at then return null; end if; return new; end $$;
create function audit() returns trigger language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  insert into activity_logs (organization_id,user_id,table_name,record_id,action,data) values ((r->>'organization_id')::uuid, auth.uid(), tg_table_name, r->>'id', tg_op, r - 'photos' - 'history' - 'location');
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['businesses','business_visits','sales_opportunities','prospecting_costs'] loop
    execute format('create trigger newest before update on %I for each row execute function keep_newest()', t);
    execute format('create trigger audit after insert or update or delete on %I for each row execute function audit()', t);
  end loop;
end $$;

revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
revoke insert, update, delete on activity_logs, districts, neighborhoods, organizations from authenticated;
revoke insert, delete on profiles from authenticated;
