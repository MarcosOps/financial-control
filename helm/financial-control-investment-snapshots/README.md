# Financial Control Investment Snapshots

Este chart cria o agendamento que garante os fechamentos mensais de mercado
usados por `Monthly performance` e `Account performance life` das contas
`TFSA`, `RRSP (Wealthsimple)`, `Non-registered` e `Crypto`.

## Recurso criado

| Recurso | Nome de producao | Funcao |
| --- | --- | --- |
| `CronJob` | `financial-control-investment-snapshots` | Solicita ao app a captura ou recuperacao de snapshots de fechamento. |

O Job reutiliza a imagem de operacoes `financial-control-migrate`, mas nao roda
migrations. Ele executa somente `scripts/capture-month-end-snapshots.mjs`.
Os calculos de posicao, custo e cotacao continuam centralizados no app Web; o
Job nao possui credenciais do PostgreSQL.

## Quando executa

- Agenda: todos os dias, `20:15`, fuso `America/Toronto`.
- Ultimo dia do mes: busca a cotacao live apos o fechamento e grava o snapshot
  com a data local daquele ultimo dia.
- Dias 1 a 3: se o snapshot do mes anterior estiver ausente, busca o
  fechamento historico no Yahoo Finance e o grava uma unica vez.
- Demais dias: termina sem alterar dados.

O Job e idempotente. Uma repeticao no ultimo dia atualiza apenas o snapshot
daquele mesmo fechamento; a recuperacao historica usa `ON CONFLICT DO NOTHING`
e nao reescreve um mes ja consolidado.

Se o ultimo dia for fim de semana ou feriado, o fechamento historico escolhe o
ultimo pregao disponivel ate a data de referencia. Crypto usa a cotacao obtida
no horario da execucao, pois e negociado continuamente.

## Seguranca

O Job chama um endpoint interno do Web Service com o token do Secret:

```text
financial-control-snapshot-secret / SNAPSHOT_JOB_TOKEN
```

Esse mesmo Secret e injetado no Deployment Web. Se o Secret nao existir, o
Pod nao inicia; se os tokens nao coincidirem, o endpoint devolve `401`. Em
ambos os casos o Job falha de forma segura. Nenhum token e armazenado nos
valores Helm ou no Git em texto aberto.

## Como conferir

```bash
kubectl -n app get cronjob financial-control-investment-snapshots
kubectl -n app get jobs \
  -l app.kubernetes.io/component=investment-snapshot \
  --sort-by=.metadata.creationTimestamp
```

Para executar um teste manual, sem esperar a agenda:

```bash
kubectl -n app create job \
  --from=cronjob/financial-control-investment-snapshots \
  financial-control-investment-snapshots-manual-$(date +%Y%m%d%H%M%S)
```

Veja o log do Job criado:

```bash
kubectl -n app logs job/<job>
```

Em um dia normal o log esperado e semelhante a:

```text
No month-end action required on 2026-12-15 (America/Toronto).
```

Em um fechamento ou recuperacao:

```text
Investment snapshot close completed for 2026-12-31: ...
```

## Diagrama

```mermaid
flowchart LR
  CRON[CronJob\n20:15 Toronto] --> DECIDE{Ultimo dia\nou recuperacao?}
  DECIDE -->|ultimo dia| LIVE[Cotacoes live\nYahoo Finance]
  DECIDE -->|dias 1-3 e faltante| HISTORY[Fechamento historico\nYahoo Finance]
  LIVE --> API[Endpoint interno\nFinancial Control Web]
  HISTORY --> API
  API --> SNAP[(investment_account_snapshots)]
  SNAP --> MONTHLY[Monthly performance]
  SNAP --> ANNUAL[Account performance life]
```
