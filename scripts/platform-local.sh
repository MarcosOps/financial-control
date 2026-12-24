#!/usr/bin/env bash
# Local multi-service lifecycle for Personal Finance.
# Add services to config/local-services.tsv instead of copying this script.

set -euo pipefail

readonly SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
readonly SERVICE_REGISTRY="${PROJECT_DIR}/config/local-services.tsv"
readonly PLATFORM_NETWORK="personal-finance-local"

usage() {
  cat <<'EOF'
Usage: ./scripts/platform-local.sh <command> [service|all]

Commands:
  list                 Show registered services.
  build [service|all]  Build service images only.
  up [service|all]     Build then start, or replace, services. Default: all.
  down [service|all]   Stop services. Default: all. Volumes are preserved.
  restart [service|all] Stop, build and start services. Default: all.
  logs <service>       Follow logs from one service.
  status [service|all] Show container and health status. Default: all.

Examples:
  ./scripts/platform-local.sh up postgres
  ./scripts/platform-local.sh up
  ./scripts/platform-local.sh logs postgres

Add future services in config/local-services.tsv. Each service declares its
Containerfile, health type, optional environment file and optional data volume.
EOF
}

require_podman() {
  if ! command -v podman >/dev/null 2>&1; then
    echo "Podman is not installed. Install Podman Desktop first."
    exit 1
  fi

  if ! podman info >/dev/null 2>&1; then
    echo "Starting the Podman machine..."
    podman machine start
  fi

  if ! podman info >/dev/null 2>&1; then
    echo "Podman is unavailable. Run: podman machine start"
    exit 1
  fi
}

service_rows() {
  if [[ ! -f "${SERVICE_REGISTRY}" ]]; then
    echo "Service registry not found: ${SERVICE_REGISTRY}" >&2
    exit 1
  fi
  grep -vE '^[[:space:]]*(#|$)' "${SERVICE_REGISTRY}"
}

service_exists() {
  service_rows | awk -F'|' -v wanted="$1" '$1 == wanted { found = 1 } END { exit !found }'
}

selected_rows() {
  local target="$1"
  if [[ "${target}" == "all" ]]; then
    service_rows
    return
  fi
  if ! service_exists "${target}"; then
    echo "Unknown service: ${target}" >&2
    echo "Run './scripts/platform-local.sh list' to see registered services." >&2
    exit 2
  fi
  service_rows | awk -F'|' -v wanted="${target}" '$1 == wanted'
}

build_service() {
  local name="$1" context="$2" containerfile="$3" image="$4"
  echo "Building ${name} (${image})..."
  podman build \
    --tag "${image}" \
    --file "${PROJECT_DIR}/${containerfile}" \
    "${PROJECT_DIR}/${context}"
}

host_port_for() {
  local service_name="$1" default_port="$2" environment_name
  environment_name="$(printf '%s' "${service_name}" | tr '[:lower:]-' '[:upper:]_')_PORT"
  printf '%s\n' "${!environment_name:-${default_port}}"
}

ensure_environment_file() {
  local environment_file="$1"
  [[ -z "${environment_file}" ]] && return 0

  if [[ ! -f "${PROJECT_DIR}/${environment_file}" ]]; then
    local template="${PROJECT_DIR}/${environment_file}.example"
    echo "Missing ${environment_file}." >&2
    if [[ -f "${template}" ]]; then
      echo "Create it first: cp ${environment_file}.example ${environment_file}" >&2
      echo "Then set a local password before starting the service." >&2
    fi
    exit 1
  fi
}

ensure_volume() {
  local volume_mount="$1"
  [[ -z "${volume_mount}" ]] && return 0
  local volume_name="${volume_mount%%:*}"
  podman volume create "${volume_name}" >/dev/null 2>&1 || true
}

ensure_network() {
  podman network create "${PLATFORM_NETWORK}" >/dev/null 2>&1 || true
}

service_ready() {
  local health_type="$1" container_name="$2" host_port="$3" health_target="$4"
  case "${health_type}" in
    http)
      curl --fail --silent --show-error "http://127.0.0.1:${host_port}${health_target}" >/dev/null 2>&1
      ;;
    postgres)
      podman exec "${container_name}" sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"' >/dev/null 2>&1
      ;;
    none|"")
      podman container exists "${container_name}"
      ;;
    *)
      echo "Unsupported health type: ${health_type}" >&2
      return 1
      ;;
  esac
}

