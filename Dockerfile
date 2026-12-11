FROM node:22-bookworm-slim AS builder

ENV CI=true
ENV PNPM_HOME=/pnpm
ENV PATH=/pnpm:$PATH
ENV NODE_OPTIONS=--max-old-space-size=8192

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates openssl \
    && rm -rf /var/lib/apt/lists/* \
    && corepack enable

WORKDIR /app
COPY . .

RUN pnpm install --frozen-lockfile

ENV DATABASE_URL=mysql://stem86:stem86@127.0.0.1:3306/stem86

RUN pnpm -F @stem86/api run db:generate:mysql \
    && pnpm -F @stem86/api run build \
    && pnpm build:home \
    && pnpm -F @stem86/teacher-web run build \
    && pnpm -F @stem86/student-web run build \
    && pnpm run build --filter=@vben/web-antd \
    && pnpm -F @stem86/scratch-editor run build \
    && pnpm -F @stem86/python-editor run build \
    && pnpm -F @stem86/cpp-editor run build

RUN pnpm --filter @stem86/api deploy --prod /opt/stem86/api \
    && cd /opt/stem86/api \
    && ./node_modules/.bin/prisma generate --schema=prisma/schema.mysql.prisma \
    && install -d /opt/stem86/scratch-assets \
    && cp -a /app/apps/scratch-editor/node_modules/@scratch/scratch-gui/src/lib/default-project/. /opt/stem86/scratch-assets/

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production
ENV TZ=Asia/Shanghai

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      nginx \
      supervisor \
      tzdata \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --create-home --shell /usr/sbin/nologin stem86

WORKDIR /app

COPY --from=builder /opt/stem86/api ./
COPY --from=builder /opt/stem86/scratch-assets/ ./prisma/scratch-assets/

COPY --from=builder /app/apps/home-web/dist/ /usr/share/nginx/html/
COPY --from=builder /app/apps/teacher-web/dist/ /usr/share/nginx/html/teacher/
COPY --from=builder /app/apps/student-web/dist/ /usr/share/nginx/html/student/
COPY --from=builder /app/apps/web-antd/dist/ /usr/share/nginx/html/admin/
COPY --from=builder /app/apps/scratch-editor/dist/ /usr/share/nginx/html/scratch/
COPY --from=builder /app/apps/python-editor/dist/ /usr/share/nginx/html/python/
COPY --from=builder /app/apps/cpp-editor/dist/ /usr/share/nginx/html/cpp/

COPY deploy/docker/nginx.conf /etc/nginx/nginx.conf
COPY deploy/docker/supervisord.conf /etc/supervisor/conf.d/stem86.conf
COPY deploy/docker/entrypoint.sh /usr/local/bin/stem86-entrypoint

RUN chmod 755 /usr/local/bin/stem86-entrypoint \
    && install -d -o stem86 -g stem86 /var/lib/stem86/uploads \
    && install -d -o www-data -g www-data /var/lib/nginx \
    && rm -f /etc/nginx/sites-enabled/default

EXPOSE 18080
VOLUME ["/var/lib/stem86/uploads"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:18080/api/v1/health || exit 1

ENTRYPOINT ["/usr/local/bin/stem86-entrypoint"]
CMD ["serve"]
