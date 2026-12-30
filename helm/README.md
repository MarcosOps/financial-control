# Financial Control Helm deployment

This directory is the deployable layout for the Financial Control application.
The first release is manual: no Docker Hub push and no Argo CD Application are
required. The same charts will later become the Argo CD source of truth.

Environment-specific resource values now live in
[`environments/`](environments/README.md). The existing deployment remains the
production baseline; its independent development counterpart uses only names
ending in `-dev` and is deployed manually with
[`scripts/deploy-dev-k8s.sh`](../scripts/deploy-dev-k8s.sh).

## Charts

| Chart | Namespace | Responsibility |
| --- | --- | --- |
| `financial-control-database` | `postgresql` | Dedicated PostgreSQL 19 StatefulSet, Service, static PV and PVC. |
| `financial-control-migrate` | `app` | One-time Node migration Job, run only after the database is healthy. |
| `financial-control-web` | `app` | Next.js UI/API, Service and NGINX Ingress. |
| `financial-control-backup` | `postgresql` | Daily verified PostgreSQL dump, stored on a different Raspberry Pi. |
| `financial-control-investment-snapshots` | `app` | Daily scheduler that guarantees month-end investment snapshots. |

The existing `postgresql/postgresql` workload is not reused or modified. This
deployment creates `financial-control-postgres` with an independent volume and
service.

## PostgreSQL 19

The database image is pinned to `postgres:19.0-alpine3.25`, not a floating
`latest` or `19-alpine` tag. PostgreSQL 18 and later use a versioned default
data directory below `/var/lib/postgresql`; the chart mounts that parent path.

## Availability reality

This initial chart is intentionally single-node: its static `hostPath` PV and
StatefulSet are both pinned to `node02`. It survives Pod restarts, but **not a
failure of node02**. A hostPath volume is local to one node; it does not
replicate data to the other Raspberry Pis.

Real node-failure tolerance requires a replicated storage layer (for example
Longhorn, Rook/Ceph, or replicated NFS) plus PostgreSQL replication/failover.
That is a later infrastructure phase, not something this chart pretends to
provide.

## Backup policy

The backup chart runs at **12:00 America/Toronto every day**. It runs on
`node03`, connects to PostgreSQL over the Kubernetes Service, writes a compact
custom-format `pg_dump` archive to `/mnt/data/financial-control-backups` on
node03, verifies that archive with `pg_restore --list`, and keeps the most
recent **35 days**.

This is deliberately on a different physical node from the database (`node02`)
so a node02 disk failure does not remove both the live database and the backup.
It is still not a complete disaster-recovery strategy: fire, theft, or a
cluster-wide mistake can affect both nodes. The next protection tier should
mirror the resulting archives to an encrypted external disk, NAS, or object
storage. Perform a real restore test at least quarterly.

## Initial manual deployment

### 1. Prepare node02 storage

SSH to `node02` and run:

```bash
sudo install -d -m 0700 -o 999 -g 999 /mnt/data/financial-control-postgres
```

Also prepare the backup directory on `node03`:

```bash
sudo install -d -m 0700 -o 999 -g 999 /mnt/data/financial-control-backups
```

### 2. Build and import ARM64 images

The own images stay local during this phase. Build them on the ARM64 Mac, then
copy and import them into the `containerd` image store of node02:

```bash
podman build --platform linux/arm64 --target web -t localhost/financial-control-web:dev -f Containerfile .
podman build --platform linux/arm64 --target migrate -t localhost/financial-control-migrate:dev -f Containerfile .
podman save --format oci-archive -o /tmp/financial-control-web-dev.tar localhost/financial-control-web:dev
podman save --format oci-archive -o /tmp/financial-control-migrate-dev.tar localhost/financial-control-migrate:dev

scp /tmp/financial-control-*-dev.tar node02:/tmp/
ssh node02 'sudo ctr -n k8s.io images import /tmp/financial-control-web-dev.tar && sudo ctr -n k8s.io images import /tmp/financial-control-migrate-dev.tar'
```

The PostgreSQL base image can be preloaded as well, so the initial release has
no runtime dependency on an image registry:

```bash
ssh node02 'sudo ctr -n k8s.io images pull docker.io/library/postgres:19.0-alpine3.25'
```

### 3. Create sealed secrets

Follow [`secrets/README.md`](secrets/README.md). The generated files are safe
to version because their content is encrypted for this cluster and namespace.

### 4. Deploy database, migrate, then deploy web

```bash
helm upgrade --install financial-control-database ./helm/financial-control-database \
  --namespace postgresql
kubectl -n postgresql rollout status statefulset/financial-control-postgres

helm upgrade --install financial-control-backup ./helm/financial-control-backup \
  --namespace postgresql
kubectl -n postgresql get cronjob financial-control-postgres-backup

helm upgrade --install financial-control-migrate ./helm/financial-control-migrate \
  --namespace app
kubectl -n app wait --for=condition=complete job/financial-control-migrate --timeout=180s

helm upgrade --install financial-control-web ./helm/financial-control-web \
  --namespace app
kubectl -n app rollout status deployment/financial-control-web
```

For a real migration from the local database, restore the audited database dump
after PostgreSQL is healthy and before running the migration Job. That restore
procedure will be executed as a separate, verified step; it is not automated by
Helm.

### 5. Verify through the ingress

```bash
curl -H 'Host: financial-control.casa' http://192.168.8.240/api/health
```

After that succeeds, add `financial-control.casa` to the local DNS/Pi-hole.

## Backup verification and restore drill

Run an immediate backup after the initial data restore instead of waiting for
the nightly schedule:

```bash
kubectl -n postgresql create job --from=cronjob/financial-control-postgres-backup \
  financial-control-postgres-backup-manual-$(date +%Y%m%d%H%M%S)
kubectl -n postgresql get jobs -l app.kubernetes.io/component=backup
```

The CronJob verifies archive readability, but that is not the same as a
restored database. At least once per quarter, restore one archive into a
temporary PostgreSQL instance and check the application health endpoint before
deleting the temporary instance.

## Manual rollback

The application has one replica. Roll back only the web chart/image with:

```bash
helm rollback financial-control-web 1 --namespace app
kubectl -n app rollout status deployment/financial-control-web
```

Do not use Helm rollback as a database restore mechanism. Take a `pg_dump`
backup before schema or data operations.
