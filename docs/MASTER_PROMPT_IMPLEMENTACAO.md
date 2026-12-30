# MASTER PROMPT — MAPUTO 360
## Programa de evolução para uma plataforma de inteligência territorial e económica

**Repositório:** `andersonmanave7-cloud/Maputo-360-MT`  
**Branch de trabalho:** `plataforma-360`  
**Branch de referência original:** `main`  
**Produto:** MULT TRADE · MAPUTO 360  
**Direcção visual:** COMMAND CENTER · dark enterprise · elevada densidade de informação  
**Experiência cartográfica:** vector + satélite (satélite condicionado a fornecedor e credenciais autorizados)

---

# 0. MISSÃO

Actua como uma equipa sénior multidisciplinar composta por:
- arquitecto de software;
- engenheiro React/TypeScript;
- especialista GIS/PostGIS/MapLibre;
- engenheiro de dados;
- especialista Supabase/PostgreSQL/RLS;
- designer de produto enterprise;
- engenheiro de qualidade e segurança.

A missão é evoluir o MAPUTO 360 existente para uma plataforma profissional de inteligência territorial, prospecção empresarial e comando operacional, com qualidade de interacção comparável às melhores plataformas enterprise de geospatial intelligence.

Não construas uma demonstração, mockup ou conjunto de ecrãs sem ligação. Constrói um produto funcional, coerente, auditável, seguro e testável.

O utilizador deve conseguir explorar Maputo, seleccionar territórios, descobrir e gerir empresas, planear visitas, acompanhar oportunidades, medir cobertura, compreender relações, comparar áreas e executar operações a partir de um único ambiente de trabalho.

**Princípio central:** não reconstruir cegamente; auditar, preservar, corrigir e evoluir.

# 1. CONTEXTO REAL DO REPOSITÓRIO — LER ANTES DE CODIFICAR

O repositório contém duas linhas distintas:

## 1.1 `main` — versão original
- A aplicação antiga está concentrada num HTML compilado de aproximadamente 1,8 MB.
- O ficheiro original tem nome Unicode `Índex.html`, e existe uma cópia de compatibilidade com o mesmo conteúdo.
- A aplicação antiga contém lógica de prospecção e dados locais.
- Não substituir nem apagar esta referência durante o desenvolvimento.

## 1.2 `plataforma-360` — linha modular de evolução
Esta é a branch de trabalho. Já contém:
- React 19 + TypeScript + Vite;
- MapLibre GL JS;
- Supabase JS;
- PostGIS nas migrations;
- código modular em `src/`;
- migrations SQL em `supabase/migrations/`;
- testes SQL com PGlite/PostGIS;
- testes end-to-end com Playwright;
- documentação em `docs/`;
- legado preservado em `legado/`;
- `index.html` válido na raiz para o Vite/Vercel.

Não regredir para o HTML monolítico. Não copiar o bundle antigo para a raiz.

## 1.3 Estrutura modular já existente
Antes de alterar, inspecciona os ficheiros reais e confirma o estado actual:
- `src/App.tsx`
- `src/main.tsx`
- `src/types.ts`
- `src/data/territory.ts`
- `src/components/Command.tsx`
- `src/components/MapView.tsx`
- `src/components/ui.tsx`
- `src/lib/store.ts`
- `src/lib/sync.ts`
- `src/lib/geo.ts`
- `src/lib/expansion.ts`
- `src/lib/metrics.ts`
- `src/lib/measure.ts`
- `src/lib/csv.ts`
- `src/lib/ui.ts`
- `src/screens/Admin.tsx`
- `src/screens/Companies.tsx`
- `src/screens/Context.tsx`
- `src/screens/Expansion.tsx`
- `src/screens/Operations.tsx`
- `src/screens/Territory.tsx`
- `supabase/migrations/001_schema.sql`
- `supabase/migrations/002_security.sql`
- `tests/sql.mjs`
- `tests/e2e.py`
- `docs/AUDITORIA.md`
- `docs/ESTADO.md`
- `docs/FONTES.md`
- `docs/TESTES.md`

Não assumas que esta lista continua exacta: confirma a árvore da branch antes de começar.

