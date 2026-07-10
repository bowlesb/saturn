#!/usr/bin/env bash
# Manually build and push the Saturn image to a container registry.
#
# Usage:
#   # 1. Log in once (GHCR example — use a GitHub Personal Access Token with
#   #    write:packages as the password):
#   echo "$GITHUB_TOKEN" | docker login ghcr.io -u <your-username> --password-stdin
#
#   # 2. Publish (defaults to ghcr.io/<your-username>/saturn:latest):
#   SATURN_IMAGE=ghcr.io/<your-username>/saturn ./scripts/publish.sh
#   SATURN_IMAGE=ghcr.io/<your-username>/saturn ./scripts/publish.sh v1.0.0
#
# Docker Hub works too: SATURN_IMAGE=<dockerhub-user>/saturn ./scripts/publish.sh
set -euo pipefail

IMAGE="${SATURN_IMAGE:?Set SATURN_IMAGE, e.g. ghcr.io/<username>/saturn}"
TAG="${1:-latest}"

echo "Building ${IMAGE}:${TAG} …"
docker build -t "${IMAGE}:${TAG}" .

echo "Pushing ${IMAGE}:${TAG} …"
docker push "${IMAGE}:${TAG}"

echo "Done. On any machine:"
echo "  SATURN_IMAGE=${IMAGE}:${TAG} docker compose -f docker-compose.pull.yml up -d"
echo "or a one-liner:"
echo "  docker run -d -p 8080:8080 -v \"\$HOME/.saturn:/data\" ${IMAGE}:${TAG}"
