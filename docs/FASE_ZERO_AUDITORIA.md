# Fase Zero — Auditoria técnica inicial

Data: 31 de Dezembro de 2026  
Repositório: `andersonmanave7-cloud/Maputo-360-MT`  
Branch auditada: `plataforma-360`  
Base original: `main` (não alterada)

## Resultado executivo

A branch `plataforma-360` já contém uma aplicação React/TypeScript com MapLibre, módulos de território, empresas, prospecção, visitas, oportunidades, custos e relatórios. A implementação deve continuar nesta branch. A auditoria de código confirma que a plataforma ainda não está pronta para produção multiutilizador: a sincronização é uma primeira versão, não existe configuração Supabase real confirmada e a cartografia depende da importação/consulta de fontes externas.

Esta auditoria é estática. Não declara build, testes E2E, SQL ou serviços externos como executados nesta sessão.

## Inventário confirmado

- React 19, TypeScript e Vite.
- MapLibre GL JS com estilo vector dark OpenFreeMap.
- Catálogo local com 7 distritos e 63 bairros.
- Estados territoriais: cinzento (não iniciado), amarelo (em expansão), verde (concluído e validado) e vermelho (pendência crítica).
- Azul é uma sobreposição temporária de selecção; não altera o estado operacional.
- Armazenamento de dados operacionais em localStorage e camadas geográficas em IndexedDB.
- Supabase JS e migrations PostgreSQL/PostGIS presentes.
- Testes existentes: SQL/PGlite e E2E/Playwright.

## Achados prioritários

### P0 — Sincronização não deve ser activada em produção

Ficheiro: `src/lib/sync.ts`

1. A sincronização usa uma política simplificada de “última alteração vence”. Não há resolução de conflitos por campo nem fila persistente de operações pendentes.
2. O ciclo de sincronização lê colecções remotas e faz upsert das alterações locais. Uma falha a meio pode deixar colecções em estados diferentes.
3. O código depende de RLS para isolamento da organização. As consultas remotas não incluem explicitamente `organization_id`; a segurança efectiva depende integralmente das políticas da base de dados.
4. As colecções sincronizadas não incluem contactos múltiplos, anexos nem progresso territorial.
5. Não foi confirmada uma instância Supabase real ligada ao projecto.

**Acção:** manter sincronização desactivada até testes com duas organizações e múltiplos utilizadores, fila offline, idempotência, conflitos, tombstones e read-back.

### P0 — Segurança e RLS precisam de testes de integração

Ficheiro: `supabase/migrations/002_security.sql`

As políticas usam funções auxiliares `my_org()` e `my_role()` e protegem as tabelas operacionais por organização. Isso é uma base, mas não substitui testes negativos. É necessário verificar isolamento entre organizações, permissões por role, triggers de auditoria, validação territorial e comportamento das funções `SECURITY DEFINER` numa base real de teste.

**Acção:** não aplicar migrations num projecto Supabase real sem autorização e sem revisão/testes SQL.

### P1 — Cartografia não é garantida na primeira abertura

Ficheiros: `src/App.tsx`, `src/lib/geo.ts`, `src/components/MapView.tsx`

1. O mapa base vectorial depende de acesso à internet.
2. Os limites de distritos e bairros não estão incorporados como geometrias oficiais no repositório; são obtidos de serviços externos ou importados.
3. O fluxo de correspondência de polígonos reconhece nomes a partir de propriedades textuais. Deve ser reforçado para detectar ambiguidades, duplicados, geometria inválida, CRS e proveniência.
4. O mapa satélite só aparece quando `VITE_SATELLITE_TILES` está configurado. Não existe fornecedor configurado por defeito.
5. A ausência de polígonos não deve ser confundida com território sem cobertura operacional.

**Acção:** implementar validação de GeoJSON e um fluxo de importação com pré-visualização, relatório de correspondência e rollback antes de declarar cobertura cartográfica completa.

### P1 — Critérios de expansão exigem validação funcional

Ficheiro: `src/lib/expansion.ts`

O motor distingue estado operacional de selecção visual e exige critérios e validação para o estado concluído. A pendência crítica tem precedência. Devem ser cobertos por testes todos os limites dos critérios, bairro sem dados, distrito sem bairros, nova pendência após validação e remoção de validação quando os critérios deixam de estar satisfeitos.

### P1 — Cobertura de dados incompleta

Ficheiros: `src/lib/sync.ts`, `src/types.ts`, migrations.

As tabelas `business_contacts`, `attachments` e `territorial_progress` ainda não estão integradas no ciclo completo do frontend/sync. Fotografias no armazenamento local também não equivalem a armazenamento de objectos com políticas e URLs assinados.

### P2 — Qualidade e experiência

- A pesquisa e filtros precisam de ser verificados quanto à sincronização entre mapa, lista, indicadores e exportação.
- A experiência multi-view, centro de alertas, comparação, grafo de relações, automações e assistente IA continuam fora do âmbito concluído.
- O modo offline cobre dados locais, não garante tiles offline nem sincronização resiliente.

## Plano de execução seguro

1. Criar testes de regressão para o motor de expansão e os estados do mapa.
2. Reforçar validação/importação de geometrias e metadados de proveniência.
3. Corrigir e testar sincronização antes de ligar qualquer projecto Supabase.
4. Completar contactos, anexos e progresso territorial.
5. Só depois avançar para workspace multi-view, alertas, analytics comparativo e inteligência assistida.

## Critérios de saída da Fase Zero

- Build TypeScript/Vite executado e aprovado.
- Testes SQL/PGlite executados e aprovados.
- Testes E2E executados e aprovados nos fluxos principais.
- Relatório de limitações externas actualizado.
- Nenhuma migration aplicada a produção.
- Nenhuma alteração à branch `main`.

## Limitação desta entrega

Este commit regista os achados confirmados por leitura do código. Não altera dados de utilizadores, não liga serviços externos, não publica a aplicação e não afirma que testes foram executados. As próximas alterações funcionais devem ser feitas em commits separados, cada uma com testes e evidência de validação.
