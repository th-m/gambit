#!/usr/bin/env bash
# A disposable Supabase Auth fixture. All services share one loopback-only
# namespace; there are no published ports, host config files, or cloud services.
set -euo pipefail
umask 077

cd "$(dirname "$0")/.."
test_label="gambit.offline=$(openssl rand -hex 10)"
pg=
auth=
cleanup() {
    local code=$?
    trap - EXIT INT TERM HUP
    if [[ -n "$auth" ]]; then docker rm -fv "$auth" >/dev/null 2>&1 || :; fi
    if [[ -n "$pg" ]]; then docker rm -fv "$pg" >/dev/null 2>&1 || :; fi
    if [[ -n "$(docker ps -aq --filter "label=$test_label")" ]];then
        echo "Offline container cleanup incomplete." >&2
        exit 1
    fi
    exit "$code"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP

pg=$(docker run -d --pull=never --network none --label "$test_label" \
    --tmpfs /var/lib/postgresql/data:rw,noexec,nosuid,size=192m \
    -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine)
[[ "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$pg")" == none ]]
for step in {1..90};do
    if docker exec "$pg" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1;then break;fi
    sleep .2
done
docker exec -i "$pg" psql -Xq -v ON_ERROR_STOP=1 -h 127.0.0.1 -U postgres -d postgres <<'SQL'
create schema auth;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
SQL
# Keep the generated key out of the CLI argument list and shell output.
export GOTRUE_JWT_SECRET
GOTRUE_JWT_SECRET=$(openssl rand -hex 36)
auth=$(docker run -d --pull=never --network "container:$pg" --label "$test_label" \
    -e GOTRUE_JWT_SECRET \
    -e API_EXTERNAL_URL=http://127.0.0.1:9999 \
    -e GOTRUE_API_HOST=127.0.0.1 -e GOTRUE_API_PORT=9999 \
    -e GOTRUE_SITE_URL=http://localhost:4317 \
    -e GOTRUE_DB_DRIVER=postgres -e GOTRUE_DB_NAMESPACE=auth \
    -e 'GOTRUE_DB_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres?sslmode=disable&search_path=auth' \
    -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
    -e GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=true \
    -e GOTRUE_EXTERNAL_PHONE_ENABLED=true -e GOTRUE_SMS_AUTOCONFIRM=false \
    -e GOTRUE_SMS_OTP_LENGTH=6 -e GOTRUE_SMS_OTP_EXP=300 \
    -e GOTRUE_SMS_TEST_OTP=12025550193:012345 \
    -e GOTRUE_SMS_MAX_FREQUENCY=1s \
    public.ecr.aws/supabase/gotrue:v2.199.0)
unset GOTRUE_JWT_SECRET
[[ "$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$auth")" == "container:$pg" ]]
docker run --rm --pull=never --network "container:$pg" --label "$test_label" \
    --entrypoint bun "${GAMBIT_TEST_BUN_IMAGE:-oven/bun:1.4.3}" -e '
    for(let i=0;i<70;i++) {
      try { if ((await fetch("http://127.0.0.1:9999/health")).ok) process.exit(0); } catch {}
      await Bun.sleep(180);
    }
    throw Error("Offline Auth health check failed");
'
GAMBIT_OFFLINE_DB="$pg" bun --no-env-file --bun playwright test --config ogentic/playwright.config.ts --grep "SMS host"
