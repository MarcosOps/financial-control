# Financial Control Web

Aplicacao web da aba `Forms` do controle financeiro. Ela reproduz o fluxo
diario de registrar despesa ou receita e comparar saldos reais com os
calculados. Os dados do Forms agora persistem em PostgreSQL; ela ainda nao le
nem altera o arquivo Excel.

## Executar localmente, sem container

Requer Node.js 20.9+ e npm. A instalacao nao depende de `npm workspaces`,
portanto tambem funciona em versoes mais antigas do npm.

O build de producao usa Webpack explicitamente. Isto evita uma limitacao atual
do Turbopack no macOS ao processar CSS em alguns ambientes locais.

```bash
cd /Users/marcos.feitoza/Documents/battlefield/excel/projeto/excel-web
npm install
npm run dev
```

Abra `http://localhost:3000`.

Antes do primeiro uso, prepare o banco conforme a secao
[PostgreSQL local](#postgresql-local). O servidor de desenvolvimento le as
credenciais privadas de `config/postgres.env`; PostgreSQL deve estar em
execucao e as migrations e o seed devem ter sido aplicados.

## Executar como microservico em container

O `Containerfile` funciona com Podman e Docker. Para Podman:

```bash
cd /Users/marcos.feitoza/Documents/battlefield/excel/projeto/excel-web
cp config/postgres.env.example config/postgres.env
./scripts/platform-local.sh up postgres
npm run db:migrate
npm run db:seed
./scripts/platform-local.sh up forms
```

Ou, caso `podman compose` esteja disponivel, o arquivo Compose tambem sobe os
dois containers e o volume do banco:

```bash
podman compose up --build
```

Abra `http://localhost:3000`. A verificacao de saude fica em
`http://localhost:3000/api/health`.

### Atalho local recomendado

O script cuida do ciclo inteiro, inclusive iniciar a maquina Podman quando ela
estiver parada:

```bash
./scripts/forms-local.sh up
```

Ou pelos atalhos npm:

```bash
npm run local:up
npm run local:status
npm run local:logs
npm run local:down
```

Para usar outra porta, por exemplo `3001`:

```bash
FORMS_PORT=3001 ./scripts/forms-local.sh up
```

`up forms` substitui somente o container local `financial-forms`. Os dados
financeiros permanecem no volume PostgreSQL; `down` nao remove esse volume.

### Plataforma local para varios servicos

Use este comando quando houver mais de um microservico:

```bash
./scripts/platform-local.sh list
./scripts/platform-local.sh up
./scripts/platform-local.sh status
./scripts/platform-local.sh logs forms
./scripts/platform-local.sh down
```

O registro em [`config/local-services.tsv`](./config/local-services.tsv)
define cada servico: contexto de build, Containerfile, imagem, nome do
container, porta e health check. Um novo servico entra ali quando tiver sua
propria imagem e endpoint de saude; o script geral nao precisa ser copiado ou
alterado. Para sobrescrever uma porta sem editar o registro, use a variavel
derivada do nome: `FORMS_PORT=3001`, `LEDGER_PORT=3002` e assim por diante.

O container Forms e sem estado, mas o banco nao e: reiniciar ou recriar o
container preserva lancamentos, categorias criadas e saldos reais informados.

Se o Podman informar que nao consegue conectar, inicie a maquina uma vez:

```bash
podman machine start
```

## PostgreSQL local

O banco ja esta preparado como um servico do ambiente local, com volume
persistente e health check. Antes de subi-lo, crie seu arquivo privado de
credenciais e escolha a senha:

```bash
cp config/postgres.env.example config/postgres.env
./scripts/platform-local.sh up postgres
npm run db:migrate
npm run db:seed
```

Leia [postgresql-local.md](./docs/postgresql-local.md) antes de operar ou
remover volumes. Depois de executar as migrations e o seed, suba o Forms com
`./scripts/platform-local.sh up forms` ou suba ambos com
`./scripts/platform-local.sh up`.

## Estrutura

```text
apps/web/                 interface Next.js
  src/components/         componentes visuais reutilizaveis
  src/features/forms/     regras e tela da aba Forms
  src/app/                rotas e layout
packages/contracts/       tipos que formam o contrato entre interface e servicos
docs/architecture.md      limites preparados para a proxima fase
docs/product-direction.md visao, mapa do Excel e ordem de migracao
deploy/kubernetes/        manifestos Kustomize do servico Forms
```

O componente visual nao conhece Excel, CSV ou banco de dados. Ele usa a
abstracao `FormsGateway`, que chama a API do Forms. A API usa um repositorio
PostgreSQL sem expor SQL ao navegador. O pacote compartilhado e instalado
localmente a partir de `packages/contracts`, sem exigir workspaces.

## Escopo atual

- Formulario de despesas: origem, data, categoria e valor.
- Formulario de receitas: categoria, data e valor.
- Painel de saldos de dinheiro e cartoes, com diferenca real x calculado.
- Coluna `Actual` editavel no Forms para informar o saldo real de banco/cartao;
  cada alteracao e registrada em `balance_checks`.
- API do servico: `GET /api/forms/snapshot`, `POST /api/forms/expenses` e
  `POST /api/forms/incomes`.
- Catalogo de Forms: `GET /api/catalog/forms`. O formulario de despesas usa
  a data real informada pelo usuario, iniciando na data atual.
- Pagina `/catalog` para incluir/remover categorias persistentes.
- Lancamentos recentes persistentes no PostgreSQL.
- Telas separadas `/expenses` e `/income` para consultar os lancamentos,
  filtrar por periodo e conferir os totais. Despesas tambem filtram por
  categoria, subcategoria e origem de pagamento.
- Correcao e cancelamento auditaveis no Ledger: editar cria um lancamento de
  substituicao e cancela o original; excluir cancela sem apagar o historico.
- Relatorio de despesas em `/reports`: periodo livre, comparacao com o periodo
  anterior equivalente, totais por categoria, subcategoria e origem de pagamento.
  Ele considera somente lancamentos ativos, portanto respeita as correcoes e os
  cancelamentos do Ledger.
- Conciliacao em `/reconciliation`: importa o CSV do cartao, sugere apenas
  despesas ativas da mesma fonte e do mesmo valor e exige sua confirmacao. A
  confirmacao grava o vinculo auditavel, sem editar o lancamento ou o saldo. O
  botao `Refresh suggestions` relê o Ledger depois de um lancamento esquecido,
  sem necessidade de importar o CSV novamente. `Close import` limpa a tela
  ativa mesmo com linhas sem par e preserva o historico auditavel.
- Transferencias em `/transfers`: movem dinheiro entre `Cash`, `Wealthsimple`,
  `RBC` e `Simple`, sem criar receita ou despesa. Novas despesas `Cash` saem
  de Wealthsimple; novas receitas entram em Cash. A propria tela mostra a
  atividade das contas; apenas transferencias manuais podem ser canceladas.
- Area `/investments`: o primeiro modulo disponivel e `Dividends`, com entrada
  manual e analises de dividendos Wealthsimple por ano, simbolo, mes e conta.
  As contas sao `TFSA`, `RRSP (Wealthsimple)` e `Non-registered`.
  Editar um dividendo cria uma correcao auditavel: o registro anterior e
  preservado como cancelado, e apenas a versao corrigida entra nos graficos.

## Importacao inicial do XLSM

`scripts/extract-excel-ledger.py` le, sem modificar, as receitas realizadas e
despesas de `financial-management-2026.xlsm`. O importador
`scripts/reset-and-import-ledger.mjs --apply` foi feito para o primeiro inicio
real: ele apaga somente dados operacionais e preserva contas, catalogo e
categorias. Execute-o apenas depois de um backup PostgreSQL; receitas futuras
projetadas nao sao importadas.
- Origens e categorias foram transcritas inicialmente de `Index!F13:F23` e
  `Index!H13:H94`. A data de uma despesa e sempre a data real escolhida no
  formulario; nao ha mais regra de corte por cartao.

## Dados persistentes e catalogo

O seed do catalogo esta em
[`forms-catalog.seed.json`](./apps/web/src/features/catalog/data/forms-catalog.seed.json),
separado do codigo de regra. A pagina `http://localhost:3000/catalog` permite
adicionar e remover categorias, e o Forms passa a enxergar a mudanca
imediatamente. Essas alteracoes sao gravadas em PostgreSQL.

Categorias, contas, lancamentos e verificacoes de saldo sao dados do banco.

## Dividendos Wealthsimple

`scripts/extract-ws-dividends.py` extrai apenas atividades `Dividend` positivas
do CSV exportado pela Wealthsimple, normaliza os simbolos para maiusculas e
classifica as contas em `TFSA`, `RRSP_WEALTHSIMPLE` e `NON_REGISTERED`. O
importador `scripts/import-ws-dividends.mjs --apply` usa uma chave externa
estavel, portanto uma nova execucao do mesmo extrato nao duplica dividendos.
Ele nao importa compras, vendas, retornos de capital ou movimentacoes de caixa.

Os nomes de **despesas** importados do Excel sao subcategorias. O Catalog
permite criar categorias-pai de relatorio e vincular cada subcategoria a uma
delas. No Forms voce seleciona somente a subcategoria; o sistema atribui a
categoria-pai por tras. Todas as subcategorias de despesa existentes iniciam
em `Uncategorized`, sem perda de valores. As categorias de receita continuam
uma lista simples, sem hierarquia. Veja
[category-taxonomy.md](./docs/category-taxonomy.md) para o procedimento e o
efeito sobre o historico.

O `Calculated` parte do saldo de abertura configurado por conta e aplica os
lancamentos armazenados: receita aumenta `Cash`, despesa `Cash` reduz `Cash`,
e despesa de cartao aumenta o saldo calculado do respectivo cartao. O `Actual`
e um valor informado manualmente e sua diferenca e apenas um alerta de
conciliacao.

Para cartoes, informe `Closed statement` quando a fatura fechar e continue
informando `Actual` com o saldo atual mostrado pelo banco. `Next statement` e
calculado como `Actual - Closed statement`: o que entrou no cartao desde o
ultimo fechamento. Quando `Closed statement` for `0`, `Next statement` tambem
sera `0`. Cada fechamento fica registrado separadamente para auditoria.

Os lancamentos do antigo prototipo em memoria nao foram migrados, pois nunca
existiram em uma fonte persistente. O seed cria somente a estrutura e os
saldos iniciais do demo. Antes de usar valores reais, informe o `Actual` de
cada conta e defina os saldos de abertura de forma controlada; uma importacao
auditavel do Excel sera um ciclo separado.

## Proxima etapa recomendada

1. Importar uma copia controlada de `Expenses`, `Income` e `Index` para essa
   base.
2. Expor conciliacao CSV como um servico separado.
3. Manter Excel como fonte de comparacao durante a migracao, ate os resultados
   ficarem equivalentes.

## Kubernetes

Os manifestos basicos do unico servico atual estao em
[`deploy/kubernetes`](./deploy/kubernetes/README.md). Eles usam probes de
saude, limites de recursos e usuario sem privilegios, mas propositalmente nao
incluem Ingress, banco ou replicas adicionais enquanto os dados forem apenas
de demonstracao.

## Direcao do produto

Leia [product-direction.md](./docs/product-direction.md) para ver quais ideias
do projeto anterior foram mantidas, o que foi descartado por ser comercial e o
mapa entre as abas do Excel e os modulos futuros.
