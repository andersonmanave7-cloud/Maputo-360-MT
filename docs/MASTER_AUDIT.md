# Auditoria (Fase Zero) — 31-12-2026
Ramo `plataforma-360`, commit analisado `3a6d363`. `main` não foi alterado.

## Problemas reproduzidos e corrigidos
| Problema | Efeito | Correcção |
|---|---|---|
| Validação antiga voltava a valer | Depois de resolver uma pendência, o território ficava verde sem nova validação | `reconcile` anula a validação quando os critérios falham |
| Visita ou oportunidade podia apontar para empresa de outra organização | A chave estrangeira não respeita RLS | Migration `003_integridade.sql` |
| Sincronização podia apagar edições feitas enquanto decorria | Perda de dados | `absorb` junta os dois |
| Polígono com dois nomes era atribuído ao primeiro | Bairro errado no mapa | Rejeitado como ambíguo |
| Geometria aberta ou fora de Maputo era aceite | Mapa errado | Rejeitada na importação |
| Conflitos resolvidos em silêncio pela data | Alteração perdida sem aviso | Versão preterida guardada para revisão |

## Matriz
| Área | Estado |
|---|---|
| Empresas, visitas, oportunidades, custos, expansão, CSV, cópias, comandos, medição | Existente e testada (dados de teste) |
| Safari, GPS real, edifícios 3D | Existente, não testada |
| Login e sincronização Supabase, limites MozGIS/OSM, ruas Overpass | Parcial: código sem prova contra o serviço real |
| Vários contactos, anexos, utilizadores, painéis múltiplos, comparação, alertas, grafo, IA, automações | Ausente |
| Satélite; IA | Bloqueada por fornecedor |

## Versão antiga (`legado/`)
Mantém-se a chave `m360.db.v1`, o rascunho, a exportação, o pipeline, a receita contratada e recebida e o valor esperado. A comparação foi feita por pesquisa no bundle compilado, não ecrã a ecrã.

## Riscos
- Os conflitos dependem do relógio de cada aparelho.
- Os dados locais não têm cópia automática.
- `npm audit`: 0 vulnerabilidades.

## Reverter
`git revert` do commit. A migration 003 nunca foi aplicada a um projecto real; se for, remove-se com `alter table ... drop constraint` das três restrições.

## Relação com `FASE_ZERO_AUDITORIA.md`
Essa auditoria estática (commit `3a69788`) foi confirmada: build, unidade, SQL e E2E foram depois executados. Ficam por fazer a fila de operações, resolução por campo, pré-visualização e rollback de camadas, e testes contra um Supabase real. A sincronização continua inactiva enquanto não houver variáveis de ambiente.
