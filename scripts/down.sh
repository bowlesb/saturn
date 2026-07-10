#!/usr/bin/env bash
# Stop Saturn (leaves ~/.saturn data intact).
#   ./scripts/down.sh
set -euo pipefail
cd "$(dirname "$0")/.."

if docker compose version >/dev/null 2>&1; then
  docker compose down
elif command -v docker-compose >/dev/null 2>&1; then
  docker-compose down
else
  echo "docker compose not found; nothing to stop." >&2
  exit 1
fi
echo "Saturn stopped. Data preserved in \$HOME/.saturn."
