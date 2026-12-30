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

O fluxo cobre: leitura de dados antigos, importação de limites, atribuição automática de bairro, registo, visita, oportunidade, conversão, bloqueio de duplicado, custo, pesquisa, ruas, arquivo, persistência e exportação.
