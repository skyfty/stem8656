#!/bin/sh
set -eu

upload_dir="${UPLOAD_DIR:-/var/lib/stem86/uploads}"
if [ "${upload_dir#/}" = "$upload_dir" ]; then
  echo "UPLOAD_DIR must be an absolute container path: $upload_dir" >&2
  exit 1
fi
install -d -m 750 -o stem86 -g stem86 "$upload_dir"

case "${1:-serve}" in
  init)
    cd /app
    ./node_modules/.bin/prisma db push --schema=prisma/schema.mysql.prisma
    if [ "${SEED_DEMO:-false}" = "true" ]; then
      ./node_modules/.bin/tsx prisma/seed.ts
    fi
    ;;
  serve)
    exec /usr/bin/supervisord -c /etc/supervisor/conf.d/stem86.conf
    ;;
  *)
    exec "$@"
    ;;
esac
