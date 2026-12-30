# Relatório de testes — 30-12-2026
| Teste | Resultado |
|---|---|
| Compilação TypeScript e build | Passou |
| Migrations em PostgreSQL+PostGIS local | Passou |
| Permissões (RLS), auditoria, anónimo, organizações separadas | Passou |
| Fluxo completo em Chromium: Pixel 7 (Android), ecrã de iPhone 13, desktop | Passou |
| Safari (iPhone e desktop) | **Não testado** (motor WebKit indisponível) |
| Mapa base, Overpass e MozGIS reais | **Não testado** (acesso bloqueado; usadas respostas de teste) |
| Supabase real: login e sincronização | **Não testado** (sem projecto ligado) |
| GPS num telemóvel físico | **Não testado** |

O fluxo cobre: leitura de dados antigos, importação de limites, atribuição automática de bairro, registo, visita, oportunidade, conversão, bloqueio de duplicado, custo, pesquisa, ruas, arquivo, persistência e exportação.
