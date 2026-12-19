#!/usr/bin/env bash
set -Eeuo pipefail

app_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
env_file="${STEM86_ENV_FILE:-/opt/stem86/stem86.env}"
container_name="${STEM86_CONTAINER:-stem86}"
image_name="${STEM86_IMAGE:-stem86}"
upload_container_dir="/var/lib/stem86/uploads"
health_timeout="${STEM86_HEALTH_TIMEOUT:-120}"
auto_pull="${AUTO_PULL:-true}"
skip_db_init="${SKIP_DB_INIT:-false}"
manage_judge0="${STEM86_MANAGE_JUDGE0:-false}"
judge0_env_file="${JUDGE0_ENV_FILE:-/opt/stem86/judge0.env}"
judge0_timeout="${STEM86_JUDGE0_TIMEOUT:-120}"
manage_mysql="${STEM86_MANAGE_MYSQL:-false}"
mysql_env_file="${STEM86_MYSQL_ENV_FILE:-/opt/stem86/mysql.env}"
production="${STEM86_PRODUCTION:-false}"
no_cache=false

usage() {
  cat <<'EOF'
Usage: scripts/deploy/docker-deploy.sh [options]

Options:
  --no-pull      Do not pull the current Git branch before building.
  --no-init      Do not run the database schema initialization container.
  --no-cache     Build the Docker image without using the build cache.
  --with-judge0  Start and validate the local Judge0 Compose stack.
  --without-judge0
                 Do not manage Judge0, even when STEM86_MANAGE_JUDGE0=true.
  --with-mysql   Start and validate the local MySQL Compose stack.
  --without-mysql
                 Do not manage MySQL, even when STEM86_MANAGE_MYSQL=true.
  --production   Require production authentication settings and safe resources.
  -h, --help     Show this help.

Environment:
  STEM86_ENV_FILE       Default: /opt/stem86/stem86.env
  STEM86_CONTAINER      Default: stem86
  STEM86_IMAGE          Default: stem86
  STEM86_HEALTH_TIMEOUT Default: 120 seconds
  AUTO_PULL             Default: true
  SKIP_DB_INIT          Default: false
  STEM86_MANAGE_JUDGE0  Default: false
  JUDGE0_ENV_FILE       Default: /opt/stem86/judge0.env
  STEM86_JUDGE0_TIMEOUT Default: 120 seconds
  STEM86_MANAGE_MYSQL   Default: false
  STEM86_MYSQL_ENV_FILE Default: /opt/stem86/mysql.env
  STEM86_PRODUCTION     Default: false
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
    --with-judge0)
      manage_judge0=true
      ;;
    --without-judge0)
      manage_judge0=false
      ;;
    --with-mysql)
      manage_mysql=true
      ;;
    --without-mysql)
      manage_mysql=false
      ;;
    --production)
      production=true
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

if [[ "$manage_judge0" == "true" || "$manage_mysql" == "true" ]] \
  && ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose v2 is required for managed database or Judge0 services." >&2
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
  if [[ "$manage_judge0" == "true" && ! -f "$judge0_env_file" ]]; then
    install -m 600 deploy/docker/judge0.env.example "$judge0_env_file"
  fi
  if [[ "$manage_mysql" == "true" && ! -f "$mysql_env_file" ]]; then
    install -m 600 deploy/docker/mysql.env.example "$mysql_env_file"
  fi
  cat >&2 <<EOF
Created the environment file:
  $env_file
EOF
  if [[ "$manage_mysql" == "true" ]]; then
    cat >&2 <<EOF
   Created the MySQL environment file:
      $mysql_env_file

Set the same MySQL user and password in both files. DATABASE_URL must point to
127.0.0.1:3306 and use the credentials from $mysql_env_file.
EOF
  fi
  if [[ "$manage_judge0" == "true" ]]; then
    cat >&2 <<EOF
   Created the Judge0 environment file:
      $judge0_env_file

Edit DATABASE_URL, JWT_SECRET, SEED_CONTENT and the Judge0 passwords, then run
this script again with --with-judge0.
EOF
  else
    cat >&2 <<EOF

Edit DATABASE_URL, JWT_SECRET and SEED_CONTENT, then run this script again.
EOF
  fi
  exit 1
fi

if [[ "$manage_mysql" == "true" && ! -f "$mysql_env_file" ]]; then
  install -d -m 755 "$(dirname "$mysql_env_file")"
  install -m 600 deploy/docker/mysql.env.example "$mysql_env_file"
  cat >&2 <<EOF
Created the MySQL environment file:
  $mysql_env_file

Set the same MySQL user and password in both files. DATABASE_URL must point to
127.0.0.1:3306 and use the credentials from $mysql_env_file.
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

read_env_value() {
  sed -n "s/^${1}=//p" "$env_file" | tail -n 1
}

configured_upload_host_dir="$(read_env_value UPLOAD_DIR)"
upload_host_dir="${UPLOAD_DIR:-${configured_upload_host_dir:-/var/lib/stem86/uploads}}"

