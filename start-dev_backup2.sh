#!/usr/bin/env bash
set -e

# ============================================================
# Resolve repo root (absolute)
# ============================================================
REPO_ROOT="$(cd "$(dirname "$0")" && pwd)"

# ============================================================
# Load .env
# ============================================================
if [ -f "$REPO_ROOT/.env" ]; then
  echo "📄 Loading .env from repo root"
  set -a
  source "$REPO_ROOT/.env"
  set +a
else
  echo "⚠️  No .env file found at repo root"
fi

# ============================================================
# CRITICAL FIX: Set canonical paths BEFORE any cleanup
# ============================================================
export DATA_DIR="${DATA_DIR:-$REPO_ROOT/packages/db}"
export DB_FILE="$DATA_DIR/db.db"
export QUEUE_DB_FILE="$DATA_DIR/queue.db"

# Ensure these are exported to all processes
export LITEQUE_DB_PATH="$QUEUE_DB_FILE"
export QUEUE_DATABASE_URL="file:$QUEUE_DB_FILE"
export DATABASE_URL="file:$DB_FILE"

mkdir -p "$DATA_DIR"
echo "✅ Using DB: $DB_FILE"
echo "✅ Using Queue DB: $QUEUE_DB_FILE"

# ============================================================
# 🔍 STARTUP DB SANITY CHECK + AUTO CLEANUP
# ============================================================

echo ""
echo "==================== 🧠 DB SANITY CHECK ===================="

CANON_DB_REAL="$(cd "$(dirname "$DB_FILE")" && pwd)/$(basename "$DB_FILE")"
CANON_QUEUE_DB_REAL="$(cd "$(dirname "$QUEUE_DB_FILE")" && pwd)/$(basename "$QUEUE_DB_FILE")"

# ------------------------------------------------------------
# Find rogue DB files
# ------------------------------------------------------------
ROGUE_DBS=()

while IFS= read -r file; do
  REAL="$(cd "$(dirname "$file")" && pwd)/$(basename "$file")"
  if [[ "$REAL" != "$CANON_DB_REAL" ]]; then
    ROGUE_DBS+=("$REAL")
  fi
done < <(find "$REPO_ROOT" -name db.db 2>/dev/null || true)

while IFS= read -r file; do
  REAL="$(cd "$(dirname "$file")" && pwd)/$(basename "$file")"
  if [[ "$REAL" != "$CANON_QUEUE_DB_REAL" ]]; then
    ROGUE_DBS+=("$REAL")
  fi
done < <(find "$REPO_ROOT" -name queue.db 2>/dev/null || true)

# ------------------------------------------------------------
# Auto-delete rogue DBs
# ------------------------------------------------------------
if [ "${#ROGUE_DBS[@]}" -gt 0 ]; then
  echo ""
  echo "🧹 Rogue database files detected:"
  for f in "${ROGUE_DBS[@]}"; do
    echo "  ❌ $f"
  done

  echo ""
  echo "⚠️  Auto-deleting rogue DB files..."
  for f in "${ROGUE_DBS[@]}"; do
    rm -f "$f" || {
      echo "❌ FATAL: Failed to delete rogue DB: $f"
      exit 1
    }
  done

  echo "✅ Rogue DB cleanup completed"
else
  echo "✅ No rogue DB files detected"
fi

# ------------------------------------------------------------
# Final existence check
# ------------------------------------------------------------
if [ -f "$DB_FILE" ]; then
  REAL_DB="$(cd "$(dirname "$DB_FILE")" && pwd)/$(basename "$DB_FILE")"
  [[ "$REAL_DB" == "$CANON_DB_REAL" ]] || {
    echo "❌ FATAL: db.db path mismatch after cleanup"
    exit 1
  }
fi

if [ -f "$QUEUE_DB_FILE" ]; then
  REAL_QUEUE_DB="$(cd "$(dirname "$QUEUE_DB_FILE")" && pwd)/$(basename "$QUEUE_DB_FILE")"
  [[ "$REAL_QUEUE_DB" == "$CANON_QUEUE_DB_REAL" ]] || {
    echo "❌ FATAL: queue.db path mismatch after cleanup"
    exit 1
  }
