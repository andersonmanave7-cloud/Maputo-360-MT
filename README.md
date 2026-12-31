# MULT TRADE · Maputo 360°
Inteligência territorial e prospecção comercial. React + TypeScript + Vite + MapLibre; Supabase/PostGIS opcional.

## Instalar
    npm install
    npm run dev       # http://localhost:5173
    npm run build     # gera dist/
    npm test          # testes de unidade (Vitest) e SQL
    npm run test:sql  # migrations + permissões, numa base local
    npm run build && npm run test:e2e   # requer Python com Playwright

## Estados territoriais
Azul: seleccionado (só visual). Cinzento: não iniciado. Amarelo: em expansão. Verde: critérios cumpridos **e** validação. Vermelho: pendência crítica aberta.
Um bairro conclui com empresas registadas, ruas levantadas, visitas, verificações e sem tarefas abertas (limites configuráveis em Expansão). Um distrito conclui quando todos os seus bairros estão validados. Regras em `src/lib/expansion.ts`.

## Publicar na Vercel
O projecto `maputo-360-mt` já está ligado a este repositório; `vercel.json` define o build. Um push num ramo cria uma pré-visualização; juntar ao `main` publica.

## Ligar o Supabase (ainda não ligado)
1. Criar um projecto (o plano gratuito limita os projectos activos).
2. SQL Editor: executar por ordem `001_schema.sql`, `002_security.sql`, `003_integridade.sql` e `004_crm_pipeline_tarefas.sql`, `005_inteligencia.sql` de `supabase/migrations/` (ou `supabase db push`).
3. Authentication: criar o utilizador e **desactivar o registo público**.
4. Criar a organização e o perfil (substitua o email):

       with o as (insert into organizations(name) values ('MULT TRADE') returning id)
       insert into profiles(id, organization_id, full_name, role)
       select u.id, o.id, 'Director', 'admin' from auth.users u, o where u.email = 'SEU_EMAIL';

5. Na Vercel, definir `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (ver `.env.example`) e voltar a publicar. Nunca usar a `service_role`.
6. Na aplicação: Configurações → entrar → Sincronizar agora.

Funções: `admin` (tudo), `director` e `field` (ler e gravar), `viewer` (só ler).
