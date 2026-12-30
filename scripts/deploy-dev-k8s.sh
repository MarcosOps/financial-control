#!/usr/bin/env bash
# Manual deployment for the isolated Financial Control development environment.
#
# It deliberately operates only on resources whose names end in "-dev". It
# never deploys, migrates, restarts, backs up, or deletes production resources.

set -euo pipefail

readonly SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
readonly HELM_DIR="${PROJECT_DIR}/helm"
readonly DEV_VALUES_DIR="${HELM_DIR}/environments/dev"

# Dev has its own namespace. Production remains in the existing "app" and
# "postgresql" namespaces and this script never addresses either of them.
readonly DEV_NAMESPACE="${DEV_NAMESPACE:-dev}"
readonly IMAGE_TAG="${IMAGE_TAG:-dev}"
readonly INGRESS_IP="${INGRESS_IP:-192.168.8.240}"
readonly DEV_HOST="${DEV_HOST:-financial-control-dev.casa}"
readonly HEALTH_CHECK_ATTEMPTS="${HEALTH_CHECK_ATTEMPTS:-12}"
readonly HEALTH_CHECK_DELAY_SECONDS="${HEALTH_CHECK_DELAY_SECONDS:-5}"

mode="full"
if [[ "${1:-}" == "--bootstrap" ]]; then
  mode="bootstrap"
elif [[ -n "${1:-}" ]]; then
  echo "Usage: $0 [--bootstrap]" >&2
  exit 2
fi

# Use two Docker Hub repositories because the web and migration images have
# distinct commands and targets in the Containerfile. A caller can override
# either full image name, but normal use needs only DOCKER_REPO.
if [[ "${mode}" == "full" ]]; then
  : "${DOCKER_REPO:?Set DOCKER_REPO to your Docker Hub namespace, for example marcosfeitoza}"
  readonly FINANCIAL_CONTROL_WEB_IMAGE="${FINANCIAL_CONTROL_WEB_IMAGE:-docker.io/${DOCKER_REPO}/financial-control-web}"
  readonly FINANCIAL_CONTROL_MIGRATE_IMAGE="${FINANCIAL_CONTROL_MIGRATE_IMAGE:-docker.io/${DOCKER_REPO}/financial-control-migrate}"
fi

require_command() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "Required command is not available: $1" >&2
    exit 1
  fi
}

check_secret() {
  local namespace="$1" secret_name="$2"
  if ! kubectl -n "${namespace}" get secret "${secret_name}" >/dev/null 2>&1; then
    echo "Required development secret is missing: ${namespace}/${secret_name}" >&2
    echo "Create and apply the Dev SealedSecret before deploying." >&2
    exit 1
  fi
}

run_helm() {
  local release="$1" chart="$2" namespace="$3" environment_values="$4"
  shift 4
  helm upgrade --install "${release}" "${chart}" \
    --namespace "${namespace}" \
    --create-namespace \
    --values "${environment_values}" \
    "$@" \
    --wait \
    --timeout 5m
}

login_to_docker_hub() {
  # The credentials are also used to create the namespace-local Kubernetes
  # imagePullSecret. A local Podman session alone cannot authorize cluster
  # nodes to pull a private Docker Hub image.
  : "${DOCKER_USERNAME:?Set DOCKER_USERNAME to your Docker Hub username}"
  : "${DOCKER_PASSWORD:?Set DOCKER_PASSWORD to a Docker Hub access token}"
  printf '%s' "${DOCKER_PASSWORD}" | podman login docker.io \
    --username "${DOCKER_USERNAME}" \
    --password-stdin >/dev/null
}

for command in kubectl helm; do
  require_command "${command}"
done

if [[ "${mode}" == "full" ]]; then
  for command in npm podman curl; do
    require_command "${command}"
  done
fi

cd "${PROJECT_DIR}"

echo "==> Kubernetes context: $(kubectl config current-context)"
if ! kubectl get namespace "${DEV_NAMESPACE}" >/dev/null 2>&1; then
  echo "Development namespace is missing: ${DEV_NAMESPACE}" >&2
  echo "Apply helm/environments/dev/namespace.yaml before running this script." >&2
  exit 1
fi

check_secret "${DEV_NAMESPACE}" financial-control-dev-postgres-secret

echo "==> Applying isolated Dev PostgreSQL and backup schedule"
run_helm financial-control-dev-database \
  "${HELM_DIR}/financial-control-database" \
  "${DEV_NAMESPACE}" \
  "${DEV_VALUES_DIR}/database.values.yaml"
run_helm financial-control-dev-backup \
  "${HELM_DIR}/financial-control-backup" \
  "${DEV_NAMESPACE}" \
  "${DEV_VALUES_DIR}/backup.values.yaml"

