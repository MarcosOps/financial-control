#!/usr/bin/env bash
# Compatibility shortcut for the only current service.

set -euo pipefail

readonly SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

case "${1:-up}" in
  --help|-h|help)
    exec "${SCRIPT_DIR}/platform-local.sh" --help
    ;;
  *)
    exec "${SCRIPT_DIR}/platform-local.sh" "${1:-up}" forms
    ;;
esac
