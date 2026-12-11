# Single-image Docker deployment

The image contains both the NestJS API and the static frontends. MySQL stays outside the image and is configured through environment variables.

Requirements:

- Linux server with Docker Engine running
- Git, Bash and curl
- MySQL 8 reachable from the host at `127.0.0.1:3306`
- At least 5 GB free disk space for build cache and the image
- A user allowed to run `docker` commands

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

# The first run creates /opt/stem86/stem86.env and exits.
bash ./scripts/deploy/docker-deploy.sh

sudo nano /opt/stem86/stem86.env
sudo chmod 600 /opt/stem86/stem86.env

# Run again after filling DATABASE_URL, JWT_SECRET and SEED_DEMO.
bash ./scripts/deploy/docker-deploy.sh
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
```

`SEED_DEMO=true` should only remain enabled for the first demo initialization. After the accounts have been created, change it to `false`.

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
docker volume create stem86-uploads

docker run --rm \
  --network host \
  --env-file /opt/stem86/stem86.env \
  --mount source=stem86-uploads,target=/var/lib/stem86/uploads \
  -e SEED_DEMO=true \
  stem86:latest init
```

`SEED_DEMO=true` creates the demo accounts. Omit it when demo data is not wanted.

## Start

The deployment script performs these steps automatically. The equivalent manual command is:

```bash
docker run -d \
  --name stem86 \
  --restart unless-stopped \
  --network host \
  --env-file /opt/stem86/stem86.env \
  --mount source=stem86-uploads,target=/var/lib/stem86/uploads \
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
bash ./scripts/deploy/docker-deploy.sh --no-pull
```

Database schema changes are not applied automatically during normal startup. The deployment script runs the one-shot `init` container unless `--no-init` is specified.

The fixed OTP mode is intentionally insecure and must not be used for real user data or a public production administrator.
