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

| Cores do território (leitura dos pixels do mapa): azul ao seleccionar, cor anterior restaurada, amarelo ao iniciar, vermelho com pendência crítica, verde só após validação, persistência (polígonos de teste) | Passou nos 3 ecrãs |
| Importação CSV | Passou |


## 31-12-2026
| Teste | Resultado |
|---|---|
| Unidade (Vitest): catálogo, estados, polígonos, duplicados, CSV, conversões, fusão da sincronização (14 testes) | Passou |
| SQL: os anteriores e a integridade entre organizações (migration 003) | Passou |
| E2E Chromium, 3 ecrãs | Passou |
| `sync()` contra um Supabase real, e o ecrã de conflitos | **Não testado** |

O fluxo cobre: leitura de dados antigos, importação de limites, atribuição automática de bairro, registo, visita, oportunidade, conversão, bloqueio de duplicado, custo, pesquisa, ruas, arquivo, persistência e exportação.

## 31-12-2026 (tarde)
- `npm run build`: passou. `npm test`: 21 testes unitários e testes SQL (migrations 001–004 em PGlite local) passaram.
- `tests/e2e.py` (Chromium): android, iphone-tamanho e desktop passaram.
- Não testado: Safari/iPhone real, MozGIS/OSM reais, Supabase real, GPS real, activação visual das novas camadas do mapa, reagendamento de visitas no navegador (coberto por teste unitário).

## 31-12-2026 (noite)
- build, 25 testes unitários, testes SQL (001–005) e e2e Chromium (android, iphone-tamanho, desktop) passaram.
