# Financial Control Database

Este chart cria o PostgreSQL exclusivo do Financial Control. Ele e a fonte
persistente dos dados da aplicacao: catalogo, lancamentos, transferencias,
investimentos, configuracoes e historico.

## Recursos criados

| Recurso | Nome de producao | Funcao |
| --- | --- | --- |
| `PersistentVolume` | `financial-control-postgres-pv` | Reserva o diretorio local do no para os dados do PostgreSQL. |
| `PersistentVolumeClaim` | `financial-control-postgres` | Conecta o StatefulSet ao volume persistente. |
| `Service` | `financial-control-postgres` | Endpoint interno na porta `5432` usado por web, backup e migracoes. |
| `StatefulSet` | `financial-control-postgres` | Executa uma replica de PostgreSQL 19.0. |

O Secret nao e criado por este chart. Ele deve existir antes do deploy:
`financial-control-postgres-secret`, normalmente criado a partir de um
`SealedSecret`. Ele contem `POSTGRES_DB`, `POSTGRES_USER` e
`POSTGRES_PASSWORD`.

## Onde e quando executa

- Namespace de producao: `postgresql`.
- No fixado: `node02`.
- Diretorio persistente do no: `/mnt/data/financial-control-postgres`.
- Imagem: `postgres:19.0-alpine3.25`.
- O StatefulSet permanece em execucao continuamente e reinicia o PostgreSQL
  caso o processo falhe.

O volume e `ReadWriteOnce`, possui afinidade com o `node02` e politica
`Retain`. Portanto, remover o release nao deve apagar automaticamente os
dados no host.

## Resultado esperado

Depois de instalado, deve existir um Pod `financial-control-postgres-0` em
estado `Running` e `1/1 Ready`. O Service passa a responder internamente em:

```text
financial-control-postgres.postgresql.svc.cluster.local:5432
```

## Como conferir

Execute de uma maquina com contexto Kubernetes do cluster:

```bash
kubectl -n postgresql get statefulset,pod,service,pvc \
  | rg 'financial-control-postgres'
```

O teste de disponibilidade do banco pode ser feito sem expor senha:

```bash
kubectl -n postgresql exec financial-control-postgres-0 -- \
  sh -ec 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Para confirmar que o schema esperado existe:

```bash
kubectl -n postgresql exec financial-control-postgres-0 -- \
  sh -ec 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -c "SELECT COUNT(*) AS applied_migrations FROM schema_migrations;"'
```

## Diagrama

```mermaid
flowchart LR
  WEB[Financial Control Web] -->|PostgreSQL 5432| SVC[Service\nfinancial-control-postgres]
  MIG[Migration Job] -->|PostgreSQL 5432| SVC
  BAK[Backup Jobs] -->|pg_dump| SVC
  SVC --> DB[StatefulSet\nfinancial-control-postgres-0\nnode02]
  DB --> DATA[PV/PVC\n/mnt/data/financial-control-postgres]
```
