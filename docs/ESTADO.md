# Estado
## Concluído
Mapa com zoom, rotação, inclinação, escala, camadas, legenda, agrupamento, mapa de calor, pesquisa e geolocalização; distritos, bairros e ruas; ficha de empresa completa com filtros, edição, arquivo, histórico e anti-duplicados; agenda, visitas e pipeline; oportunidades; custos; painéis e relatórios (CSV e impressão); cópia de segurança; SQL com RLS e auditoria.
Mapa: posição em tempo real ("Seguir-me", não é gravada) e zonas marcadas, separadas da expansão. GPS testado só com posição simulada.
Versão 2.0: estados territoriais com preenchimento do polígono, expansão por distrito e bairro (tarefas, pendências, critérios, validação), camadas por estado, importação CSV, indicadores por período e sector.
Fase 1 do documento "Interaction & Intelligence": central de comandos (Ctrl/Cmd+K), atalhos, caminho de navegação e voltar, painel do território com separadores, painel redimensionável no computador, vistas guardadas, filtros preservados, medir, 3D (edifícios só quando o mapa base os fornece, por verificar) e ecrã completo.

Ainda não feito: separadores de trabalho, vários painéis e arrastar, atalhos configuráveis, filtros da lista reflectidos no mapa, satélite/terreno/híbrido (falta fornecedor), comparação, centro de alertas, assistente de IA (precisa de servidor e chave paga), automações e grafo de relações.
Fase Zero do Master Prompt: ver `MASTER_AUDIT.md`. Da Fase 1 (dados e sincronização) estão feitos: contagem do que falta enviar, repetição em falhas de rede, registo de conflitos com escolha da versão, e edições preservadas durante a sincronização. Faltam: sincronização automática, paginação incremental, hora do servidor, gestão de utilizadores.
## Pronto mas por ligar ou validar
- Login e sincronização Supabase (código escrito, nunca ligado a um projecto real).
- Limites e ruas: é preciso importá-los.
- Satélite: falta fornecedor.
## Pendente
- Sincronizar limites geográficos; tabelas `business_contacts`, `attachments` e `territorial_progress` existem no SQL mas a aplicação ainda não as usa.
- Fotografias guardadas dentro do registo (falta Supabase Storage); muitas fotos enchem o armazenamento do navegador.
- Vários contactos por empresa; gestão de utilizadores na aplicação.
- Funcionamento sem internet do mapa base.
- Províncias: o modelo é municipal; falta a tabela de municípios antes de Matola, Beira e Nampula.

## Ronda de 31-12-2026 (Master Prompt, sem GitHub nem contas externas)
### Concluído
- Centro de comando: indicadores por período e território (cada um abre os registos), alertas, actividade, estado da sincronização.
- Oportunidades: 8 fases, necessidade, responsável, próximo passo, prazo, motivo de perda, histórico, conversão em cliente.
- Visitas: 6 estados, tipo, objectivo, fotografia, reagendar, converter em oportunidade.
- Tarefas: prioridade, responsável, estado, comentários, histórico, ligação a empresa/território.
- CRM: novos estados comerciais, sector Agricultura, filtros por dimensão e responsável.
- Camadas: clientes, por contactar, empresas com tarefas abertas.
- Pesquisa: contactos, visitas, oportunidades, tarefas, responsáveis.
- Relatórios: 13 tipos com período e território; CSV, Excel (.xlsx) e impressão/PDF.
### Não concluído
- Notificações fora da aplicação (push, email) e automações: exigem servidor.
- Equipa com contas e atribuições: os responsáveis são texto livre.
- Assistente de IA: exige servidor e chave paga.
- Camada de infraestruturas e satélite: sem fonte de dados.
### Dependências externas e limitações cartográficas
- Limites e ruas: MozGIS/OpenStreetMap no navegador do utilizador, ou GeoJSON importado. Não há polígonos incluídos nem inventados.
- Sincronização: exige um projecto Supabase e as migrations 001 a 004 (nenhuma executada em produção).