fi

echo "✅ DB sanity check passed"
echo "============================================================"
echo ""

# ============================================================
# Utility functions
# ============================================================
command_exists() {
  command -v "$1" >/dev/null 2>&1
}

port_in_use() {
  lsof -i :"$1" >/dev/null 2>&1
}

# ============================================================
# Prerequisites
# ============================================================
command_exists docker || { echo "❌ Docker not installed"; exit 1; }
command_exists pnpm || { echo "❌ pnpm not installed"; exit 1; }

# ============================================================
# Start Meilisearch
# ============================================================
if ! port_in_use 7700; then
  echo "🚀 Starting Meilisearch..."
  docker run -d -p 7700:7700 --name karakeep-meilisearch getmeili/meilisearch:v1.13.3
else
  echo "✅ Meilisearch already running"
fi

# ============================================================
# Start Chrome
# ============================================================
if ! port_in_use 9222; then
  echo "🚀 Starting headless Chrome..."
  docker run -d -p 9222:9222 --name karakeep-chrome gcr.io/zenika-hub/alpine-chrome:124 \
    --no-sandbox \
    --disable-gpu \
    --disable-dev-shm-usage \
    --remote-debugging-address=0.0.0.0 \
    --remote-debugging-port=9222 \
    --hide-scrollbars
else
  echo "✅ Chrome already running"
fi

# ============================================================
# Install deps
# ============================================================
[ -d "$REPO_ROOT/node_modules" ] || pnpm install

# ============================================================
# Run migrations (canonical DB only)
# ============================================================
echo "🗄️ Running database migrations..."
pnpm run db:migrate

# ============================================================
# 🧾 DEBUG BANNER (per service)
# ============================================================
echo ""
echo "==================== 📊 ENVIRONMENT CONFIG ===================="
echo "All services will use:"
echo "  DATABASE_URL      = file:$DB_FILE"
echo "  QUEUE_DATABASE_URL = file:$QUEUE_DB_FILE"
echo "  LITEQUE_DB_PATH   = $QUEUE_DB_FILE"
echo "============================================================"
echo ""

# ============================================================
# CRITICAL FIX: Start services with same environment
# ============================================================
echo "🚀 Starting web app..."
DATA_DIR="$DATA_DIR" \
DATABASE_URL="file:$DB_FILE" \
QUEUE_DATABASE_URL="file:$QUEUE_DB_FILE" \
LITEQUE_DB_PATH="$QUEUE_DB_FILE" \
APP_SCOPE=web \
pnpm --filter @karakeep/web run dev &
WEB_PID=$!

echo "🚀 Starting workers..."
DATA_DIR="$DATA_DIR" \
DATABASE_URL="file:$DB_FILE" \
QUEUE_DATABASE_URL="file:$QUEUE_DB_FILE" \
LITEQUE_DB_PATH="$QUEUE_DB_FILE" \
APP_SCOPE=workers \
pnpm --filter @karakeep/workers run start &
WORKERS_PID=$!

# ============================================================
# Wait for web
# ============================================================
ATTEMPT=0
while [ $ATTEMPT -lt 30 ]; do
  nc -z localhost 3000 2>/dev/null && break
  sleep 1
  ATTEMPT=$((ATTEMPT + 1))
done

# ============================================================
# Cleanup
# ============================================================
cleanup() {
  echo "🧹 Shutting down services..."
  kill $WEB_PID $WORKERS_PID 2>/dev/null || true
  docker stop karakeep-meilisearch karakeep-chrome karakeep-redis 2>/dev/null || true
  docker rm karakeep-meilisearch karakeep-chrome karakeep-redis 2>/dev/null || true
  exit 0
}
trap cleanup SIGINT SIGTERM

echo "✅ Development environment running"
echo "🌐 Web: http://localhost:3000"
echo "📁 DATA_DIR: $DATA_DIR"
echo "🗄️ DB: $DB_FILE"
echo "📋 Queue DB: $QUEUE_DB_FILE"
echo "Press Ctrl+C to stop"

wait