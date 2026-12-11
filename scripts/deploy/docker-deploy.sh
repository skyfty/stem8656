#!/usr/bin/env bash
set -Eeuo pipefail

app_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
env_file="${STEM86_ENV_FILE:-/opt/stem86/stem86.env}"
container_name="${STEM86_CONTAINER:-stem86}"
image_name="${STEM86_IMAGE:-stem86}"
upload_volume="${STEM86_UPLOAD_VOLUME:-stem86-uploads}"
health_timeout="${STEM86_HEALTH_TIMEOUT:-120}"
auto_pull="${AUTO_PULL:-true}"
skip_db_init="${SKIP_DB_INIT:-false}"
no_cache=false

usage() {
  cat <<'EOF'
Usage: scripts/deploy/docker-deploy.sh [options]

Options:
  --no-pull      Do not pull the current Git branch before building.
  --no-init      Do not run the database schema initialization container.
  --no-cache     Build the Docker image without using the build cache.
  -h, --help     Show this help.

Environment:
  STEM86_ENV_FILE       Default: /opt/stem86/stem86.env
  STEM86_CONTAINER      Default: stem86
  STEM86_IMAGE          Default: stem86
  STEM86_UPLOAD_VOLUME  Default: stem86-uploads
  STEM86_HEALTH_TIMEOUT Default: 120 seconds
  AUTO_PULL             Default: true
  SKIP_DB_INIT          Default: false
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --no-pull)
      auto_pull=false
      ;;
    --no-init)
      skip_db_init=true
      ;;
    --no-cache)
      no_cache=true
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
  shift
done

for command in docker git curl; do
  if ! command -v "$command" >/dev/null 2>&1; then
    echo "Missing required command: $command" >&2
    exit 1
  fi
done

if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running or the current user cannot access the Docker daemon." >&2
  exit 1
fi

cd "$app_dir"

if [[ "$auto_pull" == "true" ]] \
  && git rev-parse --is-inside-work-tree >/dev/null 2>&1 \
  && git rev-parse --abbrev-ref --symbolic-full-name '@{u}' >/dev/null 2>&1; then
  echo "Pulling latest code..."
  git pull --ff-only
fi

if [[ ! -f "$env_file" ]]; then
  install -d -m 755 "$(dirname "$env_file")"
  install -m 600 deploy/docker/stem86.env.example "$env_file"
  cat >&2 <<EOF
Created the environment template:
  $env_file

Edit DATABASE_URL, JWT_SECRET and SEED_DEMO, then run this script again.
EOF
  exit 1
fi

if grep -Eq 'CHANGE_ME|REPLACE_WITH_' "$env_file"; then
  echo "Replace all CHANGE_ME / REPLACE_WITH_* placeholders in $env_file." >&2
  exit 1
fi

if ! grep -Eq '^JWT_SECRET=.{24,}$' "$env_file"; then
  echo "JWT_SECRET in $env_file is missing or too short." >&2
  exit 1
fi

if docker volume inspect "$upload_volume" >/dev/null 2>&1; then
  :
else
  docker volume create "$upload_volume" >/dev/null
fi

git_revision="$(git rev-parse --short HEAD 2>/dev/null || printf 'nogit')"
release_tag="$(date -u +%Y%m%dT%H%M%SZ)-${git_revision}"

previous_image=""
if docker container inspect "$container_name" >/dev/null 2>&1; then
  previous_image="$(docker inspect -f '{{.Image}}' "$container_name")"
  docker tag "$previous_image" "${image_name}:previous"
fi

build_args=(-t "${image_name}:${release_tag}" -t "${image_name}:latest")
if [[ "$no_cache" == "true" ]]; then
  build_args=(--no-cache "${build_args[@]}")
fi

echo "Building ${image_name}:${release_tag}..."
docker build "${build_args[@]}" .

if [[ "$skip_db_init" != "true" ]]; then
  echo "Applying the database schema..."
  docker run --rm \
    --network host \
    --env-file "$env_file" \
    --mount "source=${upload_volume},target=/var/lib/stem86/uploads" \
    "${image_name}:${release_tag}" init
fi

start_container() {
  local image="$1"
  docker run -d \
    --name "$container_name" \
    --restart unless-stopped \
    --network host \
    --env-file "$env_file" \
    --mount "source=${upload_volume},target=/var/lib/stem86/uploads" \
    "$image" >/dev/null
}

wait_until_healthy() {
  local deadline=$((SECONDS + health_timeout))
  local status
  while ((SECONDS < deadline)); do
    if ! docker container inspect "$container_name" >/dev/null 2>&1; then
      return 1
    fi
    status="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container_name")"
    case "$status" in
      healthy)
        return 0
        ;;
      exited | dead)
        return 1
        ;;
    esac
    sleep 2
  done
  return 1
}

if docker container inspect "$container_name" >/dev/null 2>&1; then
  docker stop "$container_name" >/dev/null
  docker rm "$container_name" >/dev/null
fi

echo "Starting ${container_name}..."
if start_container "${image_name}:${release_tag}" && wait_until_healthy; then
  echo "Deployment healthy: ${image_name}:${release_tag}"
  echo "Host Nginx upstream: http://127.0.0.1:18080"
  exit 0
fi

echo "New container did not become healthy. Recent logs:" >&2
docker logs --tail 120 "$container_name" >&2 || true
docker rm -f "$container_name" >/dev/null 2>&1 || true

if docker image inspect "${image_name}:previous" >/dev/null 2>&1; then
  echo "Rolling back to ${image_name}:previous..." >&2
  if start_container "${image_name}:previous" && wait_until_healthy; then
    echo "Rollback container is healthy. Deployment failed." >&2
  else
    echo "Rollback container also failed health checks." >&2
  fi
else
  echo "No previous image is available for rollback." >&2
fi

exit 1
