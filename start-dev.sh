#!/usr/bin/env bash
set -e

# ============================================================
# ULTIMATE CLEANUP BEFORE START
# ============================================================
echo "🧼 Performing deep cleanup..."
# Kill all related processes
pkill -f "tsx watch" 2>/dev/null || true
pkill -f "next.*dev" 2>/dev/null || true
pkill -f "node.*karakeep" 2>/dev/null || true
pkill -f "webpack.*watch" 2>/dev/null || true

# Clean up any leftover PID files
rm -f "/tmp/karakeep-*.pid" 2>/dev/null || true
rm -rf "$REPO_ROOT/logs" 2>/dev/null || true

# Wait for processes to die
sleep 3

echo "✅ Cleanup complete"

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
  sleep 2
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
  sleep 2
else
  echo "✅ Chrome already running"
fi

# ============================================================
# Install deps
# ============================================================
if [ ! -d "$REPO_ROOT/node_modules" ] || [ ! -f "$REPO_ROOT/pnpm-lock.yaml" ]; then
  echo "📦 Installing dependencies..."
  pnpm install
fi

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
# FIX: Start services with proper process management
# ============================================================

# Create log directories
LOGS_DIR="$REPO_ROOT/logs"
mkdir -p "$LOGS_DIR"

# Function to start service with logging
start_service() {
  local name="$1"
  local app_dir="$2"
  local pid_file="$LOGS_DIR/${name}.pid"
  local log_file="$LOGS_DIR/${name}.log"
  
  echo "🚀 Starting $name..."
  
  # Kill any existing process first
  if [ -f "$pid_file" ]; then
    OLD_PID=$(cat "$pid_file" 2>/dev/null)
    if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
      echo "⚠️  Killing existing $name process (PID: $OLD_PID)"
      kill "$OLD_PID" 2>/dev/null || true
      sleep 2
    fi
  fi
  
  # Clear old log file
  > "$log_file"
  
  # Export environment variables
  export DATA_DIR="$DATA_DIR"
  export DATABASE_URL="file:$DB_FILE"
  export QUEUE_DATABASE_URL="file:$QUEUE_DB_FILE"
  export LITEQUE_DB_PATH="$QUEUE_DB_FILE"
  
  # Start the service
  if [ "$name" = "web" ]; then
    export APP_SCOPE=web
    # Disable PWA in development to avoid Workbox warnings
    export DISABLE_PWA="true"
    cd "$app_dir"
    pnpm run dev >> "$log_file" 2>&1 &
  else
    export APP_SCOPE=workers
    cd "$app_dir"
    # Use start command (not watch mode) to avoid multiple processes
    pnpm run start >> "$log_file" 2>&1 &
  fi
  
  local pid=$!
  echo $pid > "$pid_file"
  echo "✅ $name started with PID: $pid"
  
  # Wait for service to initialize
  sleep 8
}

# Start services
start_service "web" "$REPO_ROOT/apps/web"
start_service "workers" "$REPO_ROOT/apps/workers"

# ============================================================
# Wait for web to be ready
# ============================================================
echo "⏳ Waiting for web server to be ready..."
ATTEMPT=0
MAX_ATTEMPTS=90
WEB_READY=false

while [ $ATTEMPT -lt $MAX_ATTEMPTS ]; do
  if curl -s -f -o /dev/null --max-time 2 http://localhost:3000/health 2>/dev/null || \
     curl -s -f -o /dev/null --max-time 2 http://localhost:3000 2>/dev/null; then
    WEB_READY=true
    echo "✅ Web server is ready!"
    break
  fi
  
  if [ $ATTEMPT -eq 30 ]; then
    echo "⚠️  Taking longer than expected... checking logs"
    tail -20 "$LOGS_DIR/web.log" 2>/dev/null || echo "No web log file yet"
  fi
  
  if [ $ATTEMPT -eq 60 ]; then
    echo "⚠️  Still waiting... checking worker status"
    if [ -f "$LOGS_DIR/workers.pid" ]; then
      WORKER_PID=$(cat "$LOGS_DIR/workers.pid")
      if kill -0 "$WORKER_PID" 2>/dev/null; then
        echo "✅ Workers running (PID: $WORKER_PID)"
      else
        echo "❌ Workers process died"
        tail -20 "$LOGS_DIR/workers.log" 2>/dev/null || echo "No worker log file"
      fi
    fi
  fi
  
  sleep 1
  ATTEMPT=$((ATTEMPT + 1))
done

