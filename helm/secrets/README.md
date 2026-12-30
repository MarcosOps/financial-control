# Sealed Secrets

The charts never contain a plaintext database password. Create two sealed
secrets from the same values: one in `postgresql` for PostgreSQL itself and one
in `app` for the migration Job and web application. Kubernetes Secrets cannot
be read across namespaces.

Run this on the Mac that has `kubectl` and `kubeseal` configured for `pik8s`.
It writes only encrypted YAML files to this directory; do not redirect the
plaintext command output to a file.

```bash
read -r -p "Database name [financial_control]: " POSTGRES_DB
POSTGRES_DB=${POSTGRES_DB:-financial_control}
read -r -p "Database user [financial_control]: " POSTGRES_USER
POSTGRES_USER=${POSTGRES_USER:-financial_control}
read -rs -p "Database password: " POSTGRES_PASSWORD
printf '\n'

for namespace in postgresql app; do
  secret_name=financial-control-$([ "$namespace" = postgresql ] && echo postgres || echo web)-secret
  kubectl -n "$namespace" create secret generic "$secret_name" \
    --from-literal=POSTGRES_DB="$POSTGRES_DB" \
    --from-literal=POSTGRES_USER="$POSTGRES_USER" \
    --from-literal=POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
    --dry-run=client -o yaml \
  | kubeseal --format yaml --namespace "$namespace" --name "$secret_name" \
  > "helm/secrets/${namespace}.sealedsecret.yaml"
done
unset POSTGRES_PASSWORD
```

Apply the sealed secrets before their consumers:

```bash
kubectl apply -f helm/secrets/postgresql.sealedsecret.yaml
kubectl apply -f helm/secrets/app.sealedsecret.yaml
```

## Development secrets

Development uses its own `dev` namespace and different secret names. Choose a
distinct Dev database name, user and password; do not reuse production
credentials.

```bash
read -r -p "Dev database name [financial_control_dev]: " POSTGRES_DB
POSTGRES_DB=${POSTGRES_DB:-financial_control_dev}
read -r -p "Dev database user [financial_control_dev]: " POSTGRES_USER
POSTGRES_USER=${POSTGRES_USER:-financial_control_dev}
read -rs -p "Dev database password: " POSTGRES_PASSWORD
printf '\n'

kubectl -n dev create secret generic financial-control-dev-postgres-secret \
  --from-literal=POSTGRES_DB="$POSTGRES_DB" \
  --from-literal=POSTGRES_USER="$POSTGRES_USER" \
  --from-literal=POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
  --dry-run=client -o yaml \
| kubeseal --format yaml \
  --controller-name sealed-secrets \
  --controller-namespace kube-system \
  --namespace dev \
  --name financial-control-dev-postgres-secret \
> helm/secrets/dev.postgres.sealedsecret.yaml

kubectl -n dev create secret generic financial-control-dev-web-secret \
  --from-literal=POSTGRES_DB="$POSTGRES_DB" \
  --from-literal=POSTGRES_USER="$POSTGRES_USER" \
  --from-literal=POSTGRES_PASSWORD="$POSTGRES_PASSWORD" \
  --dry-run=client -o yaml \
| kubeseal --format yaml \
  --controller-name sealed-secrets \
  --controller-namespace kube-system \
  --namespace dev \
  --name financial-control-dev-web-secret \
> helm/secrets/dev.web.sealedsecret.yaml

unset POSTGRES_PASSWORD
```

Apply only the encrypted Dev manifests:

```bash
kubectl apply -f helm/secrets/dev.postgres.sealedsecret.yaml
kubectl apply -f helm/secrets/dev.web.sealedsecret.yaml
```

## Investment snapshot token

The monthly investment-snapshot Job calls a protected internal Web endpoint.
It needs a token independent from PostgreSQL credentials. Create one Secret in
production `app` and another in `dev`; do not reuse the token across
environments.

Run from the repository on the Mac that has `kubectl` and `kubeseal` for
`pik8s`:

```bash
for namespace in app dev; do
  token="$(openssl rand -hex 32)"
  secret_name="financial-control-$([ "$namespace" = app ] && echo snapshot || echo dev-snapshot)-secret"
  output="helm/secrets/$([ "$namespace" = app ] && echo app || echo dev).snapshot.sealedsecret.yaml"

  kubectl -n "$namespace" create secret generic "$secret_name" \
    --from-literal=SNAPSHOT_JOB_TOKEN="$token" \
    --dry-run=client -o yaml \
  | kubeseal --format yaml \
      --controller-name sealed-secrets \
      --controller-namespace kube-system \
      --namespace "$namespace" \
      --name "$secret_name" \
  > "$output"
done
unset token
```

Apply the encrypted manifests before deploying the Web chart or the snapshot
chart:

```bash
kubectl apply -f helm/secrets/app.snapshot.sealedsecret.yaml
kubectl apply -f helm/secrets/dev.snapshot.sealedsecret.yaml
```

Expected Secrets:

| Namespace | Secret |
| --- | --- |
| `app` | `financial-control-snapshot-secret` |
| `dev` | `financial-control-dev-snapshot-secret` |

The token is injected only into the Web Deployment and its matching CronJob.
It is never written into Helm values, Job logs, or application responses.
