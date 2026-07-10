#!/usr/bin/env bash
# Saturn launcher — bring the whole thing up in Docker with one command.
#
# Designed so an agent (or you) can start Saturn and have it "just be up",
# on any port:
#
#   ./scripts/up.sh                 # port 8080 (default)
#   ./scripts/up.sh 9000            # port 9000
#   SATURN_PORT=9000 ./scripts/up.sh
#   ./scripts/up.sh --pull          # run a published image instead of building
#
# It picks the port, verifies Docker is ready, builds (or pulls) the image,
# starts the container, waits for the health check, and prints the URLs.
set -euo pipefail
cd "$(dirname "$0")/.."

# ---- 1. Resolve the port (arg > env > default) ----------------------------
PORT="${SATURN_PORT:-8080}"
PULL=0
for arg in "$@"; do
  case "$arg" in
    --pull) PULL=1 ;;
    ''|*[!0-9]*) ;;            # ignore non-numeric args
    *) PORT="$arg" ;;          # first numeric arg is the port
  esac
done
export SATURN_PORT="$PORT"

say() { printf '\033[36m▸ %s\033[0m\n' "$1"; }
die() { printf '\033[31m✗ %s\033[0m\n' "$1" >&2; exit 1; }

# ---- 2. Verify Docker is installed and running ----------------------------
if ! command -v docker >/dev/null 2>&1; then
  die "Docker isn't installed. Install it first, e.g.:
    brew install colima docker docker-compose && colima start
  (or install Docker Desktop), then re-run this script."
fi
if ! docker info >/dev/null 2>&1; then
  die "Docker is installed but the engine isn't running. Start it:
    colima start            # if you use Colima
    open -a Docker          # if you use Docker Desktop
  then re-run this script."
fi

# ---- 3. Pick a compose command (v2 plugin or legacy) ----------------------
if docker compose version >/dev/null 2>&1; then
  COMPOSE=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE=(docker-compose)
else
  die "Neither 'docker compose' nor 'docker-compose' is available."
fi

# ---- 4. Warn if the port is already taken ---------------------------------
if lsof -iTCP:"$PORT" -sTCP:LISTEN -n -P >/dev/null 2>&1; then
  echo "  (note: something is already listening on port $PORT — Docker will fail to bind if it's not Saturn)"
fi

# ---- 5. Launch ------------------------------------------------------------
if [ "$PULL" = "1" ]; then
  : "${SATURN_IMAGE:?--pull requires SATURN_IMAGE, e.g. ghcr.io/<you>/saturn:latest}"
  say "Starting Saturn from image $SATURN_IMAGE on port $PORT ..."
  "${COMPOSE[@]}" -f docker-compose.pull.yml up -d
else
  say "Building and starting Saturn on port $PORT ..."
  "${COMPOSE[@]}" up -d --build
fi

# ---- 6. Wait for health ---------------------------------------------------
say "Waiting for Saturn to become healthy ..."
for _ in $(seq 1 60); do
  if curl -fsS "http://localhost:$PORT/api/health" >/dev/null 2>&1; then
    printf '\033[32m✓ Saturn is up.\033[0m\n'
    echo "    Board:         http://localhost:$PORT"
    echo "    Agent docs:    http://localhost:$PORT/documentation"
    echo "    Data dir:      \$HOME/.saturn"
    exit 0
  fi
  sleep 1
done
die "Saturn didn't become healthy in time. Check logs: ${COMPOSE[*]} logs"