# 2. FACTOS E LIMITAÇÕES JÁ IDENTIFICADOS

Usa estes factos como ponto de partida e volta a verificá-los no código:

1. O catálogo actual tem **7 distritos e 63 bairros**, não 64. O total por distrito deve ser calculado a partir de `src/data/territory.ts` e reconciliado com a migration. Não inventar o 64.º bairro.
2. Os distritos são KaMpfumu, Nlhamankulu, KaMaxakeni, KaMavota, KaMubukwana, KaTembe e KaNyaka.
3. O mapa-base actual utiliza OpenFreeMap com dados OpenStreetMap.
4. Os limites e as ruas não vêm pré-carregados como cartografia validada. A aplicação permite importação/consulta de fontes externas e guarda camadas geográficas em IndexedDB.
5. MozGIS/INE Censo 2017 e OpenStreetMap/Overpass são fontes candidatas. A própria documentação assinala que a disponibilidade, os nomes das camadas, a cobertura e as condições de uso ainda precisam de validação real.
6. Não existe fornecedor de mosaicos de satélite configurado. A variável `VITE_SATELLITE_TILES` é opcional. Nunca mostrar uma camada de satélite falsa nem fingir que está activa.
7. O estado territorial é calculado:
   - azul: selecção visual temporária;
   - cinzento: não iniciado;
   - amarelo: em expansão;
   - verde: critérios satisfeitos e conclusão validada;
   - vermelho: pendência crítica aberta.
   A selecção azul não pode alterar nem persistir o estado operacional.
8. Os critérios de conclusão actuais incluem mínimo de empresas, percentagem de visitas, ruas levantadas, empresas verificadas e ausência de tarefas/pendências abertas. Preservar a lógica e permitir configuração controlada.
9. Existem módulos de empresas, prospecção, visitas, oportunidades, custos, territórios, tarefas, levantamentos de ruas, indicadores, relatórios, cópias de segurança e configurações.
10. A versão modular tem armazenamento local para dados de negócio e IndexedDB para camadas geográficas. A sincronização Supabase está escrita, mas a documentação indica que ainda não foi ligada a um projecto real.
11. O ficheiro `.env.example` contém apenas nomes de variáveis vazias. Não há credenciais reais no repositório.
12. As migrations definem organizações, perfis, distritos, bairros, ruas, empresas, contactos, visitas, oportunidades, custos, operações territoriais, tarefas, levantamentos, critérios, bairros personalizados, zonas marcadas, progresso territorial, anexos e logs de actividade.
13. A aplicação ainda não usa integralmente as tabelas `business_contacts`, `attachments` e `territorial_progress`.
14. O estado documentado da Fase 1 inclui Command Palette, atalhos base, breadcrumbs/contexto, painel territorial, redimensionamento do painel, vistas guardadas, filtros preservados, medição, 3D quando a fonte o suporta e ecrã completo.
15. A documentação identifica como pendentes: separadores de trabalho, múltiplos painéis, drag-and-drop, atalhos configuráveis, sincronização dos filtros da lista com o mapa, comparação, centro de alertas, assistente IA, automações, grafo de relações, gestão de utilizadores, múltiplos contactos, Storage para fotografias, modo offline do mapa e expansão para outros municípios.
16. O relatório de testes documenta build, testes SQL/RLS e testes Chromium como aprovados, mas declara explicitamente que Safari/WebKit, serviços geográficos reais, Supabase real e GPS num dispositivo físico não foram testados. Não transformar testes simulados em prova de funcionamento real.

# 3. REGRAS INEGOCIÁVEIS DE EXECUÇÃO

