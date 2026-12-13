#!/usr/bin/env bash
set -Eeuo pipefail

env_file="${STEM86_ENV_FILE:-/opt/stem86/stem86.env}"
backup_dir="${STEM86_BACKUP_DIR:-/var/backups/stem86}"
retention_days="${STEM86_BACKUP_RETENTION_DAYS:-14}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"

if [[ "$backup_dir" != /* || "$backup_dir" == "/" ]]; then
  echo "STEM86_BACKUP_DIR must be an absolute directory below /." >&2
  exit 1
fi
if [[ ! "$retention_days" =~ ^[0-9]+$ ]] || (( retention_days < 1 )); then
  echo "STEM86_BACKUP_RETENTION_DAYS must be a positive integer." >&2
  exit 1
fi
if [[ ! -f "$env_file" ]]; then
  echo "Environment file not found: $env_file" >&2
  exit 1
fi
if ! docker container inspect stem86-mysql >/dev/null 2>&1; then
  echo "The stem86-mysql container is not available." >&2
  exit 1
fi

read_env_value() {
  sed -n "s/^${1}=//p" "$env_file" | tail -n 1
}

upload_dir="$(read_env_value UPLOAD_DIR)"
upload_dir="${upload_dir:-/var/lib/stem86/uploads}"
if [[ "$upload_dir" != /* || "$upload_dir" == "/" ]]; then
  echo "UPLOAD_DIR must be an absolute directory below /." >&2
  exit 1
fi

install -d -m 700 "$backup_dir"
umask 077
db_file="$backup_dir/stem86-db-$timestamp.sql.gz"
uploads_file="$backup_dir/stem86-uploads-$timestamp.tar.gz"
db_tmp="$backup_dir/.stem86-db-$timestamp.tmp"
uploads_tmp="$backup_dir/.stem86-uploads-$timestamp.tmp"

cleanup() {
  rm -f "$db_tmp" "$uploads_tmp"
}
trap cleanup EXIT

echo "Backing up MySQL..."
docker exec stem86-mysql sh -c \
  'MYSQL_PWD="$MYSQL_PASSWORD" exec mysqldump \
    --single-transaction \
    --quick \
    --routines \
    --events \
    --triggers \
    --set-gtid-purged=OFF \
    -h 127.0.0.1 \
    -u "$MYSQL_USER" \
    "$MYSQL_DATABASE"' \
  | gzip -c >"$db_tmp"
gzip -t "$db_tmp"
mv "$db_tmp" "$db_file"

if [[ -d "$upload_dir" ]]; then
  echo "Backing up uploads..."
  tar -C "$(dirname "$upload_dir")" -czf "$uploads_tmp" "$(basename "$upload_dir")"
  tar -tzf "$uploads_tmp" >/dev/null
  mv "$uploads_tmp" "$uploads_file"
else
  echo "Upload directory does not exist; skipping upload backup: $upload_dir" >&2
  uploads_file=""
fi

sha256sum "$db_file" >"$db_file.sha256"
if [[ -n "$uploads_file" ]]; then
  sha256sum "$uploads_file" >"$uploads_file.sha256"
fi

find "$backup_dir" -maxdepth 1 -type f \
  \( -name 'stem86-db-*.sql.gz' -o -name 'stem86-db-*.sql.gz.sha256' \
  -o -name 'stem86-uploads-*.tar.gz' -o -name 'stem86-uploads-*.tar.gz.sha256' \) \
  -mtime "+$retention_days" -delete

echo "Backup completed:"
echo "  $db_file"
if [[ -n "$uploads_file" ]]; then
  echo "  $uploads_file"
fi
