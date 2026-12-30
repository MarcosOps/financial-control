# Financial Control Backup

Este chart cria o backup recorrente do PostgreSQL do Financial Control. O
backup e separado do banco: o PostgreSQL fica no `node02` e os arquivos de
backup ficam no `node03`.

## Recursos criados

| Recurso | Nome de producao | Funcao |
| --- | --- | --- |
| `PersistentVolume` | `financial-control-postgres-backups-pv` | Reserva o diretorio local que guarda os dumps. |
| `PersistentVolumeClaim` | `financial-control-postgres-backup` | Disponibiliza o volume para o CronJob. |
| `CronJob` | `financial-control-postgres-backup` | Cria um Job diario com `pg_dump`. |

O chart reutiliza o Secret existente `financial-control-postgres-secret` para
acessar o banco. Nenhuma senha fica nos valores do Helm.

## Onde e quando executa

- Namespace de producao: `postgresql`.
- No fixado: `node03`.
- Diretorio no host: `/mnt/data/financial-control-backups`.
- Agenda: `0 12 * * *`, todos os dias as **12:00** no fuso
  `America/Toronto`.
- Retencao: dumps com mais de 35 dias sao removidos pelo proprio Job.

Cada execucao cria um dump PostgreSQL em formato custom, comprimido, com nome:

```text
financial-control-YYYYMMDDTHHMMSSZ.dump
```

Antes de declarar sucesso, o Job roda `pg_restore --list` no arquivo criado.
Assim, um dump corrompido bloqueia a execucao em vez de ser tratado como
backup valido.

## Resultado esperado

O CronJob permanece agendado. A cada madrugada ele cria um Job curto que
termina como `Completed`; por isso normalmente nao existira um Pod de backup
em `Running` durante o dia.

O historico do Kubernetes mantem ate tres Jobs bem-sucedidos e tres com
falha. Os arquivos `.dump` sao a retencao principal e permanecem por 35 dias
no volume do `node03`.

## Como conferir

Confira agenda e ultima execucao:

```bash
kubectl -n postgresql get cronjob financial-control-postgres-backup
kubectl -n postgresql get jobs \
  -l app.kubernetes.io/component=backup \
  --sort-by=.metadata.creationTimestamp
```

Veja o log do Job mais recente substituindo `<job>` pelo nome retornado acima:

```bash
kubectl -n postgresql logs job/<job>
```

O log esperado termina com algo como:

```text
Verified backup created: /backups/financial-control-YYYYMMDDTHHMMSSZ.dump
```

No `node03`, confira os arquivos reais:

```bash
sudo ls -lht /mnt/data/financial-control-backups/
```

## Diagrama

```mermaid
flowchart LR
  CRON[CronJob\n12:00 America/Toronto] --> JOB[Backup Job\nnode03]
  JOB -->|pg_dump + verificacao| DB[(PostgreSQL\nnode02)]
  JOB --> DUMPS[PV/PVC\n/mnt/data/financial-control-backups\nnode03]
```
