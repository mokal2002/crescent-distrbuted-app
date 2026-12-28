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
RUN mkdir -p /app/backend/api/node_modules

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/backend/api/node_modules ./backend/api/node_modules
COPY package.json package-lock.json ./
COPY backend/prisma ./backend/prisma
COPY backend/packages ./backend/packages
COPY backend/api ./backend/api
RUN npx prisma generate --schema=backend/prisma/schema.prisma
RUN npm run api:build

FROM base AS prod-deps
COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/package.json
COPY backend/api/package.json ./backend/api/package.json
COPY backend/packages/db/package.json ./backend/packages/db/package.json
COPY backend/packages/shared/package.json ./backend/packages/shared/package.json
COPY backend/worker/package.json ./backend/worker/package.json
COPY backend/prisma ./backend/prisma
RUN npm ci --omit=dev --workspaces --include-workspace-root
RUN mkdir -p /app/backend/api/node_modules
RUN npx prisma generate --schema=backend/prisma/schema.prisma

FROM base AS runner
ENV NODE_ENV=production
ENV API_PORT=4000

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 crescentapi \
  && mkdir -p /app/storage/uploads \
  && chown -R crescentapi:nodejs /app/storage

COPY --from=prod-deps --chown=crescentapi:nodejs /app/node_modules ./node_modules
COPY --from=prod-deps --chown=crescentapi:nodejs /app/backend/api/node_modules ./backend/api/node_modules
COPY --from=builder --chown=crescentapi:nodejs /app/package.json ./package.json
COPY --from=builder --chown=crescentapi:nodejs /app/backend/packages/shared/package.json ./backend/packages/shared/package.json
COPY --from=builder --chown=crescentapi:nodejs /app/backend/packages/shared/dist ./backend/packages/shared/dist
COPY --from=builder --chown=crescentapi:nodejs /app/backend/packages/db/package.json ./backend/packages/db/package.json
COPY --from=builder --chown=crescentapi:nodejs /app/backend/packages/db/dist ./backend/packages/db/dist
COPY --from=builder --chown=crescentapi:nodejs /app/backend/api/package.json ./backend/api/package.json
COPY --from=builder --chown=crescentapi:nodejs /app/backend/api/dist ./backend/api/dist

USER crescentapi
EXPOSE 4000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/v1/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "backend/api/dist/main.js"]
