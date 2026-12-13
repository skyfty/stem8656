# STEM86 production deployment

The production layout uses one domain and one Nginx virtual host:

| URL | Deployment |
| --- | --- |
| `https://stem.touchmagic.cn/` | Home portal |
| `/teacher/` | Teacher portal |
| `/student/` | Student portal |
| `/admin/` | Admin portal |
| `/scratch/`, `/python/`, `/cpp/` | Editors |
| `/api/v1/` | NestJS API |

## Server prerequisites

- Ubuntu 24.04 or another Linux distribution with systemd
- Node.js 20 or newer and pnpm 9.15
- Nginx
- MySQL 8

Install Node.js, pnpm and Nginx using the server distribution's package
manager. Create a MySQL database and a dedicated application user; do not use
the MySQL root account in the application configuration.

## DNS and certificate

Point `stem.touchmagic.cn` to the server with an `A` or `AAAA` record. Copy the
existing certificate to:

```text
/etc/nginx/ssl/stem.touchmagic.cn/fullchain.pem
/etc/nginx/ssl/stem.touchmagic.cn/privkey.pem
```

Keep the private key readable only by root, and ensure it is owned by root.
Open inbound TCP ports 80 and 443 in the cloud firewall and server firewall.

## First deployment

```bash
sudo useradd --system --create-home --shell /usr/sbin/nologin stem86
sudo install -d -o stem86 -g stem86 /opt/stem86 /var/lib/stem86/uploads
sudo install -d /etc/stem86
sudo install -d -o stem86 -g stem86 /var/www/stem86 /var/www/stem86/releases
sudo git clone <repository-url> /opt/stem86/app
sudo chown -R stem86:stem86 /opt/stem86/app
```

Create `/etc/stem86/api.env` from `deploy/api.env.example`, set the MySQL URL
and a strong random JWT secret, then restrict it:

```bash
sudo chmod 640 /etc/stem86/api.env
sudo chown root:stem86 /etc/stem86/api.env
```

Install dependencies and initialize the database once:

```bash
sudo corepack enable
sudo corepack prepare pnpm@9.15.1 --activate
sudo -u stem86 bash -lc '
  set -a
  . /etc/stem86/api.env
  set +a
  cd /opt/stem86/app
  pnpm install --frozen-lockfile
  pnpm -F @stem86/api run db:generate:mysql
  pnpm -F @stem86/api run db:push:mysql
  pnpm -F @stem86/api run db:seed
'
```

Build and publish all frontends and the API:

```bash
sudo chmod +x scripts/deploy/publish-stem86.sh
sudo -u stem86 STEM86_SOURCE=/opt/stem86/app ./scripts/deploy/publish-stem86.sh
```

Install and start the API unit and Nginx configuration:

```bash
sudo install -m 644 deploy/stem86-api.service /etc/systemd/system/stem86-api.service
sudo install -m 644 deploy/nginx.stem.touchmagic.cn.conf /etc/nginx/nginx.conf
sudo systemctl daemon-reload
sudo systemctl enable --now stem86-api
sudo nginx -t
sudo systemctl enable --now nginx
```

The publish script switches `/var/www/stem86/current` atomically. Database
schema changes and seed data are intentionally excluded from normal publishing
to avoid accidental data modification.

## Ongoing deployment

```bash
cd /opt/stem86/app
sudo -u stem86 git pull --ff-only
sudo -u stem86 ./scripts/deploy/publish-stem86.sh
sudo systemctl restart stem86-api
sudo nginx -t
sudo systemctl reload nginx
```

Check the deployed services:

```bash
sudo systemctl status stem86-api --no-pager
sudo nginx -t
curl -fsS https://stem.touchmagic.cn/api/v1/health
curl -I https://stem.touchmagic.cn/teacher/home
```

The default login mode is an intentionally insecure demo flow: any valid phone
number can be used with the fixed code `123456`. For a public deployment, set
`DEV_AUTH=false` and configure `SMS_WEBHOOK_URL`; the API will then send a
random six-digit code to that gateway instead of accepting the demo code.
