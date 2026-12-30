# Financial Control environment values

The cluster keeps the existing namespaces:

| Environment | App resources namespace | Database resources namespace |
| --- | --- | --- |
| Production | `app` | `postgresql` |
| Development | `dev` | `dev` |

Development is isolated by its dedicated `dev` namespace and by distinct
resource names, secrets, services, volumes, hosts and Helm releases.

## Production

`prd/` describes the existing production names:

- `financial-control-web` at `financial-control.casa`;
- `financial-control-postgres` and its dedicated PV/PVC;
- `financial-control-migrate`, `financial-control-postgres-backup` and
  `financial-control-investment-snapshots`.

Production image fields are intentionally placeholders until the source is in
its permanent Git repository and CircleCI publishes immutable images. Do not
apply the `prd` values manually today; the installed bootstrap release remains
the working production baseline. When `image.digest` is populated, charts use
`repository@sha256:...` and intentionally ignore `image.tag`; this is the PRD
pinning mechanism. Development leaves `image.digest` blank and uses `:dev`.

## Development

`dev/` defines a fully independent copy:

- `financial-control-dev-web` at `financial-control-dev.casa`;
- `financial-control-dev-postgres` on `node02` at
  `/mnt/data/financial-control-dev-postgres`;
- `financial-control-dev-postgres-backup` on `node03` at
  `/mnt/data/financial-control-dev-backups` with seven-day retention;
- distinct Dev-only SealedSecrets.
- `financial-control-dev-investment-snapshots`, which calls only the Dev Web
  Service and uses a separate Dev-only token.

Production secrets, PVs, backup files and services are never reused by Dev.

### Required Dev secrets

Create these before the first Dev deployment:

| Namespace | Secret | Required keys |
| --- | --- | --- |
| `dev` | `financial-control-dev-postgres-secret` | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` |
| `dev` | `financial-control-dev-web-secret` | `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` |

The database values must be the same in both secrets, but their secret objects
remain independent from production. Generate them through `kubeseal`, as
documented in [`../secrets/README.md`](../secrets/README.md).

Before the first Helm deployment, prepare distinct local storage directories:

```bash
# On node02: only the Dev database data.
sudo install -d -m 0700 -o 999 -g 999 /mnt/data/financial-control-dev-postgres

# On node03: only the Dev backup archives.
sudo install -d -m 0700 -o 999 -g 999 /mnt/data/financial-control-dev-backups
```

Create the dedicated namespace before creating its SealedSecrets:

```bash
kubectl apply -f helm/environments/dev/namespace.yaml
```

### First Dev database clone

Create the empty Dev database and its backup schedule first:

```bash
./scripts/deploy-dev-k8s.sh --bootstrap
```

Only after Dev PostgreSQL is healthy, restore an audited production dump into
the Dev pod. This is a one-way operation: production is a source and Dev is
discardable. Never restore a Dev dump into Production.

```bash
kubectl -n dev cp /absolute/path/production.dump \
  financial-control-dev-postgres-0:/tmp/production-clone.dump

kubectl -n dev exec financial-control-dev-postgres-0 -- sh -ec '\
  pg_restore --clean --if-exists --no-owner --no-privileges \
    --username="$POSTGRES_USER" --dbname="$POSTGRES_DB" \
    /tmp/production-clone.dump'
```

Run the Dev migration only after the restore, through the normal Dev deployment
script.

### Manual Dev deployment

The Dev script executes tests, builds ARM64 images, pushes the mutable `:dev`
images to Docker Hub, deploys only `*-dev` resources through Helm, runs a fresh
Dev migration, and checks the Dev ingress. It does not execute any command
against production resource names.

```bash
export DOCKER_REPO=YOUR_DOCKERHUB_USER
# Either login interactively, or use the non-interactive environment values:
export DOCKER_USERNAME=YOUR_DOCKERHUB_USER
export DOCKER_PASSWORD='your Docker Hub access token'

./scripts/deploy-dev-k8s.sh
```

The script derives `docker.io/$DOCKER_REPO/financial-control-web:dev` and
`docker.io/$DOCKER_REPO/financial-control-migrate:dev`. Full image names may
still be overridden through `FINANCIAL_CONTROL_WEB_IMAGE` and
`FINANCIAL_CONTROL_MIGRATE_IMAGE` if a future registry needs a different path.
Use a Docker Hub access token, not an account password, for `DOCKER_PASSWORD`.

Ensure DNS or `/etc/hosts` resolves `financial-control-dev.casa` to the NGINX
Ingress address before opening it in a browser.

## Future promotion

After a Dev deployment is validated, changes move to the permanent Git host.
The `main` pipeline publishes immutable commit-tagged images and updates the
production image values in Git. Argo CD performs the production reconciliation;
CircleCI never calls `kubectl` directly. See
[`docs/cicd.md`](../../docs/cicd.md) for the CircleCI context, image promotion,
automatic-sync policy and migration compatibility rule.

## Production migration guard

The production migration chart is deployed into `postgresql`, alongside the
database and its backup PVC. On each explicit Argo migration sync, it runs a
`PreSync` Job on `node03` first. That Job writes and validates a new custom
format dump in the existing backup volume. If it fails, Argo does not reach the
subsequent migration `Sync` hook. The migration uses
`financial-control-postgres-secret` and the in-namespace
`financial-control-postgres` Service; it never reads an `app` namespace secret.

This protects an explicit migration sync. Coordinating an automatic migration
sync before an automatic Web sync is the next CI/CD orchestration step.
