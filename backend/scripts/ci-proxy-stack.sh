#!/usr/bin/env bash
set -euo pipefail

# Starts NestJS (4000), Next.js (3001), and Nginx (3000) for CI,
# verifies routing through Nginx -> NestJS, runs the given command, and cleans up.

export API_PORT="${API_PORT:-4000}"
export API_INTERNAL_URL="${API_INTERNAL_URL:-http://127.0.0.1:4000}"
export NEXT_PUBLIC_APP_URL="${NEXT_PUBLIC_APP_URL:-http://localhost:3000}"
export CORS_ORIGIN="${CORS_ORIGIN:-http://localhost:3000}"
export TOTP_ENCRYPTION_KEY="${TOTP_ENCRYPTION_KEY:-ci-only-ephemeral-totp-key-at-least-32-chars-long}"
export QA_BASE_URL="${QA_BASE_URL:-http://localhost:3000}"
export BASE_URL="${BASE_URL:-http://localhost:3000}"
export PLAYWRIGHT_BASE_URL="${PLAYWRIGHT_BASE_URL:-http://localhost:3000}"

LOG_DIR="/tmp/crescent-ci-stack"
mkdir -p "$LOG_DIR"

cleanup() {
  docker rm -f crescent-ci-nginx >/dev/null 2>&1 || true
  if [[ -n "${NEXT_PID:-}" ]]; then kill "$NEXT_PID" 2>/dev/null || true; fi
  if [[ -n "${API_PID:-}" ]]; then kill "$API_PID" 2>/dev/null || true; fi
  pkill -f "next-server" 2>/dev/null || true
  wait "${NEXT_PID:-}" 2>/dev/null || true
  wait "${API_PID:-}" 2>/dev/null || true
}
trap cleanup EXIT

docker rm -f crescent-ci-nginx >/dev/null 2>&1 || true

node backend/api/dist/main.js > "$LOG_DIR/api.log" 2>&1 &
API_PID=$!

PORT=3001 ./node_modules/.bin/next start frontend --port 3001 > "$LOG_DIR/next.log" 2>&1 &
NEXT_PID=$!

docker run -d --name crescent-ci-nginx --network host \
  -v "$PWD/docker/nginx.ci.conf:/etc/nginx/conf.d/default.conf:ro" \
  nginx:1.27-alpine > "$LOG_DIR/nginx.log" 2>&1

for _ in $(seq 1 60); do
  if curl -sf http://127.0.0.1:4000/api/v1/health >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
curl -sf http://127.0.0.1:4000/api/v1/health >/dev/null

for _ in $(seq 1 60); do
  if node -e "const s=require('net').connect(3001,'127.0.0.1');s.on('connect',()=>{s.destroy();process.exit(0)});s.on('error',()=>process.exit(1))" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done
node -e "const s=require('net').connect(3001,'127.0.0.1');s.on('connect',()=>{s.destroy();process.exit(0)});s.on('error',()=>process.exit(1))"

for _ in $(seq 1 30); do
  if curl -sf http://localhost:3000/api/skills >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

npx tsx backend/scripts/qa-routing-verification.ts

"$@"