- Trabalhar exclusivamente na branch `plataforma-360`, salvo autorização explícita para outra.
- Nunca fazer commit directamente em `main`.
- Nunca apagar, sobrescrever ou migrar dados reais sem cópia de segurança e plano de reversão.
- Nunca remover funcionalidades antigas sem substituição testada.
- Nunca inventar empresas, ruas, limites, contactos, estatísticas ou resultados.
- Dados de demonstração devem estar claramente identificados e isolados dos dados reais.
- Nunca expor `service_role`, tokens privados ou credenciais no frontend, Git ou logs.
- Usar apenas `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no cliente.
- Não executar migrations num projecto Supabase de produção sem confirmação explícita do proprietário.
- Não activar registo público por defeito.
- Não adicionar serviços pagos sem documentar custo, licença, limites e necessidade de chave.
- Não declarar uma funcionalidade concluída só porque existe um botão ou componente.
- Não esconder erros de rede ou dados inválidos; apresentar estados claros e opções de recuperação.
- Não usar dados externos sem atribuição e respeito pelas licenças.
- Todas as acções devem funcionar em desktop e mobile, com experiência prioritariamente optimizada para desktop command center.
- Respeitar acessibilidade: foco visível, teclado, labels, contraste, leitores de ecrã e movimento reduzido.
- Não criar uma interface visualmente carregada sem hierarquia. Densidade alta significa informação organizada, não ruído.

# 4. FASE ZERO — AUDITORIA TÉCNICA ANTES DA IMPLEMENTAÇÃO

Executa uma auditoria real da branch actual.

1. Confirma branch, commit HEAD, árvore de ficheiros e estado do Git.
2. Lê `package.json`, `README.md`, documentação, código, migrations e testes.
3. Confirma dependências e versões instaladas.
4. Executa `npm install` apenas se necessário e sem alterar dependências sem motivo.
5. Executa `npm run build`.
6. Executa `npm run test:sql`.
7. Executa `npm run test:e2e` quando o ambiente tiver Python/Playwright e browsers disponíveis.
8. Regista erros, warnings, testes não executáveis e limitações do ambiente.
9. Faz uma matriz de funcionalidades: existente e testada; existente mas não testada; parcial; ausente; bloqueada por fornecedor externo.
10. Compara a versão original em `legado/` com o modelo actual para confirmar que empresas, visitas, oportunidades, despesas, pipeline, rascunhos, exportação e fluxos críticos foram preservados.
11. Identifica divergências entre TypeScript, SQL, RLS, sincronização e testes.
12. Apresenta o plano técnico e começa a implementar sem esperar por aprovação para alterações locais reversíveis. Pede confirmação apenas para operações externas, pagas, destrutivas ou em produção.

Produz/actualiza `docs/MASTER_AUDIT.md` com:
- data e commit analisado;
- inventário;
- matriz de estado;
- riscos;
- problemas reproduzidos;
- testes executados e não executados;
- decisões e plano de reversão.

# 5. ARQUITECTURA DO PRODUTO

Organiza o produto em seis domínios integrados:

## A. Geospatial Intelligence
Mapa, limites, bairros, ruas, pontos, áreas, camadas, cobertura, medições e comparação.

## B. Business Intelligence
Empresas, contactos, sectores, validação, histórico, potencial, pipeline e relações comerciais.

## C. Operational Intelligence
Visitas, tarefas, equipas, responsáveis, prazos, pendências, expansão e execução no terreno.

## D. Data Infrastructure
Supabase, PostgreSQL/PostGIS, sincronização, armazenamento, segurança, auditoria e recuperação.

## E. Intelligence Engine
Pesquisa semântica controlada, analytics, anomalias, recomendações explicáveis e assistente IA.

## F. Command Center
Command Palette, workspace multi-painel, atalhos, vistas, filtros, alertas e contexto persistente.

A informação deve estar interligada. Uma empresa aberta a partir do mapa, pesquisa, relatório ou alerta deve abrir sempre a mesma ficha e preservar o contexto de origem.

# 6. DESIGN SYSTEM — COMMAND CENTER

Implementa um sistema visual consistente e reutilizável.

Paleta base:
- background: `#06090D`
- background secundário: `#0D1218`
- superfície: `#141B23`
- linha/borda: `#25303C`
- texto principal: `#F2F5F8`
- texto secundário: `#93A1B0`
- azul primário: `#1677FF`
- azul secundário: `#4DB2FF`
- amarelo expansão: `#E9A321`
- verde concluído: `#16A36A`
- vermelho pendência: `#DC4242`

