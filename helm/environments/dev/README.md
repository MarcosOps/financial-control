# Financial Control - Development environment

O ambiente Dev e uma copia isolada e descartavel do Financial Control. Ele
serve para validar codigo, migrations e comportamento da aplicacao antes da
promocao para producao.

| Item | Producao | Dev |
| --- | --- | --- |
| Namespace | `app` e `postgresql` | `dev` |
| PostgreSQL | `financial-control-postgres` | `financial-control-dev-postgres` |
| Dados do banco | `/mnt/data/financial-control-postgres` no `node02` | `/mnt/data/financial-control-dev-postgres` no `node02` |
| Backups | `/mnt/data/financial-control-backups` no `node03` | `/mnt/data/financial-control-dev-backups` no `node03` |
| Aplicacao | `financial-control.casa` | `financial-control-dev.casa` |
| Imagens | digest imutavel em PRD | tag mutavel `:dev` |
| Token de snapshots | `financial-control-snapshot-secret` | `financial-control-dev-snapshot-secret` |

Dev nunca reutiliza Secret, Service, PVC, arquivo de backup ou banco de
producao.

O Job `financial-control-dev-investment-snapshots` tambem e isolado: chama
somente `financial-control-dev-web.dev.svc.cluster.local` e nunca o Web ou
banco de producao.

## Imagem privada do Docker Hub

O Pod Kubernetes nao herda o `podman login` da maquina operadora. A imagem
privada `financial-control-web` precisa de um `imagePullSecret` dentro do
namespace que executa o Pod. O deploy Dev cria ou atualiza automaticamente:

```text
dev/financial-control-dev-dockerhub
```

Antes do deploy, exporte um token de acesso do Docker Hub (nao a senha da
conta):

```bash
export DOCKER_REPO='marcosfeitoza'
export DOCKER_USERNAME='marcosfeitoza'
export DOCKER_PASSWORD='docker-hub-access-token'
```

Para configurar apenas o pull Secret sem fazer deploy:

```bash
bash ./scripts/configure-registry-pull-secrets.sh --dev
```

O mesmo utilitario usa `--prd` para criar o Secret de producao nos namespaces
`app` e `postgresql`; isto sera necessario antes do primeiro pull de imagem
privada em PRD.

## Qual versao de PRD o Dev usa

O deploy Dev **nao copia nem restaura PRD automaticamente**. O script
`scripts/deploy-dev-k8s.sh` preserva o banco Dev que ja existe.

Quando decidirmos renovar os dados de Dev, uma pessoa escolhe explicitamente
um dump de producao e o restaura. Portanto, a versao dos dados Dev e definida
pelo nome e pelo timestamp do arquivo escolhido, por exemplo:

```text
financial-control-20261229T080001Z.dump
```

Esse nome significa que o corte dos dados e o momento em UTC indicado no
arquivo. O ideal para uma renovacao normal de Dev e usar o **ultimo backup
diario de PRD que terminou com sucesso**. Se a intencao for testar uma
migracao especifica, tambem pode ser escolhido o dump
`financial-control-pre-migration-*.dump` criado imediatamente antes dela.

Nao use um dump Dev como fonte de PRD e nunca restaure um dump Dev em
producao.

### Dados e schema sao coisas diferentes

Depois da restauracao existem duas versoes que precisam ser registradas:

| Item | Definicao |
| --- | --- |
| Corte dos dados | Timestamp do dump PRD escolhido. |
| Versao do schema | Migrations aplicadas pelo `financial-control-dev-migrate` usando o codigo atualmente em Dev. |

Exemplo: um dump de 29 de dezembro restaura os lancamentos ate aquele momento.
Em seguida, `./scripts/deploy-dev-k8s.sh` aplica migrations novas existentes
na branch Dev. Assim, Dev pode ter dados de 29 de dezembro e schema mais novo.
Isso e esperado e desejado para testes.

## Fluxo de renovacao do banco Dev

Use este fluxo somente quando for intencional descartar os dados atuais de
Dev. Os dados de producao permanecem intactos.

1. Escolha o ultimo dump valido de PRD no `node03`.
2. Copie-o para a maquina operadora e confirme o checksum.
3. Pare temporariamente apenas a Web Dev para evitar gravacoes durante o
   restore.
4. Valide o arquivo com `pg_restore --list` e restaure-o no PostgreSQL Dev.
5. Rode o deploy Dev normal. Ele executa testes, publica `:dev`, aplica
   migrations Dev e sobe a Web Dev novamente.
6. Registre no pull request, commit ou anotacao de teste qual dump foi usado.

