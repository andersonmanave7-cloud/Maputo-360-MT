# Estado
## Concluído
Mapa com zoom, rotação, inclinação, escala, camadas, legenda, agrupamento, mapa de calor, pesquisa e geolocalização; distritos, bairros e ruas; ficha de empresa completa com filtros, edição, arquivo, histórico e anti-duplicados; agenda, visitas e pipeline; oportunidades; custos; painéis e relatórios (CSV e impressão); cópia de segurança; SQL com RLS e auditoria.
## Pronto mas por ligar ou validar
- Login e sincronização Supabase (código escrito, nunca ligado a um projecto real).
- Limites e ruas: é preciso importá-los.
- Satélite: falta fornecedor.
## Pendente
- Sincronizar ruas, limites e bairros acrescentados; tabelas `business_contacts`, `territory_surveys` e `attachments` existem no SQL mas a aplicação ainda não as usa.
- Fotografias guardadas dentro do registo (falta Supabase Storage); muitas fotos enchem o armazenamento do navegador.
- Vários contactos por empresa; gestão de utilizadores na aplicação.
- Funcionamento sem internet do mapa base.
- Províncias: o modelo é municipal; falta a tabela de municípios antes de Matola, Beira e Nampula.
