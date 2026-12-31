# Modelo de dados
Tipos em `src/types.ts`; tabelas em `supabase/migrations/`. A correspondência colecção → tabela está em `TABLES` (`src/lib/sync.ts`), com camelCase ↔ snake_case.
Cada registo tem `id`, `updatedAt` e `deleted` (eliminação lógica).
Sem uso pela aplicação: `business_contacts`, `attachments`, `territorial_progress`.