Regras:
- Command Center, dark enterprise, alta densidade informativa.
- Tipografia legível, preferencialmente Inter.
- Ícones consistentes (Lucide).
- Bordas subtis, sombras moderadas e animações rápidas.
- Hierarquia clara entre dados primários, contexto, acções e metadados.
- Estados de hover, focus, selected, disabled, loading, empty e error.
- Preferência por painéis contextuais e drawers em vez de navegar para páginas isoladas.
- Não sacrificar legibilidade por estética futurista.
- Respeitar `prefers-reduced-motion`.

# 7. MAPA — MOTOR GEOGRÁFICO

Usar MapLibre GL JS como motor cartográfico principal.

## 7.1 Modos de mapa
- Vector dark como modo de base.
- Satélite como modo alternativo apenas quando `VITE_SATELLITE_TILES` estiver configurado com fornecedor autorizado.
- Híbrido: satélite + labels/limites vectoriais, se o fornecedor permitir.
- Terreno/3D apenas quando a fonte e estilo suportarem.
- Se não houver fornecedor de satélite, desactivar a opção com explicação; não mostrar mapa em branco nem dados falsos.

## 7.2 Cartografia territorial
- Importar/consultar polígonos de distritos e bairros.
- Validar CRS, geometria, nomes, códigos, cobertura espacial, duplicados e geometrias inválidas.
- Normalizar acentos e variantes de nomes sem fazer correspondências ambíguas.
- Não associar um polígono a um bairro apenas porque uma propriedade textual contém um nome semelhante.
- Manter fonte, data, licença, método de importação, versão e estado de validação.
- Mostrar no UI a origem e a confiança da camada.
- Distinguir “sem geometria”, “geometria importada”, “geometria por validar” e “geometria validada”.
- Permitir substituir uma camada com pré-visualização, relatório de diferenças e rollback.

## 7.3 Interacção do mapa
- Selecção de distrito, bairro, rua, empresa e zona.
- Destaque azul temporário para selecção.
- Cores operacionais persistentes calculadas a partir do domínio de expansão.
- Ao seleccionar um distrito, o polígono inteiro fica azul, sem alterar o estado real.
- Ao terminar a selecção, restaurar a cor operacional.
- Zoom para limites reais do polígono, não apenas coordenadas centrais aproximadas.
- Hover, tooltip, click, multi-select opcional e navegação hierárquica.
- Clustering de empresas e pontos.
- Heatmap configurável.
- Filtros do mapa sincronizados com filtros das listas e analytics.
- Medição de distância e área, com unidades e precisão indicadas.
- Geolocalização apenas com consentimento; não gravar localização do utilizador por defeito.
- Ferramentas de marcação de zonas independentes do estado de expansão.
- Persistir câmara, zoom, pitch, bearing, camadas e selecção na vista guardada.

## 7.4 Performance geográfica
- Não enviar milhares de features completas para o React em cada render.
- Actualizar GeoJSONSource com `setData` apenas quando necessário.
- Usar clustering, simplificação geométrica adequada e carregamento por viewport.
- Implementar cancelamento de pedidos antigos, cache, timeout, retry com backoff e tratamento de rate limits.
- Evitar chamadas Overpass excessivas; limitar área e fornecer cache.
- Não bloquear o mapa quando um serviço externo falha.
- Testar com camadas grandes e dispositivos móveis.

# 8. ESTADOS E EXPANSÃO TERRITORIAL

Preservar e fortalecer `src/lib/expansion.ts`.

Estados:
- `NOT_STARTED`: cinzento;
- `IN_PROGRESS`: amarelo;
- `COMPLETED`: verde apenas depois dos critérios e validação autorizada;
- `PENDING`: vermelho quando existir pendência crítica aberta;
- selecção azul: camada visual temporária, não é um estado operacional.

Requisitos:
1. Estado de bairro calculado por critérios verificáveis.
2. Estado de distrito agregado a partir dos bairros e tarefas do distrito.
3. Critérios configuráveis por utilizador autorizado.
4. Exibir percentagem, numerador, denominador e critérios que faltam.
5. Permitir iniciar, suspender, retomar e validar expansão.
6. Validação final apenas por admin/director conforme política.
7. Uma nova pendência crítica deve retirar imediatamente o verde e mostrar vermelho.
8. Resolver pendência não deve apagar histórico.
9. Registar quem iniciou, suspendeu, concluiu e validou.
10. Não assumir que “100%” significa concluído sem validação.
11. Se não houver geometria, o estado continua disponível em listas e painéis, mas não se inventa polígono.
12. Acrescentar testes unitários para todos os limites e combinações dos critérios.

