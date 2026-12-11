#!/bin/sh
set -eu

install -d -o stem86 -g stem86 /var/lib/stem86/uploads

case "${1:-serve}" in
  init)
    cd /app/apps/api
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
