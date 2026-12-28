# Crescent — Distributed Service Marketplace

Crescent is structured as a single monorepo with two main application directories:

- `frontend/`: Next.js 16 + React 19 + Tailwind CSS v4 + shadcn/ui web application (`@crescent/frontend`)
- `backend/`: NestJS 11 REST API (`backend/api`), shared packages (`backend/packages/db`, `backend/packages/shared`), Prisma schema & migrations (`backend/prisma`), background `NotificationOutbox` worker (`backend/worker`), and operational/QA scripts (`backend/scripts`)
- `docker/`: Production (`nginx.prod.conf`) and staging (`nginx.staging.conf`) reverse proxy configurations

## Workspace Commands

```bash
# Install dependencies across all workspaces
npm install

# Generate Prisma client
npx prisma generate

# Backend API & Worker
npm run api:typecheck
npm run api:build
npm run worker:build
npm run api:test

# Frontend
npm run frontend:typecheck
npm run lint
npm run frontend:build
```

## Production & Staging Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md) for the five-service Docker Compose stack (`postgres`, `app`, `api`, `worker`, `proxy`), TLS setup, safe migrations, and backup/restore procedures.