if [[ "$upload_host_dir" != /* ]]; then
  echo "UPLOAD_DIR in $env_file must be an absolute host directory." >&2
  exit 1
fi
if ! mkdir -p "$upload_host_dir"; then
  echo "Unable to create upload host directory: $upload_host_dir" >&2
  exit 1
fi
upload_mount_args=(
  --mount
  "type=bind,source=${upload_host_dir},target=${upload_container_dir}"
)
echo "Upload storage: ${upload_host_dir} -> ${upload_container_dir}"

judge0_compose() {
  docker compose \
    --project-directory "$app_dir" \
    --file "$app_dir/docker-compose.judge0.yml" \
    --env-file "$judge0_env_file" \
    "$@"
}

mysql_compose() {
  docker compose \
    --project-directory "$app_dir" \
    --project-name stem86-mysql \
    --file "$app_dir/docker-compose.mysql.yml" \
    --env-file "$mysql_env_file" \
    "$@"
}

run_production_checks() {
  if ! grep -Eq '^DEV_AUTH=false$' "$env_file"; then
    echo "Production requires DEV_AUTH=false in $env_file." >&2
    exit 1
  fi
  if ! grep -Eq '^SMS_WEBHOOK_URL=https?://' "$env_file"; then
    echo "Production requires a real SMS_WEBHOOK_URL in $env_file." >&2
    exit 1
  fi

  local memory_kb free_disk_mb
  memory_kb="$(awk '/MemTotal:/ { print $2 }' /proc/meminfo)"
  if [[ -n "$memory_kb" ]] && (( memory_kb < 6 * 1024 * 1024 )); then
    echo "At least 6 GB RAM is required for the application and local Judge0." >&2
    exit 1
  fi

  free_disk_mb="$(df -Pm / | awk 'NR == 2 { print $4 }')"
  if [[ -n "$free_disk_mb" ]] && (( free_disk_mb < 40 * 1024 )); then
    echo "At least 40 GB free disk space is required on /." >&2
    exit 1
  fi
  if [[ -n "$free_disk_mb" ]] && (( free_disk_mb < 80 * 1024 )); then
    echo "Warning: less than 80 GB disk space is free; prune Docker build cache regularly." >&2
  fi
  if grep -Eq '^SEED_CONTENT(_REPLACE)?=true$' "$env_file"; then
    echo "Warning: content initialization is enabled. Disable it after setup." >&2
  fi
}

verify_judge0_port() {
  local container_id
  local port_binding

  container_id="$(judge0_compose ps -q judge0)"
  if [[ -z "$container_id" ]]; then
    echo "Judge0 API container was not created." >&2
    return 1
  fi

  port_binding="$(docker port "$container_id" 2358/tcp 2>/dev/null || true)"
  if [[ "$port_binding" == *"127.0.0.1:2358"* ]]; then
    return 0
  fi

  echo "Judge0 port mapping is missing; recreating the API container..." >&2
  judge0_compose up -d --force-recreate --wait judge0

  container_id="$(judge0_compose ps -q judge0)"
  port_binding="$(docker port "$container_id" 2358/tcp 2>/dev/null || true)"
  if [[ "$port_binding" == *"127.0.0.1:2358"* ]]; then
    return 0
  fi

  echo "Judge0 is running but is not published on 127.0.0.1:2358." >&2
  echo "Ensure docker-compose.judge0.yml contains:" >&2
  echo '  ports:' >&2
  echo '    - "127.0.0.1:2358:2358"' >&2
  docker inspect \
    -f 'status={{.State.Status}} network={{.HostConfig.NetworkMode}} ports={{json .NetworkSettings.Ports}}' \
    "$container_id" >&2 || true
  return 1
}

ensure_judge0_network() {
  local network_name="stem8656_judge0"
  local network_internal

  if ! docker network inspect "$network_name" >/dev/null 2>&1; then
    return 0
  fi

  network_internal="$(
    docker network inspect -f '{{.Internal}}' "$network_name"
  )"
  if [[ "$network_internal" != "true" ]]; then
    return 0
  fi

  echo "Recreating the legacy internal Judge0 network..."
  judge0_compose down --remove-orphans
  if docker network inspect "$network_name" >/dev/null 2>&1; then
    docker network rm "$network_name" >/dev/null
  fi
}

ensure_judge0() {
  local cgroup_type

  if [[ ! -f "$judge0_env_file" ]]; then
    install -d -m 755 "$(dirname "$judge0_env_file")"
    install -m 600 deploy/docker/judge0.env.example "$judge0_env_file"
    cat >&2 <<EOF
Created the Judge0 environment template:
  $judge0_env_file

Set JUDGE0_POSTGRES_PASSWORD and JUDGE0_REDIS_PASSWORD, then run this script again.
EOF
    return 1
  fi

  cgroup_type="$(stat -fc %T /sys/fs/cgroup 2>/dev/null || true)"
  if [[ "$cgroup_type" == "cgroup2fs" ]]; then
    echo "Judge0 1.13.1 requires a cgroup v1 host, but this host uses cgroup v2." >&2
    echo "Add systemd.unified_cgroup_hierarchy=0 to GRUB, run update-grub, and reboot." >&2
    return 1
  fi

  if grep -Eq 'CHANGE_ME' "$judge0_env_file"; then
    echo "Replace all CHANGE_ME placeholders in $judge0_env_file." >&2
    return 1
  fi

  if ! grep -Eq '^JUDGE0_URL=http://(127\.0\.0\.1|localhost):2358/?$' "$env_file"; then
    echo "When using --with-judge0, set JUDGE0_URL=http://127.0.0.1:2358 in $env_file." >&2
    return 1
  fi

  if ! grep -Fq '"127.0.0.1:2358:2358"' "$app_dir/docker-compose.judge0.yml"; then
    echo "The Judge0 Compose file does not publish 127.0.0.1:2358." >&2
    return 1
  fi

  if grep -Eq '^[[:space:]]+internal:[[:space:]]+true[[:space:]]*$' "$app_dir/docker-compose.judge0.yml"; then
    echo "The Judge0 network must not be internal; Docker will not publish its host port." >&2
    return 1
  fi

  ensure_judge0_network

  echo "Starting local Judge0 services..."
  judge0_compose up -d --wait judge0-db judge0-redis
  judge0_compose up -d --wait judge0 judge0-worker
  verify_judge0_port

  local deadline=$((SECONDS + judge0_timeout))
  while ((SECONDS < deadline)); do
    if curl -fsS --max-time 3 http://127.0.0.1:2358/about >/dev/null 2>&1; then
      break
    fi
    sleep 2
  done

  if ! curl -fsS --max-time 3 http://127.0.0.1:2358/about >/dev/null 2>&1; then
    echo "Judge0 did not become ready within ${judge0_timeout} seconds." >&2
    judge0_compose ps >&2 || true
    judge0_compose logs --tail=120 judge0 judge0-worker >&2 || true
    return 1
  fi

  local smoke_response
  if ! smoke_response="$(
    curl -fsS --max-time 60 \
      -X POST 'http://127.0.0.1:2358/submissions?base64_encoded=false&wait=true' \
      -H 'Content-Type: application/json' \
      --data '{"language_id":71,"source_code":"print(1)","stdin":""}'
  )"; then
    echo "Judge0 rejected its test submission request." >&2
    judge0_compose ps >&2 || true
    judge0_compose logs --tail=120 judge0 judge0-worker >&2 || true
    return 1
  fi
  if ! grep -Eq '"description"[[:space:]]*:[[:space:]]*"Accepted"' <<<"$smoke_response"; then
    echo "Judge0 API is running, but its execution worker did not accept a test submission:" >&2
    printf '%s\n' "$smoke_response" >&2
    judge0_compose ps >&2 || true
    judge0_compose logs --tail=120 judge0 judge0-worker >&2 || true
    return 1
  fi

  echo "Judge0 is ready at http://127.0.0.1:2358 and its worker accepted a test submission."
}

ensure_mysql() {
  if grep -Eq 'CHANGE_ME|REPLACE_WITH_' "$mysql_env_file"; then
    echo "Replace all CHANGE_ME placeholders in $mysql_env_file." >&2
    return 1
  fi

  echo "Starting local MySQL..."
  mysql_compose up -d --wait mysql

  local container_id port_binding
  container_id="$(mysql_compose ps -q mysql)"
  if [[ -z "$container_id" ]]; then
    echo "MySQL container was not created." >&2
    return 1
  fi
  port_binding="$(docker port "$container_id" 3306/tcp 2>/dev/null || true)"
  if [[ "$port_binding" != *"127.0.0.1:"* ]]; then
    echo "MySQL is not published on 127.0.0.1:3306." >&2
    mysql_compose logs --tail=120 mysql >&2 || true
    return 1
  fi
  if ! docker exec "$container_id" sh -c \
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqladmin ping -h 127.0.0.1 -u root --silent' \
    >/dev/null; then
    echo "MySQL did not pass its health check." >&2
    mysql_compose logs --tail=120 mysql >&2 || true
    return 1
  fi
  echo "MySQL is ready at 127.0.0.1:3306."
}

if [[ "$production" == "true" ]]; then
  run_production_checks
fi

if [[ "$manage_mysql" == "true" ]]; then
  ensure_mysql
fi

if [[ "$manage_judge0" == "true" ]]; then
  ensure_judge0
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
    -e "UPLOAD_DIR=${upload_container_dir}" \
    "${upload_mount_args[@]}" \
    "${image_name}:${release_tag}" init
fi

start_container() {
  local image="$1"
  docker run -d \
    --name "$container_name" \
    --restart unless-stopped \
    --network host \
    --env-file "$env_file" \
    -e "UPLOAD_DIR=${upload_container_dir}" \
    "${upload_mount_args[@]}" \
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
