# Single-image Docker deployment

The image contains both the NestJS API and the static frontends. MySQL stays outside the image and is configured through environment variables.

## Recommended single-host production profile

For up to roughly 50 concurrent users with local Python/C++ judging, use one mainland-China Linux server with:

- 4 vCPU and at least 8 GB RAM
- 100 GB SSD or more; 120-180 GB is more comfortable for the image, build cache, MySQL, Judge0 databases and uploads
- 5 Mbps as an absolute minimum; 10-12 Mbps or a high peak-bandwidth allowance is preferable for the initial Scratch editor download
- Ubuntu 22.04 and Docker Compose v2

Do not size this deployment like a static website. It runs the application, Nginx, MySQL, Judge0's PostgreSQL/Redis/API/worker, and untrusted code execution on the host. Removing online video saves bandwidth and upload storage, but does not remove the CPU or memory needed by Judge0.

Reference configurations and first-year promotional prices from 2026-12-13:

| Provider | Configuration | Reference price |
| --- | --- | --- |
| Tencent Cloud Lighthouse | 4C8G, 180 GB SSD, 12 Mbps, 2 TB/month | Approximately RMB 880 for 15 months with an eligible first-order promotion |
| Alibaba Cloud light server | 4C8G, 70 GB ESSD, 200 Mbps shared peak, unmetered | Approximately RMB 1,159/year promotional; about RMB 2,244/year standard |
| JD Cloud light host | 4C8G, 180 GB SSD, 12 Mbps, 2 TB/month | Approximately RMB 239.58/month |

Promotions, renewal prices and regional inventory change frequently. Check the payment page before purchasing and confirm the next-year renewal price. A mainland-China server also requires an ICP filing for the domain.

The local MySQL Compose profile exists for this single-host layout:

```bash
cd /opt/stem86/app
sudo cp deploy/docker/mysql.env.example /opt/stem86/mysql.env
sudo cp deploy/docker/stem86.env.example /opt/stem86/stem86.env
sudo chmod 600 /opt/stem86/mysql.env /opt/stem86/stem86.env
sudo nano /opt/stem86/mysql.env
sudo nano /opt/stem86/stem86.env
```

Use the same MySQL user and password in both files. The application URL must look like:

```env
DATABASE_URL=mysql://stem86:THE_SAME_PASSWORD@127.0.0.1:3306/stem86
```

Generate URL-safe passwords with `openssl rand -hex 24`. Before the first deployment, set `DEV_AUTH=false` and configure an SMS gateway:

```env
DEV_AUTH=false
SMS_WEBHOOK_URL=https://your-sms-gateway.example/send-code
SMS_WEBHOOK_TOKEN=optional-bearer-token
SMS_WEBHOOK_TIMEOUT_MS=5000
```

The API sends `POST application/json` with this payload:

```json
{
  "phone": "13800000000",
  "code": "123456",
  "expiresInSeconds": 300,
  "purpose": "login"
}
```

The gateway must return a 2xx response after accepting the message. If `SMS_WEBHOOK_TOKEN` is set, it is sent as `Authorization: Bearer <token>`. Verification codes are generated with a cryptographic random source outside demo mode and are never returned by the API.

Deploy MySQL, Judge0 and the application together:

```bash
bash ./scripts/deploy/docker-deploy.sh \
  --with-mysql \
  --with-judge0 \
  --production
```

The production preflight rejects demo authentication, a missing SMS webhook, less than 6 GB RAM, and less than 40 GB free space on `/`.

For a new installation, set `SEED_CONTENT=true` and `CONTENT_ADMIN_PHONE` during initialization. Give the approved phone number for the initial platform administrator because the administrator signs in through the configured SMS service. Set `SEED_CONTENT=false` after initialization and redeploy. The production preflight warns while content initialization is enabled.

The complete [content library and upload operations guide](../../docs/content-library-operations.md) covers first initialization, full replacement, daily image and PDF uploads, teacher-only material, and content maintenance.

Replacing all existing teaching data is a separate operation. Read the content operations guide, run the backup first, and temporarily set `SEED_CONTENT_REPLACE=true` together with `CONTENT_REPLACE_CONFIRM=REPLACE_ALL_TEACHING_DATA`.

### Automatic backups

Install the provided systemd timer after the first successful deployment:

```bash
sudo install -m 755 scripts/deploy/backup-stem86.sh /opt/stem86/app/scripts/deploy/
sudo install -m 644 deploy/docker/stem86-backup.service /etc/systemd/system/
sudo install -m 644 deploy/docker/stem86-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now stem86-backup.timer
sudo systemctl start stem86-backup.service
```

Backups are written to `/var/backups/stem86` by default and retained for 14 days. Each dump is verified with `gzip -t`, uploads are checked with `tar -tzf`, and SHA-256 checksums are generated. Copy backups to object storage or another machine; a backup on the same cloud disk does not protect against disk or server loss.

Requirements:

- Linux server with Docker Engine running
- Git, Bash and curl
- MySQL 8 reachable from the host at `127.0.0.1:3306`
- At least 5 GB free disk space for build cache and the image
- A user allowed to run `docker` commands
- Permission to create the host upload directory

