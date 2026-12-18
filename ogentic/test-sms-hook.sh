#!/usr/bin/env bash
# Real Auth and PostgreSQL, with a loopback-only sink in place of paid delivery.
# Unlike the fixed-OTP fixture, this exercises the signed Send SMS hook.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
test_cmd=(cargo test --offline --locked --manifest-path backend/Cargo.toml -p game-api --bin sms-hook)
# Fail if a renamed or removed test would leave Cargo running zero tests.
"${test_cmd[@]}" -- --ignored --list | grep -Fx 'tests::offline_gotrue: test' >/dev/null
label="gambit.hook=$(openssl rand -hex 10)"
cleanup() {
  local code=$?
  trap - EXIT INT TERM HUP
  local id
  for id in $(docker ps -aq --filter "label=$label"); do
    docker rm -fv "$id" >/dev/null 2>&1 || :
  done
  [[ -z "$(docker ps -aq --filter "label=$label")" ]] || exit 1
  exit "$code"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP

pg=$(docker run -d --pull=never --network none --label "$label" \
  --tmpfs /var/lib/postgresql/data:rw,noexec,nosuid,size=192m \
  -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine)
[[ "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$pg")" == none ]]
for _ in {1..90}; do
  if docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep .2
done
{
  cat <<'SQL'
create schema auth;
create schema extensions;
create extension pgcrypto with schema extensions;
create schema gambit_preview;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
SQL
  cat supabase/migrations/*_gambit_sms_*.sql
} | docker exec -i "$pg" psql -Xq -v ON_ERROR_STOP=1 -h 127.0.0.1 -U postgres -d postgres

# Only these ephemeral test secrets are passed into the containers.
export GOTRUE_JWT_SECRET GOTRUE_HOOK_SEND_SMS_SECRETS
GOTRUE_JWT_SECRET=$(openssl rand -hex 36)
GOTRUE_HOOK_SEND_SMS_SECRETS="v1,whsec_$(openssl rand -base64 32)"
docker run -d --pull=never --network "container:$pg" --label "$label" --log-driver none \
  -e GOTRUE_JWT_SECRET -e GOTRUE_HOOK_SEND_SMS_SECRETS \
  -e API_EXTERNAL_URL=http://127.0.0.1:9999 \
  -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=9999 \
  -e GOTRUE_SITE_URL=http://localhost:4317 \
  -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_NAMESPACE=auth \
  -e 'GOTRUE_DB_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres?sslmode=disable&search_path=auth' \
  -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
  -e GOTRUE_EXTERNAL_PHONE_ENABLED=true -e GOTRUE_SMS_AUTOCONFIRM=false \
  -e GOTRUE_SMS_OTP_LENGTH=6 -e GOTRUE_SMS_OTP_EXP=300 -e GOTRUE_SMS_MAX_FREQUENCY=1s \
  -e GOTRUE_HOOK_SEND_SMS_ENABLED=true \
  -e GOTRUE_HOOK_SEND_SMS_URI=http://127.0.0.1:9191/sms/hook \
  public.ecr.aws/supabase/gotrue:v2.199.0 >/dev/null
unset GOTRUE_JWT_SECRET
# The disposable signed event goes straight to Rust's test harness, never to
# the terminal, a stored file or Docker logs.
docker run --rm --pull=never --network "container:$pg" --label "$label" --log-driver none \
  -e GOTRUE_HOOK_SEND_SMS_SECRETS \
  --mount "type=bind,source=$PWD/ogentic/sms-hook-fixture.ts,target=/fixture.ts,readonly" \
  --entrypoint bun "${GAMBIT_TEST_BUN_IMAGE:-oven/bun:1.4.3}" --no-env-file /fixture.ts |
  GAMBIT_HOOK_FIXTURE=/dev/stdin "${test_cmd[@]}" tests::offline_gotrue -- --ignored --exact
