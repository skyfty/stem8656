#!/usr/bin/env bash
set -euo pipefail

stem86_source="${STEM86_SOURCE:-/opt/stem86/app}"
stem86_web_root="${STEM86_WEB_ROOT:-/var/www/stem86}"
stem86_release="${stem86_web_root}/releases/$(date -u +%Y%m%dT%H%M%SZ)"

if [[ ! -f "${stem86_source}/pnpm-workspace.yaml" ]]; then
  echo "STEM86 source not found: ${stem86_source}" >&2
  exit 1
fi

cd "${stem86_source}"

if [[ -r /etc/stem86/api.env ]]; then
  set -a
  # shellcheck disable=SC1091
  . /etc/stem86/api.env
  set +a
fi

pnpm install --frozen-lockfile
pnpm -F @stem86/api run db:generate:mysql
pnpm -F @stem86/api run build

pnpm build:home
pnpm -F @stem86/teacher-web run build
pnpm -F @stem86/student-web run build
pnpm run build --filter=@vben/web-antd
pnpm -F @stem86/scratch-editor run build
pnpm -F @stem86/python-editor run build
pnpm -F @stem86/cpp-editor run build

install -d \
  "${stem86_release}/home" \
  "${stem86_release}/teacher" \
  "${stem86_release}/student" \
  "${stem86_release}/admin" \
  "${stem86_release}/scratch" \
  "${stem86_release}/python" \
  "${stem86_release}/cpp"

cp -a apps/home-web/dist/. "${stem86_release}/home/"
cp -a apps/teacher-web/dist/. "${stem86_release}/teacher/"
cp -a apps/student-web/dist/. "${stem86_release}/student/"
cp -a apps/web-antd/dist/. "${stem86_release}/admin/"
cp -a apps/scratch-editor/dist/. "${stem86_release}/scratch/"
cp -a apps/python-editor/dist/. "${stem86_release}/python/"
cp -a apps/cpp-editor/dist/. "${stem86_release}/cpp/"

install -d "${stem86_web_root}"
ln -sfn "${stem86_release}" "${stem86_web_root}/current.next"
mv -Tf "${stem86_web_root}/current.next" "${stem86_web_root}/current"

echo "Published ${stem86_release}"