The optimized runtime image is approximately 1.1 GB when loaded. Build-only dependencies no longer enter the final image; only the compiled frontends, API production dependencies and database initialization tools remain.

The container uses Linux host networking so MySQL at `127.0.0.1:3306` remains reachable. Inside the host network namespace:

- Static site and API proxy: `127.0.0.1:18080`
- NestJS API: `127.0.0.1:18081`

Neither service is exposed on a public interface. The host Nginx terminates HTTPS and forwards to port `18080`.

Port `18081` avoids conflicts with other applications that already use `3000`.

## Automated deployment from Git

The repository includes a deployment script that performs the complete server workflow:

1. Pull the current Git branch when an upstream is configured.
2. Build a versioned image and update `stem86:latest`.
3. Apply the database schema with a one-shot initialization container.
4. Replace the running container.
5. Wait for the Docker health check.
6. Roll back to the previous image when the new container fails.

The server must run Linux and the command must be executed by a user with Docker permission.

```bash
sudo install -d -o "$USER" -g "$(id -gn)" /opt/stem86
git clone <REPOSITORY_URL> /opt/stem86/app
cd /opt/stem86/app

# The first run creates /opt/stem86/stem86.env and /opt/stem86/judge0.env
# when local Judge0 is requested.
bash ./scripts/deploy/docker-deploy.sh --with-judge0

sudo nano /opt/stem86/stem86.env
sudo chmod 600 /opt/stem86/stem86.env

sudo nano /opt/stem86/judge0.env
sudo chmod 600 /opt/stem86/judge0.env

# Run again after filling DATABASE_URL, JWT_SECRET, SEED_CONTENT and the Judge0
# database and Redis passwords.
bash ./scripts/deploy/docker-deploy.sh --with-judge0
```

Run it from any directory inside the repository:

```bash
cd /opt/stem86/app
bash ./scripts/deploy/docker-deploy.sh
```

Useful options:

```bash
bash ./scripts/deploy/docker-deploy.sh --no-pull
bash ./scripts/deploy/docker-deploy.sh --no-init
bash ./scripts/deploy/docker-deploy.sh --no-cache
bash ./scripts/deploy/docker-deploy.sh --with-judge0
```

### Upload storage

`UPLOAD_DIR` in `/opt/stem86/stem86.env` is the host directory where uploaded files are stored:

```env
UPLOAD_DIR=/www/wwwroot/stem.touchmagic.cn/uploads
```

The deployment script creates that host directory and automatically mounts it at the fixed container path `/var/lib/stem86/uploads` for both the initialization and application containers. The API always receives `UPLOAD_DIR=/var/lib/stem86/uploads` inside the container, so it does not need to know the host path.

Older deployments stored uploads in the `stem86-uploads` Docker volume. Before moving to the host directory, copy the existing volume contents into it:

```bash
upload_host=/www/wwwroot/stem.touchmagic.cn/uploads
sudo install -d -m 750 "$upload_host"

if sudo find "$upload_host" -mindepth 1 -print -quit | grep -q .; then
  sudo cp -a "$upload_host" "${upload_host}.backup-$(date -u +%Y%m%dT%H%M%SZ)"
fi

docker run --rm \
  --entrypoint /bin/sh \
  --mount source=stem86-uploads,target=/from:ro \
  --mount "type=bind,source=${upload_host},target=/to" \
  stem86:latest \
  -c 'cp -a /from/. /to/'
```

Keep the source volume until the application and existing files have been verified. Do not expose the upload directory directly through host Nginx; course resources must continue to use the signed API URLs.

`SEED_CONTENT=true` should only remain enabled for the initialization run. After the content and administrator have been created, change it back to `false`.

## Local Judge0

`--with-judge0` starts the local Judge0 Compose stack, waits for its health checks, and submits a short test program to verify the execution worker. The deployment continues only after that check succeeds. The local application environment must contain:

```env
JUDGE0_URL=http://127.0.0.1:2358
```

Judge0 1.13.1 and its bundled isolate sandbox require a cgroup v1 host. On Ubuntu 22.04 or newer, cgroup v2 is the default and must be disabled through the kernel command line before Judge0 can execute submissions:

```text
systemd.unified_cgroup_hierarchy=0
```

Add that option to `GRUB_CMDLINE_LINUX` in `/etc/default/grub`, run `sudo update-grub`, and reboot the server. Verify the host with:

```bash
stat -fc %T /sys/fs/cgroup
```

The deployment script refuses to manage Judge0 when this reports `cgroup2fs`. Without cgroup v1, Judge0 can accept requests but isolate fails with errors such as `Failed to create control group /sys/fs/cgroup/memory/box-*` and `/box/script.py: No such file or directory`.

The Judge0 stack has separate PostgreSQL, Redis, API server and worker services. All four services use `restart: unless-stopped`. Only the Judge0 API is published, and only on `127.0.0.1:2358`.

