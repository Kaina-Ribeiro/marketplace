#!/usr/bin/env bash
# Smoke test of the production image (CI job `docker`, also runnable locally after
# `docker build -t marketplace:local .`). Fails when the container:
#   - is not `healthy` within 60 s (boot + migrations + /api/health),
#   - runs as root,
#   - cannot open an image (sharp's library has to be in the standalone folder),
#   - answers without Strict-Transport-Security (next.config.ts sends it from every build;
#     the image is built once, without APP_ENV),
#   - boots with DEMO_MODE=1 and APP_ENV=production (it must refuse to start),
#   - boots without APP_ENV (it must refuse to start: no stage runs with the local rules).
# Needs the Postgres of docker-compose.yml (or the CI service) on port 5445.
# Linux: the default host networking reaches it on 127.0.0.1. Docker Desktop without host
# networking: DOCKER_NETWORK=bridge DB_HOST=host.docker.internal scripts/docker-smoke.sh
# The container migrates the database it uses: DB_NAME=another points it away from `marketplace`.
set -euo pipefail

image="${IMAGE:-marketplace:local}"
db_host="${DB_HOST:-127.0.0.1}"
network="${DOCKER_NETWORK:-host}"
name=marketplace-smoke

cleanup() { docker rm -f "$name" >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

# Runs as on staging (the image is built once and deployed to staging and production).
# The S3_* values are required outside local; the smoke test never stores an image.
docker run -d --name "$name" --network "$network" -e APP_ENV=staging \
  -e NEXT_PUBLIC_SITE_URL=https://staging.example.test \
  -e S3_ENDPOINT=https://s3.example.test -e S3_BUCKET=images -e S3_ACCESS_KEY_ID=x \
  -e S3_SECRET_ACCESS_KEY=x -e S3_PUBLIC_URL=https://images.example.test \
  -e BETTER_AUTH_SECRET=a-made-up-secret-for-the-smoke-test-only \
  -e "DATABASE_URL=postgres://marketplace:marketplace@${db_host}:5445/${DB_NAME:-marketplace}" "$image" >/dev/null

user="$(docker exec "$name" whoami)"
echo "container user: $user"
if [ "$user" = "root" ]; then
  echo "FAIL: the container runs as root" >&2
  exit 1
fi

status=starting
for _ in $(seq 1 60); do
  status="$(docker inspect -f '{{.State.Health.Status}}' "$name")"
  [ "$status" = "healthy" ] && break
  sleep 1
done
echo "health: $status"
if [ "$status" != "healthy" ]; then
  echo "FAIL: not healthy within 60 s; container log:" >&2
  docker logs "$name" >&2
  exit 1
fi

echo "opening an image..."
docker exec "$name" node -e "
  require('sharp')({ create: { width: 9, height: 9, channels: 3, background: '#fff' } })
    .webp().toBuffer().then((image) => console.log('image: ' + image.length + ' bytes'))"

# Read the headers from inside the container: with Docker Desktop the host network is not
# reachable from the host itself.
hsts="$(docker exec "$name" node -e "fetch('http://127.0.0.1:3000/').then(r => console.log(r.headers.get('strict-transport-security') ?? ''))")"
echo "strict-transport-security: ${hsts:-<missing>}"
if [ "$hsts" != "max-age=31536000; includeSubDomains" ]; then
  echo "FAIL: no Strict-Transport-Security header" >&2
  exit 1
fi

echo "checking that DEMO_MODE=1 is refused in production..."
set +e
# PORT 3001: with host networking, port 3000 is still taken by the container above.
log="$(docker run --rm --network "$network" -e PORT=3001 -e APP_ENV=production -e DEMO_MODE=1 \
  -e NEXT_PUBLIC_SITE_URL=https://x.com \
  -e "DATABASE_URL=postgres://x:x@${db_host}:5445/x" "$image" 2>&1)"
code=$?
set -e
echo "$log" | tail -3
if [ "$code" -eq 0 ]; then
  echo "FAIL: the container started with DEMO_MODE=1 in production" >&2
  exit 1
fi
if ! echo "$log" | grep -q "DEMO_MODE=1 is not allowed when APP_ENV=production"; then
  echo "FAIL: exited $code without the expected DEMO_MODE message" >&2
  exit 1
fi

echo "checking that a container without APP_ENV refuses to start..."
set +e
log="$(docker run --rm --network "$network" -e PORT=3001 \
  -e NEXT_PUBLIC_SITE_URL=https://x.com \
  -e "DATABASE_URL=postgres://x:x@${db_host}:5445/x" "$image" 2>&1)"
code=$?
set -e
echo "$log" | tail -3
if [ "$code" -eq 0 ]; then
  echo "FAIL: the container started without APP_ENV" >&2
  exit 1
fi
if ! echo "$log" | grep -q "APP_ENV: is required"; then
  echo "FAIL: exited $code without the expected APP_ENV message" >&2
  exit 1
fi

echo "docker smoke: OK"