health_description() {
  local health_type="$1" host_port="$2" health_target="$3"
  if [[ "${health_type}" == "http" ]]; then
    printf 'http://localhost:%s%s' "${host_port}" "${health_target}"
  elif [[ "${health_type}" == "postgres" ]]; then
    printf 'PostgreSQL on localhost:%s' "${host_port}"
  else
    printf 'container state'
  fi
}

wait_for_health() {
  local name="$1" container_name="$2" host_port="$3" health_type="$4" health_target="$5"
  local attempt description
  description="$(health_description "${health_type}" "${host_port}" "${health_target}")"

  for attempt in $(seq 1 30); do
    if service_ready "${health_type}" "${container_name}" "${host_port}" "${health_target}"; then
      echo "${name} is ready: ${description}"
      return 0
    fi
    sleep 1
  done

  echo "${name} did not become healthy in 30 seconds. Recent logs:" >&2
  podman logs --tail 80 "${container_name}" || true
  return 1
}

start_service() {
  local name="$1" image="$2" container_name="$3" host_port="$4" container_port="$5" health_type="$6" health_target="$7" environment_file="$8" volume_mount="$9"
  ensure_environment_file "${environment_file}"
  ensure_volume "${volume_mount}"
  ensure_network

  local -a run_args=(--detach --replace --name "${container_name}" --network "${PLATFORM_NETWORK}" --publish "${host_port}:${container_port}")
  [[ -n "${environment_file}" ]] && run_args+=(--env-file "${PROJECT_DIR}/${environment_file}")
  [[ -n "${volume_mount}" ]] && run_args+=(--volume "${volume_mount}")

  echo "Starting ${name} on port ${host_port}..."
  podman run "${run_args[@]}" "${image}" >/dev/null
  wait_for_health "${name}" "${container_name}" "${host_port}" "${health_type}" "${health_target}"
}

stop_service() {
  local name="$1" container_name="$2"
  if podman container exists "${container_name}"; then
    echo "Stopping ${name}..."
    podman stop "${container_name}" >/dev/null
  else
    echo "${name}: no local container exists."
  fi
}

status_service() {
  local name="$1" container_name="$2" host_port="$3" health_type="$4" health_target="$5"
  local description
  description="$(health_description "${health_type}" "${host_port}" "${health_target}")"
  echo "${name}:"
  podman ps --all --filter "name=^${container_name}$" --format '  {{.Status}} ({{.Image}})' || true
  if service_ready "${health_type}" "${container_name}" "${host_port}" "${health_target}"; then
    echo "  health: OK (${description})"
  else
    echo "  health: unavailable (${description})"
  fi
}

run_for_selection() {
  local action="$1" target="$2"
  local name context containerfile image container_name host_port container_port health_type health_target environment_file volume_mount

  while IFS='|' read -r name context containerfile image container_name host_port container_port health_type health_target environment_file volume_mount; do
    host_port="$(host_port_for "${name}" "${host_port}")"
    case "${action}" in
      build) build_service "${name}" "${context}" "${containerfile}" "${image}" ;;
      up)
        build_service "${name}" "${context}" "${containerfile}" "${image}"
        start_service "${name}" "${image}" "${container_name}" "${host_port}" "${container_port}" "${health_type}" "${health_target}" "${environment_file}" "${volume_mount}"
        ;;
      down) stop_service "${name}" "${container_name}" ;;
      status) status_service "${name}" "${container_name}" "${host_port}" "${health_type}" "${health_target}" ;;
    esac
  done < <(selected_rows "${target}")
}

command="${1:-up}"
target="${2:-all}"

case "${command}" in
  list)
    printf '%-18s %-28s %-9s %s\n' "SERVICE" "IMAGE" "PORT" "HEALTH"
    while IFS='|' read -r name _ _ image _ host_port _ health_type health_target _ _; do
      printf '%-18s %-28s %-9s %s\n' "${name}" "${image}" "${host_port}" "$(health_description "${health_type}" "${host_port}" "${health_target}")"
    done < <(service_rows)
    ;;
  build|up|down|status)
    require_podman
    run_for_selection "${command}" "${target}"
    ;;
  restart)
    require_podman
    run_for_selection down "${target}"
    run_for_selection up "${target}"
    ;;
  logs)
    if [[ "${target}" == "all" ]]; then
      echo "Choose one service for logs, for example: ./scripts/platform-local.sh logs postgres" >&2
      exit 2
    fi
    require_podman
    selected_rows "${target}" | while IFS='|' read -r _ _ _ _ container_name _ _ _ _ _ _; do
      podman logs --follow "${container_name}"
    done
    ;;
  --help|-h|help)
    usage
    ;;
  *)
    usage
    exit 2
    ;;
esac