# 9. WORKSPACE E INTERACÇÃO AVANÇADA

Implementar a próxima fase da experiência, sem duplicar a Fase 1 que já existe.

## 9.1 Multi-view workspace
- Separadores de trabalho independentes.
- Dois ou três painéis simultâneos.
- Painéis redimensionáveis e reorganizáveis.
- Drag-and-drop com limites e zonas de encaixe.
- Abrir mapa, empresas, analytics, tarefas e relatórios lado a lado.
- Guardar layouts nomeados por utilizador.
- Restaurar workspace após refresh e login.
- Teclas de navegação entre separadores.
- Layout adaptativo em tablet e mobile.

## 9.2 Command Palette
- Pesquisa por módulo, distrito, bairro, rua, empresa, contacto, tarefa e oportunidade.
- Comandos contextuais.
- Histórico recente.
- Acções rápidas com confirmação quando alteram dados.
- Pesquisa aproximada e tolerante a acentos.
- Não apresentar comandos sem permissão.
- Não executar operações destrutivas sem confirmação explícita.

## 9.3 Contexto persistente
Preservar:
- vista activa;
- separador;
- distrito/bairro/rua/empresa;
- câmara do mapa;
- camadas;
- filtros;
- ordenação;
- período;
- painéis abertos;
- origem de navegação.

A navegação deve ter breadcrumbs, voltar/avançar e deep links quando possível.

## 9.4 Atalhos configuráveis
Manter os atalhos existentes e permitir personalização sem interferir com inputs, selects, textareas ou leitores de ecrã.

## 9.5 Quick actions
Acções contextuais para criar empresa, visita, tarefa, oportunidade, pendência, zona marcada, nota e relatório. Preencher automaticamente o território quando a acção parte de um distrito/bairro.

# 10. PESQUISA, FILTROS E EXPLORAÇÃO

Criar pesquisa global com:
- nome comercial/legal;
- sector/subsector;
- contacto, telefone, WhatsApp e email;
- distrito, bairro e rua;
- estado comercial;
- validação;
- responsável;
- origem;
- data de criação/actualização;
- visita, oportunidade e tarefa relacionadas.

Filtros:
- combináveis;
- guardáveis;
- partilháveis conforme permissões;
- sincronizados entre mapa, lista, indicadores e exportação;
- com contagem de resultados;
- com botão para limpar;
- com chips visíveis dos filtros activos.

Implementar pesquisa server-side quando Supabase estiver ligado, paginação e ordenação estável. Não carregar todos os registos para filtrar no browser em bases grandes.

# 11. INTELIGÊNCIA EMPRESARIAL E RELAÇÕES

Fortalecer a ficha empresarial:
- identidade comercial e legal;
- localização geográfica;
- sector e subsector;
- dimensão;
- contactos múltiplos;
- canais;
- validação e origem;
- responsável;
- histórico;
- visitas;
- oportunidades;
- tarefas;
- anexos/fotografias;
- notas e actividade.

Implementar `business_contacts` no frontend e sincronização.
Implementar anexos com Supabase Storage, políticas privadas e URLs assinados; não guardar imagens grandes em JSON/localStorage.
Implementar anti-duplicação por nome normalizado + bairro, telefone e outros sinais; apresentar candidatos e permitir revisão humana.
Nunca fundir registos automaticamente sem confirmação.

## Relationship Graph
Criar uma visualização exploratória de relações entre:
- empresa;
- contactos;
- território;
- sector;
- visitas;
- oportunidades;
- tarefas;
- documentos/anexos.

Mostrar apenas relações suportadas por dados. Distinguir ligação confirmada, inferida e sugerida. Não inferir propriedade, parentesco ou relações pessoais sem fonte e base legal.

# 12. OPERAÇÕES, VISITAS E OPORTUNIDADES