if [ "$WEB_READY" = false ]; then
  echo "❌ Web server failed to start within $MAX_ATTEMPTS seconds"
  echo "📋 Checking logs..."
  echo "=== Web Log ==="
  tail -50 "$LOGS_DIR/web.log" 2>/dev/null || echo "No web log file found"
  echo ""
  echo "=== Workers Log ==="
  tail -50 "$LOGS_DIR/workers.log" 2>/dev/null || echo "No workers log file found"
  exit 1
fi

# ============================================================
# Cleanup function
# ============================================================
cleanup() {
  echo ""
  echo "🧹 Shutting down services..."
  
  # Kill background processes
  if [ -f "$LOGS_DIR/web.pid" ]; then
    WEB_PID=$(cat "$LOGS_DIR/web.pid")
    echo "Stopping web (PID: $WEB_PID)..."
    kill "$WEB_PID" 2>/dev/null || true
    wait "$WEB_PID" 2>/dev/null || true
  fi
  
  if [ -f "$LOGS_DIR/workers.pid" ]; then
    WORKER_PID=$(cat "$LOGS_DIR/workers.pid")
    echo "Stopping workers (PID: $WORKER_PID)..."
    kill "$WORKER_PID" 2>/dev/null || true
    wait "$WORKER_PID" 2>/dev/null || true
  fi
  
  # Clean up PID files
  rm -f "$LOGS_DIR"/*.pid 2>/dev/null || true
  
  # Stop Docker containers
  echo "Stopping Docker containers..."
  docker stop karakeep-meilisearch karakeep-chrome 2>/dev/null || true
  docker rm karakeep-meilisearch karakeep-chrome 2>/dev/null || true
  
  # Kill any remaining related processes
  pkill -f "tsx.*karakeep" 2>/dev/null || true
  pkill -f "node.*karakeep" 2>/dev/null || true
  
  echo "✅ Cleanup complete"
  exit 0
}

trap cleanup SIGINT SIGTERM

# ============================================================
# Display status
# ============================================================
echo ""
echo "✅ Development environment running"
echo "🌐 Web: http://localhost:3000"
echo "📁 DATA_DIR: $DATA_DIR"
echo "🗄️ DB: $DB_FILE"
echo "📋 Queue DB: $QUEUE_DB_FILE"
echo ""
echo "📊 Process Status:"
if [ -f "$LOGS_DIR/web.pid" ]; then
  WEB_PID=$(cat "$LOGS_DIR/web.pid")
  if kill -0 "$WEB_PID" 2>/dev/null; then
    echo "  ✅ Web: running (PID: $WEB_PID)"
  else
    echo "  ❌ Web: not running"
  fi
fi

if [ -f "$LOGS_DIR/workers.pid" ]; then
  WORKER_PID=$(cat "$LOGS_DIR/workers.pid")
  if kill -0 "$WORKER_PID" 2>/dev/null; then
    echo "  ✅ Workers: running (PID: $WORKER_PID)"
  else
    echo "  ❌ Workers: not running"
  fi
fi

echo ""
echo "📁 Logs:"
echo "  Web:     tail -f $LOGS_DIR/web.log"
echo "  Workers: tail -f $LOGS_DIR/workers.log"
echo ""
echo "Press Ctrl+C to stop"
echo ""

# ============================================================
# Monitor and wait
# ============================================================
while true; do
  # Check if processes are still running
  if [ -f "$LOGS_DIR/web.pid" ]; then
    WEB_PID=$(cat "$LOGS_DIR/web.pid")
    if ! kill -0 "$WEB_PID" 2>/dev/null; then
      echo "⚠️  Web process died!"
      echo "=== Last 10 lines of web.log ==="
      tail -10 "$LOGS_DIR/web.log" 2>/dev/null || echo "No log file"
      cleanup
    fi
  fi
  
  if [ -f "$LOGS_DIR/workers.pid" ]; then
    WORKER_PID=$(cat "$LOGS_DIR/workers.pid")
    if ! kill -0 "$WORKER_PID" 2>/dev/null; then
      echo "⚠️  Workers process died!"
      echo "=== Last 10 lines of workers.log ==="
      tail -10 "$LOGS_DIR/workers.log" 2>/dev/null || echo "No log file"
      cleanup
    fi
  fi
  
  # Check if Docker containers are running
  if ! docker ps --format '{{.Names}}' | grep -q karakeep-meilisearch; then
    echo "⚠️  Meilisearch container stopped!"
  fi
  
  if ! docker ps --format '{{.Names}}' | grep -q karakeep-chrome; then
    echo "⚠️  Chrome container stopped!"
  fi
  
  sleep 10
done