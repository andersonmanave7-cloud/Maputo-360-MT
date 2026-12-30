# Auditoria da versão anterior (Índex.html, agora em legado/)

**Causa do site em branco:** o repositório não tinha `index.html` (o ficheiro chamava-se `Índex.html`), e o endereço de produção respondia 404.

**Arquitectura:** um único ficheiro já compilado (React, MapLibre, estilos e fonte embutidos), sem código fonte. Alterá-lo à mão não é sustentável, por isso a aplicação foi reescrita em módulos, mantendo funções e formato de dados.

**Funcionava (preservado):** registo de empresas com rascunho e coordenadas, visitas, oportunidades, despesas, pipeline, painel de indicadores, índice de prioridade por bairro, cópia/reposição, barra inferior em janelas, 7 distritos e 63 bairros.

**Problemas encontrados**
- Limites: pedidos a uma camada fixa do MozGIS sem verificação; o clique no polígono podia devolver um nome que não corresponde ao catálogo.
- Um erro numa única imagem do mapa deixava o aviso de falha visível.
- Centro de KaNyaka colocado fora da ilha (latitude -25,90); corrigido para cerca de -26,01.
- Sem edição de empresas, sem arquivo (só apagar), sem agenda, sem responsável/hora/resultado nas visitas.
- Duplicados: só um aviso.
- Marcadores sem agrupamento; sem ruas, pesquisa geográfica ou camadas.
- Dados só no dispositivo, sem autenticação.

**Removido de propósito:** a gravação na base de dados do artefacto Claude (só funcionava dentro do Claude, onde o mapa não abre; estava vazia). Cópias antigas podem ser repostas em Configurações.