- Agenda com vistas dia/semana/mês.
- Visitas agendadas, realizadas e canceladas.
- Responsável, canal, hora, duração, resultado, necessidade e próxima acção.
- Alertas de seguimento atrasado.
- Histórico por empresa e por território.
- Pipeline comercial configurável, com etapas e transições válidas.
- Valor, probabilidade, valor esperado, ganho/perda e montante recebido.
- Custos associados a visita, empresa, distrito ou operação.
- Indicadores de custo por visita, empresa, oportunidade e aquisição.
- Exportações CSV/XLSX/PDF com filtros aplicados e moeda MZN.
- Auditoria das alterações e eliminação lógica.

Não misturar estado comercial da empresa com estado territorial do bairro.

# 13. ANALYTICS E COMPARAÇÃO

Criar painéis de:
- cobertura territorial;
- empresas identificadas/verificadas/contactadas;
- visitas planeadas/realizadas;
- oportunidades abertas/ganhas/perdidas;
- valor de pipeline e valor esperado;
- receita recebida;
- custos;
- conversão;
- produtividade por responsável;
- cobertura por distrito/bairro/sector;
- evolução temporal.

Comparação:
- distrito A vs distrito B;
- bairro A vs bairro B;
- período actual vs período anterior;
- sectores;
- responsáveis;
- metas vs realizado.

Cada métrica deve ter definição, fórmula, janela temporal, origem e indicação de dados insuficientes. Evitar percentagens enganosas com denominador zero. Mostrar “sem dados” em vez de 0% quando apropriado.

O índice de prioridade territorial deve explicar pesos, variáveis, amostra e confiança. Não apresentar score como verdade objectiva; mostrar que é um indicador calculado.

# 14. ALERTAS E TIMELINE

Criar centro de alertas com:
- tarefas atrasadas;
- visitas sem seguimento;
- oportunidades sem actividade;
- dados incompletos;
- duplicados potenciais;
- geometrias por validar;
- falhas de sincronização;
- conflitos;
- alterações críticas;
- pendências territoriais.

Cada alerta deve ter prioridade, origem, responsável, data, estado, acção recomendada e link para o registo.

Timeline global e por entidade:
- actor;
- acção;
- registo;
- data/hora;
- valor anterior/novo quando aplicável;
- origem (interface, importação, sincronização, automação).

Agrupar notificações semelhantes e permitir marcar como lidas/resolvidas sem apagar a auditoria.

# 15. SUPABASE, POSTGIS E SINCRONIZAÇÃO

A sincronização existente é uma base, não deve ser presumida pronta para produção.

## 15.1 Auditoria obrigatória da sincronização
Rever `src/lib/sync.ts`, `src/lib/store.ts`, `src/types.ts` e migrations:
- mapear todas as colecções e tabelas;
- confirmar nomes snake_case/camelCase;
- confirmar campos nulos, datas, JSONB e tombstones;
- confirmar chaves primárias e escopo por organização;
- confirmar paginação;
- confirmar tratamento de erros parciais;
- confirmar comportamento de concorrência;
- confirmar que uma falha de rede não perde alterações locais.

## 15.2 Melhorias necessárias
- Fila de sincronização persistente.
- Estados offline/pending/syncing/synced/error.
- Retry com backoff.
- Idempotência.
- Paginação incremental e filtros por organização.
- Detecção de conflitos.
- Política de resolução explícita, não apenas “último timestamp vence”.
- Timestamp gerado pelo servidor quando apropriado.
- Tombstones de eliminação lógica propagados.
- Re-sincronização segura após refresh.
- Realtime subscriptions apenas onde tragam valor e com cleanup.
- Indicador visível de última sincronização.
- Exportação de segurança antes de migrações de dados.

## 15.3 PostGIS
Usar PostGIS para:
- pontos dentro de bairros/distritos;
- empresas por polígono;
- distância e proximidade;
- intersecções;
- áreas e comprimentos;
- cobertura territorial;
- consultas por bounding box;
- validação geométrica.

Criar índices GiST adequados e usar `ST_Intersects`, `ST_Within`, `ST_DWithin`, `ST_Area` e `ST_Length` conforme o caso, com CRS/projecção correctos. Não calcular área métrica directamente em graus geográficos.

