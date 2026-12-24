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
