create extension if not exists postgis;

create table organizations (id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz not null default now());
create table profiles (id uuid primary key references auth.users(id) on delete cascade, organization_id uuid not null references organizations(id), full_name text not null default '', role text not null default 'viewer' check (role in ('admin','director','field','viewer')));

create table districts (code text primary key, name text not null unique, geom geometry(MultiPolygon,4326), geom_source text, geom_validated boolean not null default false);
create table neighborhoods (id uuid primary key default gen_random_uuid(), district_code text not null references districts(code), name text not null, code text not null unique, geom geometry(MultiPolygon,4326), geom_source text, geom_validated boolean not null default false, unique (district_code, name));
create table streets (id uuid primary key default gen_random_uuid(), organization_id uuid not null references organizations(id), name text not null, district_code text references districts(code), neighborhood_id uuid references neighborhoods(id), geom geometry(MultiLineString,4326), source text not null default '', survey text not null default 'Por levantar');

create table businesses (
  id text primary key, organization_id uuid not null references organizations(id),
  name text not null, legal_name text not null default '', sector text not null default '', subsector text not null default '',
  district text not null default '', bairro text not null default '', street text not null default '',
  lat double precision check (lat between -90 and 90), lng double precision check (lng between -180 and 180),
  location geometry(Point,4326) generated always as (case when lat is null or lng is null then null else st_setsrid(st_makepoint(lng,lat),4326) end) stored,
  phone text not null default '', whatsapp text not null default '', email text not null default '', website text not null default '', social text not null default '',
  contact text not null default '', role text not null default '', size text not null default '', origin text not null default '', surveyor text not null default '', notes text not null default '',
  stage text not null default 'Identificada' check (stage in ('Identificada','Contactada','Visita agendada','Visitada','Oportunidade','Proposta','Negociação','Cliente','Perdida','Inactiva')),
  commercial_owner text not null default '', validation text not null default 'Identificada' check (validation in ('Identificada','Verificada','Importada')), potential text not null default '',
  qualified boolean not null default false, archived boolean not null default false, deleted boolean not null default false,
  photos jsonb not null default '[]', history jsonb not null default '[]',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), created_by uuid default auth.uid()
);
create table business_contacts (id uuid primary key default gen_random_uuid(), organization_id uuid not null references organizations(id), business_id text not null references businesses(id) on delete cascade, name text not null, role text, phone text, email text);
create table business_visits (
  id text primary key, organization_id uuid not null references organizations(id), business_id text not null references businesses(id) on delete cascade, channel text not null default 'Visita',
  date date, time text not null default '', status text not null default 'realizada' check (status in ('agendada','realizada','cancelada')),
  responsible text not null default '', result text not null default '', need text not null default '', notes text not null default '', minutes integer not null default 0 check (minutes >= 0),
  next_action text not null default '', next_date date, deleted boolean not null default false, updated_at timestamptz not null default now(), created_by uuid default auth.uid()
);
create table sales_opportunities (
  id text primary key, organization_id uuid not null references organizations(id), business_id text not null references businesses(id) on delete cascade,
  service text not null, value numeric(14,2) not null check (value >= 0), probability integer not null check (probability between 0 and 100),
  status text not null check (status in ('aberta','ganha','perdida')), received numeric(14,2) not null default 0, created_at date default current_date,
  deleted boolean not null default false, updated_at timestamptz not null default now(), created_by uuid default auth.uid()
);
create table prospecting_costs (
  id text primary key, organization_id uuid not null references organizations(id), date date, category text not null, amount numeric(14,2) not null check (amount >= 0),
  district text not null default '', bairro text not null default '', visit_id text not null default '', responsible text not null default '', note text not null default '',
  deleted boolean not null default false, updated_at timestamptz not null default now(), created_by uuid default auth.uid()
);
-- Expansão territorial. A chave inclui a organização porque os identificadores (ex.: d:KPF) são estáveis.
create table territorial_operations (
  id text not null, organization_id uuid not null references organizations(id), district text not null, bairro text not null default '',
  started_at timestamptz, suspended boolean not null default false, responsible text not null default '', validated_at timestamptz, validated_by text not null default '',
  deleted boolean not null default false, updated_at timestamptz not null default now(), primary key (organization_id, id)
);
create table territorial_tasks (
  id text not null, organization_id uuid not null references organizations(id), territory_id text not null, title text not null,
  kind text not null check (kind in ('tarefa','pendencia')), critical boolean not null default false, done boolean not null default false, done_at timestamptz, due date,
  deleted boolean not null default false, updated_at timestamptz not null default now(), primary key (organization_id, id)
);
create table territory_surveys (
  id text not null, organization_id uuid not null references organizations(id), name text not null, district text not null default '', bairro text not null default '',
  survey text not null default 'Por levantar' check (survey in ('Por levantar','Em curso','Levantada')),
  deleted boolean not null default false, updated_at timestamptz not null default now(), primary key (organization_id, id)
);
create table territorial_criteria (
  id text not null, organization_id uuid not null references organizations(id), min_companies integer not null, visited_pct integer not null, streets_pct integer not null, verified_pct integer not null,
  deleted boolean not null default false, updated_at timestamptz not null default now(), primary key (organization_id, id)
);
create table custom_neighborhoods (
  id text not null, organization_id uuid not null references organizations(id), district text not null, name text not null,
  deleted boolean not null default false, updated_at timestamptz not null default now(), primary key (organization_id, id)
);
create table territorial_marks (
  id text not null, organization_id uuid not null references organizations(id), name text not null, lat double precision not null, lng double precision not null, radius integer not null check (radius > 0), note text not null default '',
  deleted boolean not null default false, updated_at timestamptz not null default now(), primary key (organization_id, id)
);
-- Fotografia periódica do progresso, para relatórios no servidor.
create table territorial_progress (id bigint generated always as identity primary key, organization_id uuid not null references organizations(id), territory_id text not null, status text not null check (status in ('NOT_STARTED','IN_PROGRESS','COMPLETED','PENDING')), progress integer not null check (progress between 0 and 100), recorded_on date not null default current_date);
create table attachments (id uuid primary key default gen_random_uuid(), organization_id uuid not null references organizations(id), business_id text not null references businesses(id) on delete cascade, path text not null, authorized boolean not null default false, created_at timestamptz not null default now(), created_by uuid default auth.uid());
create table activity_logs (id bigint generated always as identity primary key, organization_id uuid not null, user_id uuid, table_name text not null, record_id text not null, action text not null, data jsonb, at timestamptz not null default now());

