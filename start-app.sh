#!/usr/bin/env bash
set -euo pipefail

# Human Vault — one-command launcher
# Defaults to the production preview build on http://127.0.0.1:4173
# (preserves IndexedDB origin and enables the offline service worker).

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$SCRIPT_DIR/App"

MODE="preview"
HOST="127.0.0.1"
PORT=""
REBUILD=0
OPEN_BROWSER=1

usage() {
  cat <<'EOF'
Usage: ./start-app.sh [options]

Starts the Human Vault local application.
By default, builds (if needed) and serves the production preview at http://127.0.0.1:4173
so your IndexedDB workspace stays on one stable origin and offline mode works.

Options:
  --dev           Run Vite dev server with hot reload (default port 5173; no offline SW)
  --preview       Run production preview server (default, port 4173)
  -b, --rebuild   Force a fresh production build before starting preview
  -p, --port NUM  Override the port (default: 4173 for preview, 5173 for dev)
  --host ADDR     Bind host address (default: 127.0.0.1)
  --no-open       Do not automatically open the browser
  -h, --help      Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dev)
      MODE="dev"
      shift
      ;;
    --preview)
      MODE="preview"
      shift
      ;;
    -b|--rebuild)
      REBUILD=1
      shift
      ;;
    -p|--port)
      if [[ $# -lt 2 || -z "${2:-}" ]]; then
        echo "Error: --port requires a port number." >&2
        exit 1
      fi
      PORT="$2"
      shift 2
      ;;
    --host)
      if [[ $# -lt 2 || -z "${2:-}" ]]; then
        echo "Error: --host requires an address." >&2
        exit 1
      fi
      HOST="$2"
      shift 2
      ;;
    --no-open)
      OPEN_BROWSER=0
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ -z "$PORT" ]]; then
  if [[ "$MODE" == "dev" ]]; then
    PORT="5173"
  else
    PORT="4173"
  fi
fi

if [[ ! -d "$APP_DIR" ]]; then
  echo "Error: Could not find App directory at: $APP_DIR" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
  echo "Error: Node.js (v24+) and npm are required on PATH." >&2
  echo "Install from https://nodejs.org/ and reopen your terminal." >&2
  exit 1
fi

NODE_VER="$(node -v 2>/dev/null | tr -d '\r' || echo "unknown")"
NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]" 2>/dev/null | tr -d '\r' || echo "0")"
if [[ "$NODE_MAJOR" =~ ^[0-9]+$ && "$NODE_MAJOR" -lt 24 ]]; then
  echo "Error: Human Vault needs Node.js 24 or newer; this is ${NODE_VER}." >&2
  echo "Install it from https://nodejs.org/ and reopen your terminal." >&2
  exit 1
fi

cd "$APP_DIR"

if [[ ! -d "node_modules" ]]; then
  echo "Installing dependencies (npm ci)..."
  npm ci
fi

OPEN_ARGS=()
if [[ "$OPEN_BROWSER" -eq 1 ]]; then
  OPEN_ARGS+=(--open)
fi

if [[ "$MODE" == "dev" ]]; then
  echo "Starting Human Vault dev server at http://${HOST}:${PORT}/"
  echo "Note: Dev mode does not register the offline service worker and uses its own browser origin."
  echo "Press Ctrl+C to stop."
  exec npm run dev -- --host "$HOST" --port "$PORT" --strictPort ${OPEN_ARGS[@]+"${OPEN_ARGS[@]}"}
fi

NEEDS_BUILD=0
if [[ "$REBUILD" -eq 1 || ! -f "dist/index.html" || ! -f "dist/sw.js" ]]; then
  NEEDS_BUILD=1
# Everything the build reads: code, the bundled data and schemas, the build scripts and their settings.
elif [[ -n "$(find src public data schema scripts index.html package.json package-lock.json vite.config.ts tsconfig*.json -type f -newer dist/sw.js 2>/dev/null)" ]]; then
  NEEDS_BUILD=1
fi

if [[ "$NEEDS_BUILD" -eq 1 ]]; then
  echo "Building Human Vault production bundle and offline shell..."
  npm run build
fi

echo "Starting Human Vault at http://${HOST}:${PORT}/"
echo "Press Ctrl+C to stop."
exec npm run preview -- --host "$HOST" --port "$PORT" --strictPort ${OPEN_ARGS[@]+"${OPEN_ARGS[@]}"}
