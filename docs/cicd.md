# CI/CD and GitOps

## Objective

The delivery pipeline has three separate responsibilities:

```mermaid
flowchart LR
  DEV[Development branch] --> TEST[CircleCI validation\nlint, tests, Next build]
  MAIN[Merge to main] --> TEST
  TEST --> ARM[Build ARM64 OCI images\nDocker Hub]
  ARM --> GIT[Commit immutable image digests\nto PRD Helm values]
  GIT --> ARGO[Argo CD automatic sync]
  ARGO --> BACKUP[Pre-migration backup\nnode03]
  ARGO --> MIGRATION[Migration Job\npostgresql namespace]
  ARGO --> WEB[Web rollout\napp namespace]
```

CircleCI does not receive Kubernetes credentials and never executes `kubectl`
or `argocd`. It validates code, publishes ARM64 images and updates the Git
desired state. Argo CD is the only component that deploys production.

## Branch policy

| Branch | CircleCI action | Deployment |
| --- | --- | --- |
| Feature branches and `dev` | `npm ci`, lint, tests and production build | None. The developer runs `scripts/deploy-dev-k8s.sh` after approval. |
| `main` | Same validation, then ARM64 build, Docker Hub push and immutable digest promotion | Argo CD reconciles PRD from Git. |

The CI commit that records image digests includes `[skip ci]`, preventing a
recursive pipeline. It records the original code SHA as the image tag and the
OCI digest as the immutable deployment reference.

## CircleCI context

Create a restricted CircleCI context named `financial-control-prd-release`.
Only the `publish-and-promote-prd` job uses it. Add:

| Variable | Purpose |
| --- | --- |
| `DOCKER_USERNAME` | Docker Hub user, currently `marcosfeitoza`. |
| `DOCKER_PASSWORD` | Docker Hub access token with read/write access to both image repositories. |
| `GH_TOKEN` | Fine-grained GitHub token with **Contents: Read and write** only for `MarcosOps/financial-control`. `GITHUB_TOKEN` is also accepted as an alternative. |

Never commit these values. CircleCI contexts keep them encrypted and mask them
in normal job output.

## Immutable production release

For a source commit `abc123...`, CircleCI publishes:

```text
docker.io/marcosfeitoza/financial-control-web:abc123def456
docker.io/marcosfeitoza/financial-control-migrate:abc123def456
```

It obtains their OCI digests and writes both `tag` and `digest` to:

```text
helm/environments/prd/web.values.yaml
helm/environments/prd/migrate.values.yaml
helm/environments/prd/investment-snapshots.values.yaml
```

The Helm charts deploy `repository@sha256:...`; the tag remains provenance for
humans. A tag can move, but a digest cannot.

The snapshot CronJob deliberately uses the same immutable operations image as
the migration Job. It only calls the protected internal snapshot endpoint; it
does not receive database credentials. See
[`helm/financial-control-investment-snapshots/README.md`](../helm/financial-control-investment-snapshots/README.md).

## Production migration compatibility rule

Web runs in namespace `app`; migration and its backup PVC run in
`postgresql`. Those are separate Argo Applications because Kubernetes Secrets
and PVCs are namespace-local.

For automatic delivery, every normal database migration must be
**backward-compatible**:

- Adding a table, nullable column, index or new data is allowed.
- Removing/renaming a column, tightening a constraint or changing a stored
  meaning requires an explicit two-step release: first an additive migration
  and compatible application code; later, after the old code is gone, a
  cleanup migration.

This is the expand/contract pattern. It keeps the old Web version healthy even
if it is temporarily running while the migration Application is finishing.
Every migration sync still makes and validates a pre-migration backup first.

The migration chart also maintains a persistent release-marker ConfigMap. Its
contents include the promoted migration image digest. This makes each CI image
promotion a visible GitOps difference, so Argo CD runs the otherwise transient
hook Jobs automatically.

## Argo CD configuration required

In the `devops-helm` repository, enable automated sync for both production
Applications:

```yaml
syncPolicy:
  automated:
    enabled: true
    prune: false
    selfHeal: false
  syncOptions:
    - CreateNamespace=true
```

Keep `prune: false` while the application is maturing. For Web, `selfHeal`
may later be enabled. Keep it disabled for migration because hooks run on each
sync and would otherwise create unnecessary pre-migration backups.

## Recovery

If a release fails:

1. Do not edit the running Deployment manually.
2. Restore the previous image digest in the PRD values files through Git.
3. Argo CD reconciles that prior desired state.
4. If a database migration caused the failure, use the pre-migration dump from
   `node03` only after identifying the required recovery procedure.

The daily backup and the pre-migration backup documentation are in the Helm
chart READMEs.