create index on businesses (organization_id, updated_at);
create index on businesses (district, bairro);
create index on businesses using gist (location);
create index on districts using gist (geom);
create index on neighborhoods using gist (geom);
create index on streets using gist (geom);
create index on business_visits (business_id);
create index on business_visits (organization_id, date);
create index on sales_opportunities (business_id);
create index on prospecting_costs (organization_id, date);
create index on activity_logs (organization_id, at);

insert into districts (code,name) values
('KPF','KaMpfumu'),('NLH','Nlhamankulu'),('KMX','KaMaxakeni'),('KMV','KaMavota'),('KMB','KaMubukwana'),('KTB','KaTembe'),('KNY','KaNyaka');
insert into neighborhoods (district_code,name,code) values
('KPF','Alto Maé A','KPF-01'),
('KPF','Alto Maé B','KPF-02'),
('KPF','Central A','KPF-03'),
('KPF','Central B','KPF-04'),
('KPF','Central C','KPF-05'),
('KPF','Coop','KPF-06'),
('KPF','Malhangalene A','KPF-07'),
('KPF','Malhangalene B','KPF-08'),
('KPF','Polana Cimento A','KPF-09'),
('KPF','Polana Cimento B','KPF-10'),
('KPF','Sommerschield','KPF-11'),
('NLH','Aeroporto A','NLH-01'),
('NLH','Aeroporto B','NLH-02'),
('NLH','Chamanculo A','NLH-03'),
('NLH','Chamanculo B','NLH-04'),
('NLH','Chamanculo C','NLH-05'),
('NLH','Chamanculo D','NLH-06'),
('NLH','Malanga','NLH-07'),
('NLH','Minkadjuine','NLH-08'),
('NLH','Munhuana','NLH-09'),
('NLH','Unidade 7','NLH-10'),
('NLH','Xipamanine','NLH-11'),
('KMX','Mafalala','KMX-01'),
('KMX','Maxaquene A','KMX-02'),
('KMX','Maxaquene B','KMX-03'),
('KMX','Maxaquene C','KMX-04'),
('KMX','Maxaquene D','KMX-05'),
('KMX','Polana Caniço A','KMX-06'),
('KMX','Polana Caniço B','KMX-07'),
('KMX','Urbanização','KMX-08'),
('KMV','3 de Fevereiro','KMV-01'),
('KMV','Albazine','KMV-02'),
('KMV','Costa do Sol','KMV-03'),
('KMV','F.P.L.M.','KMV-04'),
('KMV','Ferroviário','KMV-05'),
('KMV','Hulene A','KMV-06'),
('KMV','Hulene B','KMV-07'),
('KMV','Laulane','KMV-08'),
('KMV','Mahotas','KMV-09'),
('KMV','Mavalane A','KMV-10'),
('KMV','Mavalane B','KMV-11'),
('KMB','25 de Junho A','KMB-01'),
('KMB','25 de Junho B','KMB-02'),
('KMB','Bagamoyo','KMB-03'),
('KMB','George Dimitrov','KMB-04'),
('KMB','Inhagóia A','KMB-05'),
('KMB','Inhagóia B','KMB-06'),
('KMB','Jardim','KMB-07'),
('KMB','Luis Cabral','KMB-08'),
('KMB','Magoanine A','KMB-09'),
('KMB','Magoanine B','KMB-10'),
('KMB','Magoanine C','KMB-11'),
('KMB','Malhazine','KMB-12'),
('KMB','Nsalene','KMB-13'),
('KMB','Zimpeto','KMB-14'),
('KTB','Inguide','KTB-01'),
('KTB','Incassane','KTB-02'),
('KTB','Guachene','KTB-03'),
('KTB','Chali','KTB-04'),
('KTB','Chamissava','KTB-05'),
('KNY','Ribzwene','KNY-01'),
('KNY','Inguane','KNY-02'),
('KNY','Nhanquene','KNY-03');
