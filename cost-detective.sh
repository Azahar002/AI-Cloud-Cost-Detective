#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="/Users/azzu/Documents/Learning/Projects/AI-Cloud-Cost-Detective"
BACKEND_DIR="$PROJECT_DIR/backend"
FRONTEND_DIR="$PROJECT_DIR/frontend"
PIDS_DIR="$PROJECT_DIR/.pids"
LOGS_DIR="$PROJECT_DIR/logs"
BACKEND_PID="$PIDS_DIR/backend.pid"
FRONTEND_PID="$PIDS_DIR/frontend.pid"
BACKEND_LOG="$LOGS_DIR/backend.log"
FRONTEND_LOG="$LOGS_DIR/frontend.log"
PG_BIN="/Applications/Postgres.app/Contents/Versions/latest/bin"

export PATH="$PG_BIN:$PATH"

# ── helpers ──────────────────────────────────────────────────────────────────

kill_port() {
  local port="$1"
  local pids
  pids=$(lsof -ti :"$port" 2>/dev/null) || true
  [[ -z "$pids" ]] && return 0
  echo "$pids" | xargs kill 2>/dev/null || true
  sleep 1
  pids=$(lsof -ti :"$port" 2>/dev/null) || true
  [[ -n "$pids" ]] && echo "$pids" | xargs kill -9 2>/dev/null || true
}

is_running() {
  local pid_file="$1"
  [[ -f "$pid_file" ]] || return 1
  local pid
  pid=$(cat "$pid_file")
  if kill -0 "$pid" 2>/dev/null; then
    return 0
  else
    rm -f "$pid_file"
    return 1
  fi
}

check_postgres() {
  if pg_isready -h localhost -p 5432 -q 2>/dev/null; then
    echo "[postgres] Already running on port 5432."
    return 0
  fi
  echo "[postgres] Not running — opening Postgres.app..."
  open -a Postgres
  local i=0
  while ! pg_isready -h localhost -p 5432 -q 2>/dev/null; do
    if (( i >= 15 )); then
      echo "[postgres] ERROR: PostgreSQL did not start after 15 seconds. Aborting."
      exit 1
    fi
    sleep 1
    (( i++ ))
  done
  echo "[postgres] Ready."
}

start_backend() {
  if is_running "$BACKEND_PID"; then
    local pid
    pid=$(cat "$BACKEND_PID")
    echo "[backend]  Already running (PID $pid). Skipping."
    return
  fi
  if lsof -ti :8000 &>/dev/null; then
    echo "[backend]  Port 8000 held by orphaned process — clearing..."
    kill_port 8000
  fi
  mkdir -p "$PIDS_DIR" "$LOGS_DIR"
  (
    cd "$BACKEND_DIR"
    uvicorn main:app --reload --port 8000 >> "$BACKEND_LOG" 2>&1 &
    echo $! > "$BACKEND_PID"
  )
  local pid
  pid=$(cat "$BACKEND_PID")
  local i=0
  while ! nc -z localhost 8000 2>/dev/null; do
    if (( i >= 15 )); then
      echo "[backend]  ERROR: Did not bind to port 8000 after 15s. Check $BACKEND_LOG"
      return 1
    fi
    if ! kill -0 "$pid" 2>/dev/null; then
      echo "[backend]  ERROR: Process exited immediately. Check $BACKEND_LOG"
      return 1
    fi
    sleep 1
    (( i++ ))
  done
  echo "[backend]  Started (PID $pid). Logs → $BACKEND_LOG"
}

start_frontend() {
  if is_running "$FRONTEND_PID"; then
    local pid
    pid=$(cat "$FRONTEND_PID")
    echo "[frontend] Already running (PID $pid). Skipping."
    return
  fi
  mkdir -p "$PIDS_DIR" "$LOGS_DIR"
  (
    cd "$FRONTEND_DIR"
    npm run dev >> "$FRONTEND_LOG" 2>&1 &
    echo $! > "$FRONTEND_PID"
  )
  local pid
  pid=$(cat "$FRONTEND_PID")
  echo "[frontend] Started (PID $pid). Logs → $FRONTEND_LOG"
}

stop_service() {
  local name="$1"
  local pid_file="$2"
  local port="${3:-}"
  if ! is_running "$pid_file"; then
    printf "[%-8s] Not running.\n" "$name"
    if [[ -n "$port" ]] && lsof -ti :"$port" &>/dev/null; then
      echo "[${name}]  Found orphan on port ${port} — killing..."
      kill_port "$port"
    fi
    return
  fi
  local pid
  pid=$(cat "$pid_file")
  kill "$pid"
  local i=0
  while kill -0 "$pid" 2>/dev/null; do
    if (( i >= 5 )); then
      kill -9 "$pid" 2>/dev/null || true
      break
    fi
    sleep 1
    (( i++ ))
  done
  rm -f "$pid_file"
  printf "[%-8s] Stopped (PID %s).\n" "$name" "$pid"
  [[ -n "$port" ]] && kill_port "$port" 2>/dev/null || true
}

# ── commands ─────────────────────────────────────────────────────────────────

cmd_start() {
  check_postgres
  start_backend
  start_frontend
}

cmd_stop() {
  stop_service "backend"  "$BACKEND_PID"  8000
  stop_service "frontend" "$FRONTEND_PID" 5173
}

cmd_restart() {
  cmd_stop
  cmd_start
}

cmd_status() {
  if is_running "$BACKEND_PID"; then
    printf "[backend]  Running (PID %s)\n" "$(cat "$BACKEND_PID")"
  else
    echo "[backend]  Stopped"
  fi
  if is_running "$FRONTEND_PID"; then
    printf "[frontend] Running (PID %s)\n" "$(cat "$FRONTEND_PID")"
  else
    echo "[frontend] Stopped"
  fi
}

cmd_logs() {
  local target="${1:-all}"
  case "$target" in
    backend)  tail -f "$BACKEND_LOG" ;;
    frontend) tail -f "$FRONTEND_LOG" ;;
    all)      tail -f "$BACKEND_LOG" "$FRONTEND_LOG" ;;
    *)
      echo "Usage: $0 logs [backend|frontend|all]"
      exit 1
      ;;
  esac
}

# ── entry point ───────────────────────────────────────────────────────────────

case "${1:-}" in
  start)   cmd_start ;;
  stop)    cmd_stop ;;
  restart) cmd_restart ;;
  status)  cmd_status ;;
  logs)    cmd_logs "${2:-all}" ;;
  *)
    echo "Usage: $0 {start|stop|restart|status|logs [backend|frontend|all]}"
    exit 1
    ;;
esac
