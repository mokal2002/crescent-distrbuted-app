FROM node:22-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/package.json
COPY backend/api/package.json ./backend/api/package.json
COPY backend/packages/db/package.json ./backend/packages/db/package.json
COPY backend/packages/shared/package.json ./backend/packages/shared/package.json
COPY backend/worker/package.json ./backend/worker/package.json
RUN npm ci --workspaces --include-workspace-root

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json ./
COPY backend/prisma ./backend/prisma
COPY backend/worker ./backend/worker
RUN npx prisma generate --schema=backend/prisma/schema.prisma
RUN npm run worker:build

FROM base AS prod-deps
COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/package.json
COPY backend/api/package.json ./backend/api/package.json
COPY backend/packages/db/package.json ./backend/packages/db/package.json
COPY backend/packages/shared/package.json ./backend/packages/shared/package.json
COPY backend/worker/package.json ./backend/worker/package.json
COPY backend/prisma ./backend/prisma
RUN npm ci --omit=dev --workspaces --include-workspace-root
RUN npx prisma generate --schema=backend/prisma/schema.prisma

FROM base AS runner
ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 crescentworker \
  && mkdir -p /app/storage/uploads \
  && chown -R crescentworker:nodejs /app/storage

COPY --from=prod-deps --chown=crescentworker:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=crescentworker:nodejs /app/package.json ./package.json
COPY --from=builder --chown=crescentworker:nodejs /app/backend/worker/package.json ./backend/worker/package.json
COPY --from=builder --chown=crescentworker:nodejs /app/backend/worker/dist ./backend/worker/dist

USER crescentworker

CMD ["node", "backend/worker/dist/notification-worker.js"]
