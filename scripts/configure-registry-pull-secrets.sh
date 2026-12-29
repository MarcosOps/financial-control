#!/usr/bin/env bash
# Creates or updates the namespace-local Docker Hub credentials needed by
# Kubernetes nodes to pull Financial Control's private web image. The token is
# read only from the current environment and is never written to Git.

set -euo pipefail

readonly DOCKER_HUB_SERVER="https://index.docker.io/v1/"
readonly DEV_NAMESPACE="dev"
readonly DEV_SECRET="financial-control-dev-dockerhub"
readonly PRD_WEB_NAMESPACE="app"
readonly PRD_MIGRATE_NAMESPACE="postgresql"
readonly PRD_SECRET="financial-control-dockerhub"

usage() {
  cat <<'EOF'
Usage: ./scripts/configure-registry-pull-secrets.sh --dev|--prd|--all

Creates or updates Docker Hub imagePullSecrets from DOCKER_USERNAME and
DOCKER_PASSWORD. Use a Docker Hub access token for DOCKER_PASSWORD.

  --dev  Creates dev/financial-control-dev-dockerhub.
  --prd  Creates app/financial-control-dockerhub and
         postgresql/financial-control-dockerhub.
  --all  Configures both Dev and Production secrets.
EOF
}

if [[ $# -ne 1 ]]; then
  usage >&2
  exit 2
fi

case "$1" in
  --dev|--prd|--all) ;;
  *) usage >&2; exit 2 ;;
esac

command -v kubectl >/dev/null 2>&1 || {
  echo "Required command is not available: kubectl" >&2
  exit 1
}
command -v base64 >/dev/null 2>&1 || {
  echo "Required command is not available: base64" >&2
  exit 1
}

: "${DOCKER_USERNAME:?Set DOCKER_USERNAME to your Docker Hub username}"
: "${DOCKER_PASSWORD:?Set DOCKER_PASSWORD to a Docker Hub access token}"

create_or_update_secret() {
  local namespace="$1" secret_name="$2" auth temp_file
  auth="$(printf '%s:%s' "${DOCKER_USERNAME}" "${DOCKER_PASSWORD}" | base64 | tr -d '\n')"
  temp_file="$(mktemp)"
  chmod 600 "${temp_file}"
  printf '{"auths":{"%s":{"auth":"%s"}}}\n' \
    "${DOCKER_HUB_SERVER}" "${auth}" > "${temp_file}"

  kubectl -n "${namespace}" create secret generic "${secret_name}" \
    --type=kubernetes.io/dockerconfigjson \
    --from-file=.dockerconfigjson="${temp_file}" \
    --dry-run=client -o yaml | kubectl apply -f -
  rm -f "${temp_file}"
  echo "Docker Hub pull Secret configured: ${namespace}/${secret_name}"
}

case "$1" in
  --dev)
    create_or_update_secret "${DEV_NAMESPACE}" "${DEV_SECRET}"
    ;;
  --prd)
    create_or_update_secret "${PRD_WEB_NAMESPACE}" "${PRD_SECRET}"
    create_or_update_secret "${PRD_MIGRATE_NAMESPACE}" "${PRD_SECRET}"
    ;;
  --all)
    create_or_update_secret "${DEV_NAMESPACE}" "${DEV_SECRET}"
    create_or_update_secret "${PRD_WEB_NAMESPACE}" "${PRD_SECRET}"
    create_or_update_secret "${PRD_MIGRATE_NAMESPACE}" "${PRD_SECRET}"
    ;;
esac