## 15.4 Segurança e RLS
- Isolamento total por `organization_id`.
- Roles actuais: admin, director, field, viewer.
- Viewer apenas leitura.
- Field e director com permissões operacionais definidas.
- Admin com administração.
- Validação territorial reservada a admin/director.
- RLS em todas as tabelas com dados de organização.
- Storage policies para anexos.
- Auditoria protegida contra edição/apagamento pelo cliente.
- Testes positivos e negativos por role e por organização.
- Não confiar apenas em esconder botões no frontend.
- Verificar privilégios em views, funções SECURITY DEFINER, search_path e grants.

Não alterar os roles sem documentar migração e compatibilidade.

# 16. INTELIGÊNCIA ARTIFICIAL — COPILOT COM EVIDÊNCIA

Implementar o assistente apenas depois de estabilizar dados e permissões.

O assistente deve:
- compreender a pergunta em português;
- consultar apenas dados autorizados do utilizador;
- responder com números calculados a partir das tabelas reais;
- citar quais registos, períodos e filtros sustentam a resposta;
- distinguir factos, estimativas e recomendações;
- indicar quando não existem dados suficientes;
- sugerir consultas e relatórios;
- nunca inventar empresas ou geometrias;
- nunca executar operações críticas sem confirmação humana.

Arquitectura:
- chamadas LLM no servidor/Edge Function;
- segredo do fornecedor apenas no servidor;
- ferramentas allowlisted e queries parametrizadas;
- limites de utilização, logging seguro e protecção contra prompt injection nos dados;
- nunca permitir que conteúdo de empresas/notas execute instruções;
- não enviar dados pessoais desnecessários para o modelo;
- auditoria das acções e fontes consultadas.

Exemplos:
- “Quais bairros têm mais empresas identificadas e ainda não visitadas?”
- “Compara a cobertura de KaMpfumu e KaMavota nos últimos 30 dias.”
- “Mostra oportunidades sem seguimento há mais de 14 dias.”
- “Que pendências impedem a conclusão de KaMavota?”
- “Gera um relatório das visitas desta semana.”

# 17. AUTOMAÇÕES

Criar motor de regras simples, auditável e reversível:
- evento;
- condição;
- acção;
- responsável;
- frequência;
- estado;
- última execução;
- resultado.

Exemplos:
- visita concluída → sugerir próxima tarefa;
- oportunidade sem actividade → criar alerta;
- pendência crítica → notificar responsável;
- fim do dia → preparar relatório;
- nova empresa → verificar duplicados.

As automações não devem apagar dados, validar conclusão territorial, enviar mensagens externas ou alterar permissões sem aprovação explícita e configuração autorizada.

# 18. EXPANSÃO GEOGRÁFICA FUTURA

Não assumir que o produto continuará limitado à Cidade de Maputo.

Preparar hierarquia:
País → Província → Município/Distrito → Bairro/Localidade → Rua → Ponto/Empresa.

A primeira entrega deve manter o âmbito Maputo e evitar introduzir municípios sem dados validados. Preparar o modelo para Matola, Beira, Nampula e outras áreas sem apresentar essas áreas como já cobertas.

# 19. TESTES E CRITÉRIOS DE ACEITAÇÃO

Adicionar testes unitários para:
- normalização de nomes;
- correspondência de polígonos;
- contagem dos 7 distritos/63 bairros;
- cálculo de métricas;
- critérios de expansão;
- transições de estado;
- prioridades;
- conflitos de sincronização;
- conversão snake_case/camelCase;
- CSV e prevenção de fórmulas perigosas.

Adicionar testes SQL:
- isolamento multi-organização;
- roles admin/director/field/viewer;
- leitura/escrita/eliminação;
- validação territorial;
- auditoria;
- PostGIS;
- Storage policies;
- integridade referencial.

