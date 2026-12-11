# Single-image Docker deployment

The image contains both the NestJS API and the static frontends. MySQL stays
outside the image and is configured through environment variables.

The container uses Linux host networking so MySQL at `127.0.0.1:3306` remains
reachable. Inside the host network namespace:

- Static site and API proxy: `127.0.0.1:18080`
- NestJS API: `127.0.0.1:3000`

Neither service is exposed on a public interface. The host Nginx terminates
HTTPS and forwards to port `18080`.

## Build

From the repository root:

```bash
docker build -t stem86:latest .
```

Export and load the image without a registry:

```bash
docker save -o stem86-latest.tar stem86:latest
scp stem86-latest.tar root@SERVER:/tmp/

# On the server
docker load -i /tmp/stem86-latest.tar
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

Create `/opt/stem86/stem86.env` from `stem86.env.example`, replace the database
password and JWT secret, then protect it:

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

`SEED_DEMO=true` creates the demo accounts. Omit it when demo data is not
wanted.

## Start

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

Use `host-nginx.conf.example` as a template and preserve the existing
certificate paths. The important rule is that the entire site is forwarded to:

```text
http://127.0.0.1:18080
```

Nginx checks the HTTP Host and forwarded protocol headers, while the container
Nginx serves every application path:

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

Load the new image, then replace the container:

```bash
docker load -i /tmp/stem86-NEW.tar
docker stop stem86
docker rm stem86

docker run -d \
  --name stem86 \
  --restart unless-stopped \
  --network host \
  --env-file /opt/stem86/stem86.env \
  --mount source=stem86-uploads,target=/var/lib/stem86/uploads \
  stem86:latest
```

Database schema changes are not applied automatically during normal startup.
Run the one-shot `init` container explicitly when releasing a schema change.

The fixed OTP mode is intentionally insecure and must not be used for real
user data or a public production administrator.
