# STEM86-style Teaching Platform

This workspace contains the implemented three-portal teaching platform:

- `apps/home-web`: React public home and unified login portal
- `apps/teacher-web`: React teacher portal
- `apps/student-web`: React student portal
- `apps/scratch-editor`: standalone Scratch GUI/VM editor
- `apps/python-editor`: standalone Blockly/Ace/Skulpt editor
- `apps/cpp-editor`: standalone Monaco editor backed by Compiler Explorer
- `apps/web-antd`: Vue Vben Admin platform administration
- `apps/api`: NestJS modular-monolith API
- `packages/platform-shared`: shared React API, authentication and editor components

## Demo accounts

The teacher and student accounts below can log in directly without a
verification code, including when `DEV_AUTH=false`. Other accounts must request
a verification code. In development the API returns the configured demo code
(`123456` by default). For public deployments, set `DEV_AUTH=false` and
configure `SMS_WEBHOOK_URL`; the API sends a random six-digit code to that
gateway and never returns it in the response.

- Platform admin: `13800000000`
- Teacher: `13800000001`
- Student: `13800000002`

## Local ports

- API: `http://localhost:3000`
- Home: `http://localhost:5176`
- Teacher: `http://localhost:5173`
- Student: `http://localhost:5174`
- Admin: `http://localhost:5175`
- Scratch editor: `http://localhost:5181`
- Python editor: `http://localhost:5182`
- C++ editor: `http://localhost:5183`

## Run

```powershell
Copy-Item apps/api/.env.example apps/api/.env
pnpm install
pnpm db:generate
pnpm db:push
pnpm db:seed
pnpm dev:platform
```

`dev:platform` starts the API and all frontends in parallel. For individual
processes use `dev:api`, `dev:home`, `dev:teacher`, `dev:student`, or
`dev:admin`.

Production deployment for `https://stem.touchmagic.cn` with one domain and
separate paths is documented in `deploy/README.md`.

For a single-image deployment with the host Nginx acting only as an HTTPS
reverse proxy, see `deploy/docker/README.md`.

For a background demo environment that also starts Redis and the project-owned
Nginx configuration:

```powershell
.\scripts\start-stem86.ps1
```

The checked-in SQLite schema is for an immediately runnable local demo. For
MySQL 8, configure `DATABASE_URL`, then run:

```powershell
pnpm db:generate:mysql
pnpm db:push:mysql
pnpm db:seed
```

Regenerate the SQLite client again after switching back.

To create the MySQL database and a dedicated application user, run:

```powershell
.\scripts\setup-mysql.ps1
```

The script prompts for the MySQL administrator password and stores no
credentials in the repository.

## Verification

With the API running:

```powershell
pnpm test:smoke
```

The smoke test covers login for all roles, tenant access, invitations, course
and question creation, exam scoring, project revision conflicts and audit logs.

## Branding and themes

The demo brand is local and does not use Scratch Foundation trademarks as
product branding. Override the following Vite environment variables to replace
it without changing component code:

- `VITE_APP_TITLE`: product name, default `编程教学平台`
- `VITE_APP_LOGO_URL`: product logo URL or absolute path
- `VITE_APP_PRIMARY_COLOR`: primary color used by the React portals

React applications persist `light` or `dark` in browser storage under
`stem86.theme`. Vben Admin uses its own preferences panel and theme switch.
Scratch opens in Simplified Chinese by default and stores the official default
stage, sprite, costumes, sounds and blocks locally without requiring the
Scratch asset CDN.

## Current boundaries

- Scratch is a standalone `@scratch/scratch-gui` application. It is AGPL-3.0;
  publish corresponding source changes when hosting it as a network service.
- Python is a standalone Blockly + Ace + Skulpt application. Blocks generate
  Python; code-to-block conversion is intentionally unsupported.
- C++ is a standalone Monaco application. Set `CE_API_URL` and
  `CE_COMPILER_ID` to a self-hosted Compiler Explorer instance for execution.
  Judge0 remains a fallback execution adapter.
- Editor launch tickets are persisted, expire after 60 seconds and can be
  exchanged only once.
- File metadata and project content are persisted; local media storage is
  behind a replaceable service.
- Guests can use the studio without an account. Their project is saved to
  IndexedDB and is not uploaded until they log in.