The Judge0 Compose network must remain a non-internal bridge network. Docker suppresses published ports on networks marked `internal: true`, which makes Judge0 reachable inside the container but not from the host. Restricting the port to `127.0.0.1` keeps it unavailable from the public network.

The deployment script verifies both the Compose port declaration and the created container's host port binding. It recreates the Judge0 API container once when a stale container has no binding, then fails with the container's network state if `2358` is still not published.

Because Docker does not always update an existing network when only its `internal` setting changes, the script also detects a legacy `stem8656_judge0` network with `Internal=true`, recreates the Judge0 containers, and removes that old network before starting the corrected stack. Named PostgreSQL and Redis data volumes are preserved.

The deployment script creates `/opt/stem86/judge0.env` on the first `--with-judge0` run and exits so the passwords can be configured:

```bash
sudo cp deploy/docker/judge0.env.example /opt/stem86/judge0.env
sudo nano /opt/stem86/judge0.env
sudo chmod 600 /opt/stem86/judge0.env
bash ./scripts/deploy/docker-deploy.sh --with-judge0
```

The `JUDGE0_POSTGRES_PASSWORD` must match the password used when the existing `judge0-db` volume was initialized. Previous project templates used `judge0`; keep that value for the first migration rather than deleting the volume.

Verify both the Judge0 API and execution worker:

```bash
curl -fsS http://127.0.0.1:2358/about
docker compose --env-file /opt/stem86/judge0.env \
  -f docker-compose.judge0.yml ps
docker compose --env-file /opt/stem86/judge0.env \
  -f docker-compose.judge0.yml logs --tail=100 judge0 judge0-worker
```

For an externally managed Judge0 instance, omit `--with-judge0` and set `JUDGE0_URL` and `JUDGE0_TOKEN` to that instance. For an externally managed MySQL server, omit `--with-mysql` and point `DATABASE_URL` to that server.

## Manual build

From the repository root:

```bash
docker build -t stem86:latest .
```

## Prepare MySQL

```sql
CREATE DATABASE stem86
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

CREATE USER 'stem86'@'127.0.0.1'
  IDENTIFIED BY 'REPLACE_WITH_A_STRONG_PASSWORD';

GRANT ALL PRIVILEGES ON stem86.* TO 'stem86'@'127.0.0.1';
FLUSH PRIVILEGES;
```

The automatic script creates `/opt/stem86/stem86.env` from `stem86.env.example`. It can also be created manually:

```bash
sudo install -d /opt/stem86
sudo cp deploy/docker/stem86.env.example /opt/stem86/stem86.env
sudo nano /opt/stem86/stem86.env
sudo chmod 600 /opt/stem86/stem86.env
```

## Initialize the database

Run once:

```bash
upload_host=/www/wwwroot/stem.touchmagic.cn/uploads
sudo install -d -m 750 "$upload_host"

docker run --rm \
  --network host \
  --env-file /opt/stem86/stem86.env \
  -e UPLOAD_DIR=/var/lib/stem86/uploads \
  --mount "type=bind,source=${upload_host},target=/var/lib/stem86/uploads" \
  -e SEED_CONTENT=true \
  -e CONTENT_ADMIN_PHONE=13xxxxxxxxx \
  stem86:latest init
```

`SEED_CONTENT=true` validates and imports the production course library. It creates only the configured platform administrator and organization owner; it does not create learner accounts, classes, attempts, submissions, or scores.

## Start

The deployment script performs these steps automatically. The equivalent manual command is:

```bash
upload_host=/www/wwwroot/stem.touchmagic.cn/uploads
sudo install -d -m 750 "$upload_host"

docker run -d \
  --name stem86 \
  --restart unless-stopped \
  --network host \
  --env-file /opt/stem86/stem86.env \
  -e UPLOAD_DIR=/var/lib/stem86/uploads \
  --mount "type=bind,source=${upload_host},target=/var/lib/stem86/uploads" \
  stem86:latest
```

Check logs and health:

```bash
docker logs -f stem86
curl -fsS http://127.0.0.1:18080/api/v1/health
```

## Host Nginx

Use `host-nginx.conf.example` as a template and preserve the existing certificate paths. The important rule is that the entire site is forwarded to:

```text
http://127.0.0.1:18080
```

Nginx checks the HTTP Host and forwarded protocol headers, while the container Nginx serves every application path:

- `/`
- `/teacher/`
- `/student/`
- `/admin/`
- `/scratch/`
- `/python/`
- `/cpp/`
- `/api/v1/`

After installing the host configuration:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## Update

The recommended update is:

```bash
cd /opt/stem86/app
git pull --ff-only
bash ./scripts/deploy/docker-deploy.sh \
  --no-pull \
  --with-mysql \
  --with-judge0 \
  --production
```

For an external Judge0 instance, use `bash ./scripts/deploy/docker-deploy.sh --no-pull --without-judge0` instead.

Database schema changes are not applied automatically during normal startup. The deployment script runs the one-shot `init` container unless `--no-init` is specified.

The fixed OTP mode is intentionally insecure and must not be used for real user data or a public production administrator. Use `DEV_AUTH=false` with the SMS webhook described above.
