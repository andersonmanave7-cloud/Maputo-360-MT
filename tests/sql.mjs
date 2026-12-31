// Executa as migrations num PostgreSQL+PostGIS local (PGlite) e testa RLS. Não toca em nenhum projecto real.
import { PGlite } from '@electric-sql/pglite';
import { postgis } from '@electric-sql/pglite-postgis';
import { readFileSync } from 'node:fs';
import assert from 'node:assert';

const db = new PGlite({ extensions: { postgis } });
await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true),'')::uuid $$;
grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;`);
for (const f of ['001_schema.sql', '002_security.sql', '003_integridade.sql', '004_crm_pipeline_tarefas.sql', '005_inteligencia.sql']) await db.exec(readFileSync(new URL('../supabase/migrations/' + f, import.meta.url), 'utf8'));
const ok = m => console.log('ok -', m);
ok('migrations aplicadas');

const [a, v, b] = ['1', '2', '3'].map(n => `00000000-0000-0000-0000-00000000000${n}`);
const [o1, o2] = ['a', 'b'].map(n => `${n.repeat(8)}-0000-0000-0000-000000000000`);
await db.exec(`insert into auth.users values ('${a}'),('${v}'),('${b}'); insert into organizations(id,name) values ('${o1}','MULT TRADE'),('${o2}','Outra');
insert into profiles(id,organization_id,role) values ('${a}','${o1}','field'),('${v}','${o1}','viewer'),('${b}','${o2}','admin');`);
assert.equal((await db.query('select count(*)::int n from districts')).rows[0].n, 7);
assert.equal((await db.query('select count(*)::int n from neighborhoods')).rows[0].n, 63);
ok('7 distritos e 63 bairros');

const as = async uid => { await db.exec(`reset role; select set_config('test.uid','${uid}',false); set role authenticated`); };
const insert = org => db.query(`insert into businesses(id,organization_id,name,lat,lng,updated_at) values ('t'||random(),$1,'Teste',-25.96,32.58,'2026-01-02') returning id, st_x(location) x`, [org]);
await as(a); const r = await insert(o1); assert.equal(r.rows[0].x, 32.58); ok('operador de campo grava; ponto PostGIS gerado');
await assert.rejects(insert(o2)); ok('não grava noutra organização');
await db.query(`update businesses set name='Antigo', updated_at='2026-01-01'`);
assert.equal((await db.query('select name from businesses')).rows[0].name, 'Teste'); ok('alteração mais antiga é ignorada');
await as(v); assert.equal((await db.query('select * from businesses')).rows.length, 1); await assert.rejects(insert(o1)); ok('leitor lê mas não grava');
await as(b); assert.equal((await db.query('select * from businesses')).rows.length, 0); ok('outra organização não vê nada');
await as(a); assert.equal((await db.query('delete from businesses returning id')).rows.length, 0); ok('operador não apaga');
assert.equal((await db.query('select * from activity_logs')).rows.length, 0); await assert.rejects(db.query(`insert into activity_logs(organization_id,table_name,record_id,action) values ('${o1}','x','1','y')`)); ok('auditoria não é legível nem editável pelo operador');
await db.exec('reset role'); assert.ok((await db.query('select * from activity_logs')).rows.length >= 1); ok('operações ficam registadas');
await db.exec('set role anon'); await assert.rejects(db.query('select * from businesses')); ok('anónimo sem acesso');
await as(a);
const op = v => db.query(`insert into territorial_operations(id,organization_id,district,started_at,validated_at) values ('d:KPF',$1,'KaMpfumu',now(),${v}) on conflict (organization_id,id) do update set validated_at=excluded.validated_at, updated_at=now()`, [o1]);
await op('null'); await assert.rejects(op('now()')); ok('operador inicia expansão mas não valida');
await db.exec('reset role'); await db.exec(`update profiles set role='director' where id='${a}'`); await as(a); await op('now()'); ok('director valida');
await as(b); assert.equal((await db.query('select * from territorial_operations')).rows.length, 0); ok('estados territoriais isolados por organização');
// Os campos enviados pela sincronização têm de existir como colunas.
await db.exec('reset role');
const types = readFileSync(new URL('../src/types.ts', import.meta.url), 'utf8').replace(/\{ at: string; text: string \}\[\]/g, 'x');
const fields = name => [...types.match(new RegExp(`interface ${name} extends Base \\{([\\s\\S]*?)\\n?\\}`))[1].replace(/\{[^}]*\}\[\]/g, 'x').matchAll(/(\w+)\s*:/g)].map(m => m[1]);
for (const [type, table] of [['Business', 'businesses'], ['Visit', 'business_visits'], ['Opportunity', 'sales_opportunities'], ['Expense', 'prospecting_costs'], ['Territory', 'territorial_operations'], ['Task', 'territorial_tasks'], ['Survey', 'territory_surveys'], ['Criteria', 'territorial_criteria'], ['ExtraBairro', 'custom_neighborhoods'], ['Mark', 'territorial_marks'], ['Decision', 'intelligence_decisions'], ['Relation', 'business_relations']]) {
  const cols = new Set((await db.query('select column_name c from information_schema.columns where table_name=$1', [table])).rows.map(x => x.c));
  const missing = ['id', 'updatedAt', 'deleted', ...fields(type)].map(f => f.replace(/[A-Z]/g, c => '_' + c.toLowerCase())).filter(c => !cols.has(c));
  assert.deepEqual(missing, [], table);
}
ok('campos da aplicação correspondem às colunas');

// Integridade entre organizações: não se pode ligar uma visita à empresa de outra organização.
await db.exec('reset role'); await db.exec(`insert into businesses(id,organization_id,name) values ('org1-empresa','${o1}','X')`); await as(b);
await assert.rejects(db.query(`insert into business_visits(id,organization_id,business_id,date) values ('x','${o2}','org1-empresa','2026-12-01')`)); ok('visita não aponta para empresa de outra organização');

await as(a);
const decide = status => db.query(`insert into intelligence_decisions(id,organization_id,rec_id,title,status) values ('d1',$1,'r','t',$2) on conflict (organization_id,id) do update set status=excluded.status, updated_at=now()`, [o1, status]);
await db.exec('reset role'); await db.exec(`update profiles set role='field' where id='${a}'`); await as(a);
await assert.rejects(decide('aprovada')); ok('operador de campo não aprova recomendações');
await db.exec('reset role'); await db.exec(`update profiles set role='director' where id='${a}'`); await as(a); await decide('aprovada'); ok('director aprova');
await as(b); assert.equal((await db.query('select * from intelligence_decisions')).rows.length, 0); ok('decisões isoladas por organização');