if [[ "${mode}" == "bootstrap" ]]; then
  echo "Dev database bootstrap is ready. Restore the approved production dump"
  echo "into financial-control-dev-postgres-0, then run this script without --bootstrap."
  exit 0
fi

check_secret "${DEV_NAMESPACE}" financial-control-dev-web-secret
check_secret "${DEV_NAMESPACE}" financial-control-dev-snapshot-secret

echo "==> Authenticating with Docker Hub as an image publisher"
login_to_docker_hub

echo "==> Configuring Dev Kubernetes pull credentials for Docker Hub"
bash "${SCRIPT_DIR}/configure-registry-pull-secrets.sh" --dev

echo "==> Validating application before Dev image build"
npm run lint
npm run test
npm run build

echo "==> Building ARM64 Dev images"
podman build --platform linux/arm64 --target web \
  --tag "${FINANCIAL_CONTROL_WEB_IMAGE}:${IMAGE_TAG}" \
  --file Containerfile .
podman build --platform linux/arm64 --target migrate \
  --tag "${FINANCIAL_CONTROL_MIGRATE_IMAGE}:${IMAGE_TAG}" \
  --file Containerfile .

echo "==> Publishing mutable Dev images"
podman push "${FINANCIAL_CONTROL_WEB_IMAGE}:${IMAGE_TAG}"
podman push "${FINANCIAL_CONTROL_MIGRATE_IMAGE}:${IMAGE_TAG}"

# A Job with the same Kubernetes name cannot run twice. Removing only the old
# Dev migration Job lets Helm create a fresh one for every manual Dev deploy.
echo "==> Running Dev database migration"
kubectl -n "${DEV_NAMESPACE}" delete job financial-control-dev-migrate \
  --ignore-not-found --wait=true
helm upgrade --install financial-control-dev-migrate \
  "${HELM_DIR}/financial-control-migrate" \
  --namespace "${DEV_NAMESPACE}" \
  --create-namespace \
  --values "${DEV_VALUES_DIR}/migrate.values.yaml" \
  --set-string image.repository="${FINANCIAL_CONTROL_MIGRATE_IMAGE}" \
  --set-string image.tag="${IMAGE_TAG}" \
  --wait --wait-for-jobs --timeout 5m

echo "==> Applying Dev investment month-end snapshot schedule"
run_helm financial-control-dev-investment-snapshots \
  "${HELM_DIR}/financial-control-investment-snapshots" \
  "${DEV_NAMESPACE}" \
  "${DEV_VALUES_DIR}/investment-snapshots.values.yaml" \
  --set-string image.repository="${FINANCIAL_CONTROL_MIGRATE_IMAGE}" \
  --set-string image.tag="${IMAGE_TAG}"

echo "==> Deploying Dev web application"
helm upgrade --install financial-control-dev-web \
  "${HELM_DIR}/financial-control-web" \
  --namespace "${DEV_NAMESPACE}" \
  --create-namespace \
  --values "${DEV_VALUES_DIR}/web.values.yaml" \
  --set-string image.repository="${FINANCIAL_CONTROL_WEB_IMAGE}" \
  --set-string image.tag="${IMAGE_TAG}" \
  --wait --timeout 5m

# Development deliberately publishes a mutable :dev tag. Helm sees the same
# Deployment spec on consecutive runs, so it would not otherwise create a new
# Pod to pull the newly published image. This targets only the Dev deployment.
echo "==> Restarting Dev web pods to pull the published ${IMAGE_TAG} image"
kubectl -n "${DEV_NAMESPACE}" rollout restart deployment/financial-control-dev-web
kubectl -n "${DEV_NAMESPACE}" rollout status deployment/financial-control-dev-web --timeout=180s

echo "==> Checking Dev health through the ingress"
for attempt in $(seq 1 "${HEALTH_CHECK_ATTEMPTS}"); do
  if health_response="$(curl --fail --silent \
    --header "Host: ${DEV_HOST}" \
    "http://${INGRESS_IP}/api/health")"; then
    echo "${health_response}"
    echo
    echo "Dev deployment is ready: http://${DEV_HOST}"
    exit 0
  fi

  if [[ "${attempt}" -lt "${HEALTH_CHECK_ATTEMPTS}" ]]; then
    echo "Ingress health check is not ready yet (${attempt}/${HEALTH_CHECK_ATTEMPTS}); retrying in ${HEALTH_CHECK_DELAY_SECONDS}s..."
    sleep "${HEALTH_CHECK_DELAY_SECONDS}"
  fi
done

echo "Dev deployment completed, but the ingress health check did not succeed after $((HEALTH_CHECK_ATTEMPTS * HEALTH_CHECK_DELAY_SECONDS)) seconds." >&2
curl --fail --silent --show-error \
  --header "Host: ${DEV_HOST}" \
  "http://${INGRESS_IP}/api/health"
echo "Dev deployment is ready: http://${DEV_HOST}"