```mermaid
flowchart LR
  PRD[(PostgreSQL PRD\nnode02)] --> DAILY[Backup diario PRD\nnode03]
  DAILY --> SELECT[Selecao manual\ndo dump auditado]
  SELECT --> VERIFY[Checksum + pg_restore --list]
  VERIFY --> DEVDB[(PostgreSQL Dev\nnamespace dev)]
  CODE[Branch Dev] --> MIGRATE[Dev migration Job]
  MIGRATE --> DEVDB
  DEVDB --> WEB[financial-control-dev-web]
```

## Passo a passo operacional

Os comandos abaixo devem ser executados a partir da maquina que possui acesso
ao cluster. Substitua `DUMP_NAME` pelo arquivo escolhido. O exemplo usa o
ultimo backup diario; confirme primeiro a lista real no `node03`.

### 1. Escolher e copiar o dump de PRD

No `node03`:

```bash
sudo ls -lht /mnt/data/financial-control-backups/ | head -10
```

Na maquina operadora, copie preservando o arquivo local em `/tmp`:

```bash
export DUMP_NAME='financial-control-YYYYMMDDTHHMMSSZ.dump'

ssh -i ~/.ssh/pik8s k8s@192.168.8.223 \
  "sudo cat /mnt/data/financial-control-backups/${DUMP_NAME}" \
  > "/tmp/${DUMP_NAME}"
```

Confirme que a copia e identica. Os dois hashes devem ser iguais:

```bash
ssh -i ~/.ssh/pik8s k8s@192.168.8.223 \
  "sudo sha256sum /mnt/data/financial-control-backups/${DUMP_NAME}"

shasum -a 256 "/tmp/${DUMP_NAME}"
```

### 2. Parar apenas a Web Dev e validar o arquivo

```bash
kubectl -n dev scale deployment/financial-control-dev-web --replicas=0
kubectl -n dev rollout status deployment/financial-control-dev-web --timeout=180s

kubectl -n dev cp "/tmp/${DUMP_NAME}" \
  financial-control-dev-postgres-0:/tmp/prd-clone.dump

kubectl -n dev exec financial-control-dev-postgres-0 -- \
  pg_restore --list /tmp/prd-clone.dump >/dev/null
```

Se `pg_restore --list` nao retornar erro, o arquivo pode ser restaurado.

### 3. Restaurar no banco Dev

```bash
kubectl -n dev exec financial-control-dev-postgres-0 -- \
  sh -ec '\
    pg_restore \
      --clean \
      --if-exists \
      --no-owner \
      --no-privileges \
      --username="$POSTGRES_USER" \
      --dbname="$POSTGRES_DB" \
      /tmp/prd-clone.dump\
  '
```

Confira a quantidade de migrations restauradas antes de atualizar o schema:

```bash
kubectl -n dev exec financial-control-dev-postgres-0 -- \
  sh -ec 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -c "SELECT COUNT(*) AS applied_migrations FROM schema_migrations;"'
```

### 4. Aplicar o codigo Dev e reativar a Web

No diretorio do repositorio:

```bash
export DOCKER_REPO='marcosfeitoza'
export DOCKER_USERNAME='marcosfeitoza'

./scripts/deploy-dev-k8s.sh
```

O script executa migrations antes de publicar a Web. Ao final, valide:

```bash
curl -i \
  -H 'Host: financial-control-dev.casa' \
  http://192.168.8.240/api/health
```

O resultado esperado e HTTP `200` com `"status":"ok"`.

## Deploy Dev normal, sem restaurar PRD

Para o uso diario, nao e necessario copiar nenhum dump. Basta rodar:

```bash
./scripts/deploy-dev-k8s.sh
```

Ele usa o banco Dev ja existente, executa validacoes, publica as imagens
`financial-control-web:dev` e `financial-control-migrate:dev`, aplica a
migration Dev e atualiza apenas os recursos do namespace `dev`. Como `:dev` e
uma tag mutavel, o script reinicia explicitamente apenas o Deployment Web Dev
apos o push; isso garante que o novo Pod baixe a imagem que acabou de ser
publicada.

## Como conferir o ambiente Dev

```bash
kubectl -n dev get statefulset,deployment,pod,service,ingress,cronjob

kubectl -n dev get jobs --sort-by=.metadata.creationTimestamp

curl -i \
  -H 'Host: financial-control-dev.casa' \
  http://192.168.8.240/api/health
```

O backup Dev diario executa as 03:30, horario de Toronto, com retencao de sete
dias. Ele protege o ambiente Dev, mas nao substitui os backups de producao.
