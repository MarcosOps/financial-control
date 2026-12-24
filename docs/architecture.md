# Arquitetura do demo

## Fluxo atual

```text
Browser FormsPage -> FormsGateway HTTP -> Forms API -> PostgreSQL repository
                                      -> PostgreSQL
                                      -> contratos compartilhados
```

A tela foi separada da regra de negocio e do armazenamento. Assim, um botao de
Submit nao depende de uma celula, macro ou arquivo XLSM. O container atual e o
primeiro microservico: ele entrega a interface e a API de Forms na porta 3000.

## Limites para servicos futuros

| Dominio | Responsabilidade futura | Contrato inicial |
| --- | --- | --- |
| forms | Validar e receber o preenchimento diario | `ExpenseDraft`, `IncomeDraft` |
| expenses | Registrar e consultar despesas | `createExpense` |
| income | Registrar e consultar receitas | `createIncome` |
| balances | Calcular saldo por conta/cartao | `FormsSnapshot` |
| reconciliation | Importar e conciliar CSV de cartao | evento `transaction.recorded` |

No inicio esses limites podem continuar no mesmo backend (monolito modular).
Separar processos, bancos ou containers so deve acontecer quando houver ganho
real de operacao. Os contratos em `packages/contracts` evitam que a tela fique
presa a essa decisao. O projeto nao usa `npm workspaces` nesta fase para manter
compatibilidade com npm mais antigo; isso nao altera os limites entre modulos.

## Endpoints atuais

| Metodo e rota | Papel |
| --- | --- |
| `GET /api/health` | liveness do container |
| `GET /api/forms/snapshot` | saldos e lancamentos para a tela |
| `POST /api/forms/expenses` | recebe uma despesa validada |
| `POST /api/forms/incomes` | recebe uma receita validada |
| `PATCH /api/forms/balances` | registra o saldo real informado manualmente |
| `GET /api/ledger/expenses` | lista despesas e totais filtrados |
| `GET /api/ledger/income` | lista receitas e totais filtrados |
| `POST /api/ledger/transactions/:id/correct` | cria uma correcao auditavel |
| `POST /api/ledger/transactions/:id/void` | cancela sem apagar o registro |
| `GET /api/reports/expenses` | resumo de despesas ativas por periodo |
| `GET /api/reconciliation/imports?source=...` | recupera a ultima importacao do cartao |
| `POST /api/reconciliation/imports` | recebe e analisa um CSV do cartao |
| `POST /api/reconciliation/imports/:id/apply` | confirma os pares selecionados |
| `POST /api/reconciliation/imports/:id/close` | fecha o lote sem apagar seu historico |
| `GET /api/catalog/forms` | origens e categorias permitidas no Forms |
| `GET /api/catalog/forms/default-expense-date` | aplica a regra de corte do cartao |
| `POST /api/catalog/forms/categories` | adiciona uma categoria persistente |
| `DELETE /api/catalog/forms/categories` | remove uma categoria persistente |

`postgresFormsService` e o adaptador de persistencia atual. Ele mantem a regra
de saldo fora da interface: receita aumenta `CASH`, despesa em `CASH` reduz a
conta e despesa de cartao aumenta o saldo do cartao correspondente. O banco
guarda `accounts`, `categories`, `opening_balances`, `transactions` e
`balance_checks`. Faturas fechadas de cartao ficam em `card_statements`; o
saldo da proxima fatura e `actual - closed statement`.

As categorias de despesa sao armazenadas como subcategorias e cada uma aponta
para uma linha de `parent_categories`. A transacao de despesa fica ligada
somente a subcategoria; a categoria pai e o nivel usado por relatorios. As
categorias de receita sao uma lista plana. A regra e detalhada em
[`category-taxonomy.md`](./category-taxonomy.md).

O Ledger tem duas telas: `Expenses` e `Income`. Elas usam os mesmos
lancamentos persistidos pelo Forms; nao ha copia de dados ou calculo no
navegador. Cancelar marca a transacao como `voided`; corrigir cria uma nova
transacao ativa e vincula o original cancelado a ela. Apenas transacoes ativas
entram em saldos calculados e totais.

O primeiro read model e a tela `Reports`. O relatorio de despesas aceita
`from` e `to`, mostra a comparacao com o periodo imediatamente anterior de
mesma duracao e agrupa os dados por categoria-pai, subcategoria e origem de
pagamento. Ele consulta os lancamentos ativos diretamente: valores cancelados
ou substituidos nunca entram no resultado.

O modulo `reconciliation` mantem os CSVs em `reconciliation_imports` e suas
linhas em `reconciliation_lines`. O candidato precisa ser uma despesa ativa,
da mesma fonte de pagamento e com o mesmo valor em centavos. A confirmacao
apenas vincula a linha importada a `transactions`; nao atualiza valores,
categorias, saldos ou o arquivo CSV. Um lancamento pode ser conciliado uma
unica vez, o que evita dupla conciliacao quando um extrato for reimportado.
Um lote pode ser fechado mesmo com linhas sem par; ele sai da tela ativa, mas
permanece no banco para auditoria. Apenas um lote ativo por fonte e mantido na
area de trabalho, evitando que CSVs antigos reaparecam apos o fechamento.

O catalogo e inicializado a partir do `Index` do XLSM pelo seed. Categorias
sao dados persistentes e auditaveis. As regras de corte de cartao permanecem
declaradas no seed porque ainda sao regras de negocio protegidas.

## Excel durante a migracao

O XLSM deve continuar como referencia operacional. Uma futura integracao deve
ler uma copia ou exportacao do Excel, validar totais e somente depois permitir
escrita controlada. A aplicacao web nao deve manipular o ZIP interno de um
arquivo `.xlsm` diretamente no navegador.

Para a visao funcional e a sequencia de migracao por abas, consulte
[`product-direction.md`](./product-direction.md).
