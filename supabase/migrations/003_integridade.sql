-- Uma visita ou oportunidade só pode apontar para uma empresa da mesma organização.
alter table businesses add constraint businesses_org_id unique (organization_id, id);
alter table business_visits add constraint visits_same_org foreign key (organization_id, business_id) references businesses (organization_id, id);
alter table sales_opportunities add constraint opportunities_same_org foreign key (organization_id, business_id) references businesses (organization_id, id);
