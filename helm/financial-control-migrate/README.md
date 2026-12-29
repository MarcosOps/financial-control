# Financial Control Migrate

Este chart executa as migracoes de schema do Financial Control. Ele nao e um
servico permanente: cria Jobs curtos somente quando o Argo CD sincroniza a
aplicacao `financial-control-migrate`.

## Recursos criados

| Recurso | Quando e criado | Funcao |
| --- | --- | --- |
| Job `financial-control-migrate-backup` | Apenas em producao, antes da migracao | Cria e valida um dump pre-migracao. |
| Job `financial-control-migrate` | Em toda sincronizacao explicita da aplicacao de migracao | Executa as migracoes pendentes. |
| ConfigMap `financial-control-migrate-release` | Permanece no namespace | Registra a imagem promovida e faz o Argo detectar cada novo digest. |

Os dois Jobs recebem credenciais pelo Secret configurado em `existingSecret`.
Em producao, usam `financial-control-postgres-secret` e acessam o banco pelo
Service `financial-control-postgres` no namespace `postgresql`.

## Ordem de execucao em producao

1. O Argo CD inicia o hook `PreSync`
   `financial-control-migrate-backup`.
2. O Job roda no `node03`, grava um dump em
   `/mnt/data/financial-control-backups` e o valida com `pg_restore --list`.
3. Se o backup falhar, o Argo interrompe a sincronizacao: a migracao nao roda.
4. Se o backup for valido, o hook `Sync` `financial-control-migrate` roda no
   `node02` e aplica somente as migracoes ainda pendentes.
5. Ao terminar com sucesso, os Jobs sao removidos pelo Argo para nao deixar
   recursos temporarios acumulados.

O backup pre-migracao tem nome:

```text
financial-control-pre-migration-YYYYMMDDTHHMMSSZ.dump
```

Tambem possui retencao de 35 dias.

## Por que nao aparece Job em `kubectl get jobs`

Isto e normal apos sucesso. Os Jobs sao hooks do Argo CD e possuem a politica:

```text
BeforeHookCreation,HookSucceeded
```

Ou seja, o Argo preserva o resultado da operacao em seu historico, mas apaga o
objeto Kubernetes concluido. Se houver falha, o Job deve permanecer para
diagnostico.

O ConfigMap de release e propositalmente persistente. Quando o CI atualiza o
digest da imagem de migration no Git, seu conteudo muda, a Application fica
`OutOfSync` e o auto-sync executa novamente os hooks de backup e migration.
Sem esse marcador, uma Application formada somente por hooks removidos apos
sucesso pode parecer `Synced` mesmo depois de uma nova promocao de imagem.

## Resultado esperado

Uma sincronizacao forcada bem-sucedida deve mostrar, no estado da operacao do
Argo:

```text
PreSync Succeeded Job postgresql/financial-control-migrate-backup
Sync    Succeeded Job postgresql/financial-control-migrate
```

E deve existir um novo arquivo `financial-control-pre-migration-*.dump` no
diretorio de backups do `node03`.

## Como conferir

Confira o ultimo resultado registrado pelo Argo:

```bash
kubectl -n argocd get application financial-control-migrate \
  -o go-template='{{.status.operationState.phase}}{{"\\n"}}{{.status.operationState.message}}{{"\\n"}}{{range .status.operationState.syncResult.resources}}{{.hookType}} {{.hookPhase}} {{.kind}} {{.namespace}}/{{.name}} {{.status}} {{.message}}{{"\\n"}}{{end}}'
```

O resultado deve ser `Succeeded`. No `node03`, confirme o dump novo:

```bash
sudo ls -lht /mnt/data/financial-control-backups/ | head -10
```

Por fim, confirme que o banco permanece acessivel e que as migracoes foram
registradas:

```bash
kubectl -n postgresql exec financial-control-postgres-0 -- \
  sh -ec 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -c "SELECT COUNT(*) AS applied_migrations FROM schema_migrations;"'
```

## Diagrama

```mermaid
flowchart TD
  ARGO[Argo CD sync] --> PRE[PreSync hook\nbackup Job on node03]
  PRE -->|pg_dump + pg_restore --list| ARCHIVE[Backup PV\nnode03]
  PRE -->|success required| MIG[Sync hook\nmigration Job on node02]
  MIG --> DB[(PostgreSQL\nnode02)]
  PRE -. failure blocks .-> MIG
```
