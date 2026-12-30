#!/usr/bin/env bash
# Updates only immutable PRD image references, commits the promotion and pushes
# it to main. Argo CD remains responsible for applying Git to the cluster.

set -euo pipefail

readonly SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
readonly PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
readonly PRD_VALUES_DIR="${PROJECT_DIR}/helm/environments/prd"

usage() {
  cat <<'EOF'
Usage:
  ./scripts/promote-prd-images.sh \
    --source-revision <40-character-main-SHA> \
    --tag <immutable-tag> \
    --web-repository <repository> \
    --web-digest <sha256:digest> \
    --migrate-repository <repository> \
    --migrate-digest <sha256:digest>

Required environment:
  GH_TOKEN or GITHUB_TOKEN
                Fine-grained GitHub token with Contents read/write access to
                MarcosOps/financial-control. It is used only for git push.
EOF
}

source_revision=""
release_tag=""
web_repository=""
web_digest=""
migrate_repository=""
migrate_digest=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --source-revision) source_revision="${2:-}"; shift 2 ;;
    --tag) release_tag="${2:-}"; shift 2 ;;
    --web-repository) web_repository="${2:-}"; shift 2 ;;
    --web-digest) web_digest="${2:-}"; shift 2 ;;
    --migrate-repository) migrate_repository="${2:-}"; shift 2 ;;
    --migrate-digest) migrate_digest="${2:-}"; shift 2 ;;
    --help|-h) usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

for required_value in source_revision release_tag web_repository web_digest migrate_repository migrate_digest; do
  if [[ -z "${!required_value}" ]]; then
    echo "Missing required value: ${required_value}" >&2
    usage >&2
    exit 2
  fi
done

if [[ ! "${source_revision}" =~ ^[0-9a-f]{40}$ ]]; then
  echo "source revision must be a 40-character Git SHA" >&2
  exit 2
fi

for digest in "${web_digest}" "${migrate_digest}"; do
  if [[ ! "${digest}" =~ ^sha256:[0-9a-f]{64}$ ]]; then
    echo "Invalid OCI image digest: ${digest}" >&2
    exit 2
  fi
done

github_token="${GH_TOKEN:-${GITHUB_TOKEN:-}}"
: "${github_token:?Set GH_TOKEN or GITHUB_TOKEN to a GitHub fine-grained token with Contents read/write permission}"

command -v git >/dev/null 2>&1 || { echo "Required command is not available: git" >&2; exit 1; }
command -v node >/dev/null 2>&1 || { echo "Required command is not available: node" >&2; exit 1; }

cd "${PROJECT_DIR}"
git fetch origin main

if [[ "$(git rev-parse origin/main)" != "${source_revision}" ]]; then
  echo "main changed after this pipeline started; refusing to promote a stale revision." >&2
  exit 1
fi

update_image_values() {
  local file_path="$1" repository="$2" tag="$3" digest="$4"
  node - "${file_path}" "${repository}" "${tag}" "${digest}" <<'NODE'
const fs = require("fs");
const [filePath, repository, tag, digest] = process.argv.slice(2);
const source = fs.readFileSync(filePath, "utf8");
const blockMatch = source.match(/^image:\n((?:^[ \t]+.*(?:\n|$))*)/m);

if (!blockMatch) {
  throw new Error(`Primary image block was not found in ${filePath}`);
}

let imageBlock = blockMatch[0];
const updates = [
  [/^(\s+repository:\s*).*$/m, `$1${repository}`],
  [/^(\s+tag:\s*).*$/m, `$1${tag}`],
  [/^(\s+digest:\s*).*$/m, `$1${digest}`],
];

for (const [pattern, replacement] of updates) {
  if (!pattern.test(imageBlock)) {
    throw new Error(`Expected image value is missing in ${filePath}`);
  }
  imageBlock = imageBlock.replace(pattern, replacement);
}

fs.writeFileSync(filePath, source.replace(blockMatch[0], imageBlock));
NODE
}

update_image_values "${PRD_VALUES_DIR}/web.values.yaml" \
  "${web_repository}" "${release_tag}" "${web_digest}"
update_image_values "${PRD_VALUES_DIR}/migrate.values.yaml" \
  "${migrate_repository}" "${release_tag}" "${migrate_digest}"
update_image_values "${PRD_VALUES_DIR}/investment-snapshots.values.yaml" \
  "${migrate_repository}" "${release_tag}" "${migrate_digest}"

git diff --check

if git diff --quiet -- "${PRD_VALUES_DIR}/web.values.yaml" "${PRD_VALUES_DIR}/migrate.values.yaml" "${PRD_VALUES_DIR}/investment-snapshots.values.yaml"; then
  echo "PRD image references already match the requested immutable digests."
  exit 0
fi

git config user.name "financial-control-ci"
git config user.email "financial-control-ci@users.noreply.github.com"
git add "${PRD_VALUES_DIR}/web.values.yaml" "${PRD_VALUES_DIR}/migrate.values.yaml" "${PRD_VALUES_DIR}/investment-snapshots.values.yaml"
git commit -m "chore(release): promote images ${release_tag} [skip ci]"

repository_slug="${GITHUB_REPOSITORY:-${CIRCLE_PROJECT_USERNAME:-MarcosOps}/${CIRCLE_PROJECT_REPONAME:-financial-control}}"
git remote set-url origin "https://x-access-token:${github_token}@github.com/${repository_slug}.git"
git push origin HEAD:main