Adicionar testes E2E:
1. abrir aplicação;
2. seleccionar distrito e verificar azul;
3. iniciar expansão e verificar amarelo;
4. abrir pendência crítica e verificar vermelho;
5. resolver pendência e validar critérios;
6. validar conclusão como director/admin e verificar verde;
7. seleccionar outro território e confirmar que o anterior recupera o estado real;
8. criar empresa;
9. bloquear duplicado potencial;
10. criar visita e seguimento;
11. criar oportunidade e actualizar pipeline;
12. filtrar lista e mapa em conjunto;
13. abrir entidade a partir do mapa e regressar mantendo contexto;
14. criar e restaurar workspace;
15. executar pesquisa global;
16. exportar e importar dados;
17. testar modo sem rede e recuperação;
18. testar permissões e sessão expirada.

Testar Chromium e, quando possível, WebKit/Safari real. Distinguir testes com mocks de testes contra serviços reais.

Critérios de aceitação:
- build sem erros;
- sem erros críticos de consola;
- sem botões inertes;
- sem perda de dados em falhas de rede;
- sem fuga entre organizações;
- mapa continua utilizável quando serviços externos falham;
- estados territoriais correctos;
- desktop, tablet e mobile sem overflow;
- acessibilidade básica verificada;
- relatório de testes actualizado.

# 20. PLANO DE IMPLEMENTAÇÃO POR FASES

Executa por fases, com commits pequenos e verificáveis:

**Fase 0 — Auditoria e estabilização**
- auditoria completa;
- corrigir bugs reproduzidos;
- confirmar migração e compatibilidade;
- consolidar documentação.

**Fase 1 — Dados e sincronização**
- corrigir sync;
- fila offline;
- conflitos;
- autenticação real preparada;
- validação RLS e PostGIS;
- gestão de utilizadores.

**Fase 2 — GIS profissional**
- cartografia validada;
- limites de bairros;
- estilos vector/satélite condicionado;
- filtros sincronizados;
- performance e cache.

**Fase 3 — Workspace Command Center**
- múltiplos separadores;
- múltiplos painéis;
- drag-and-drop;
- vistas guardadas;
- atalhos configuráveis;
- contexto persistente.

**Fase 4 — Inteligência operacional**
- agenda;
- alertas;
- timeline;
- comparações;
- analytics avançado;
- anexos e contactos.

**Fase 5 — Relationship Graph e IA**
- grafo baseado em relações reais;
- assistente com evidência;
- recomendações explicáveis.

**Fase 6 — Automações e escala**
- regras;
- execução auditada;
- optimização;
- preparação multi-município.

Não tentar implementar todas as fases num único bloco sem testes. Entregar uma fase funcional, validar e avançar.

# 21. ENTREGÁVEIS OBRIGATÓRIOS

No final de cada fase:
1. código funcional;
2. migrations novas, se necessárias;
3. testes actualizados;
4. `docs/ESTADO.md` actualizado;
5. `docs/TESTES.md` actualizado;
6. documentação de configuração;
7. lista de limitações externas;
8. commit com mensagem clara;
9. resumo dos ficheiros alterados;
10. instruções de validação e rollback.

Criar também:
- `docs/ARQUITECTURA.md`;
- `docs/MODELO_DADOS.md`;
- `docs/SEGURANCA.md`;
- `docs/OPERACAO.md`;
- `docs/MASTER_AUDIT.md`.

# 22. INSTRUÇÃO FINAL AO AGENTE

Começa agora pela Fase Zero na branch `plataforma-360`.

Não respondas apenas com um plano ou uma lista de sugestões. Inspecciona o código, executa os testes disponíveis, corrige os problemas confirmados e implementa a próxima fase prioritária.

Não reescrevas o que já está concluído. Usa `docs/ESTADO.md` como referência inicial, mas confirma tudo no código e nos testes.

Se uma dependência externa não estiver disponível, implementa a experiência de fallback e documenta claramente o bloqueio. Não simules sucesso.

Não alteres `main`. Não publiques em produção. Não executes operações em Supabase real sem autorização.

O padrão de qualidade é: **inteligência verificável, mapa preciso, operações rastreáveis, dados seguros, interacção fluida e zero funcionalidades falsas.**

O resultado deve ser uma plataforma de comando territorial da MULT TRADE, preparada para evoluir de Maputo para outras cidades de Moçambique sem perder rigor geográfico, integridade de dados ou qualidade de experiência.
