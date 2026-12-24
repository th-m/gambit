#!/usr/bin/env bash
# Disposable PostgreSQL only. No network, published ports, external credentials or linked project.
set -euo pipefail
cd "$(dirname "$0")/.."
id=$(docker run -d --rm --network none -e POSTGRES_HOST_AUTH_METHOD=trust \
  postgres:17.10-bookworm -c wal_level=logical)
trap 'docker rm -f "$id" >/dev/null' EXIT
for _ in {1..60}; do
  if docker exec "$id" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep .25
done
run_sql() {
  docker exec -i "$id" psql -X -q -U postgres -v ON_ERROR_STOP=1 "$@"
}

run_sql <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create schema extensions;
create extension if not exists pgcrypto with schema extensions;
create table auth.users(id uuid primary key, email text, is_anonymous boolean default false);
create function auth.uid() returns uuid language sql stable
  return nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
grant usage on schema auth to authenticated, anon, service_role;
-- Model permissive defaults so missing revokes cannot hide behind a clean PostgreSQL install.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create publication supabase_realtime;
SQL

for migration in supabase/migrations/*.sql; do
  echo "Checking $migration"
  if [[ "$migration" == *_gambit_sms_hook.sql ]]; then
    # This receipt could already have resulted in a native SMS.
    run_sql <<'SQL'
do $$ begin
  assert public.preview_authorize_sms(gen_random_uuid(), 'gambit-sms-2026-12-18-v2',
    '+12025552221', true, repeat('a',40)) = 'authorized';
end $$;
SQL
  fi
  if [[ "$migration" == *_gambit_lobby.sql ]]; then
    run_sql <<'SQL'
-- One existing active session and a previous result for that identity.
do $$
declare host uuid := 'ef1363f6-42b1-4967-9337-b6ad4221725c';
begin
  perform public.preview_game_create('OLDEND',host,'c1','{"type":"create"}','{"phase":"lobby"}');
  perform public.preview_game_advance('OLDEND',0,'{"phase":"finished"}',1,true);
  perform public.preview_game_create('OLDNEW',host,'c2','{"type":"create"}','{"phase":"lobby"}');
end $$;
SQL
  fi
  run_sql -1 -f - < "$migration"
done

# Exercise a restored legacy deployment without keeping the test fixture.
{
  echo 'begin;'
  cat <<'SQL'
insert into auth.users(id,email) values ('dccf6cb1-cb40-4965-9bbb-e99711d257f8','legacy@example.invalid'),('eb841458-fc0f-4225-9795-7bbf94c1550f','legacy2@example.invalid');
SQL
  cat ogentic/isolate-legacy.sql
  cat <<'SQL'
set plpgsql.check_asserts=on;
insert into auth.users(id,email) values ('abcffde1-d2b9-4050-a8d2-ffea5397da97','new@example.invalid');
insert into auth.users(id,email,is_anonymous)
  values ('958c39bd-e2a2-44db-91b4-0544d72b9508',null,true);
do $$ begin
  assert not exists(select from public.profiles where id='958c39bd-e2a2-44db-91b4-0544d72b9508');
  assert exists(select from public.profiles where id='abcffde1-d2b9-4050-a8d2-ffea5397da97');
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','958c39bd-e2a2-44db-91b4-0544d72b9508',false);
do $$ begin
  assert not exists(select from public.profiles);
  assert not gambit_preview.legacy_access();
  assert not exists(select from public.preview_revisions);
end $$;
select set_config('request.jwt.claim.sub','dccf6cb1-cb40-4965-9bbb-e99711d257f8',false);
do $$begin assert (select count(*) from public.profiles)=2; assert gambit_preview.legacy_access(); end$$;
select set_config('request.jwt.claim.sub','abcffde1-d2b9-4050-a8d2-ffea5397da97',false);
do $$ begin
  assert (select count(*) from public.profiles)=0;
  assert not gambit_preview.legacy_access();
  assert not has_table_privilege('authenticated','gambit_preview.legacy_members','SELECT');
  assert (select count(*) from pg_policies where policyname='preview_fence' and permissive='RESTRICTIVE')=7;
end $$;
reset role;
rollback;
SQL
} | run_sql > /dev/null
echo 'Verified legacy account separation for restored projects.'

run_sql <<'SQL'
set plpgsql.check_asserts = on;
insert into auth.users(id,email) values
  ('253c52ca-61b6-4887-b86e-20176435115b', 'host@example.test'),
  ('514d6b23-0bd6-4609-a45c-5824bd4afa24', 'guest@example.test'),
  ('586ab1e8-d2a0-4b0b-bea2-ef7ab6b64b58', 'observer@example.test');

do $$
declare rpc oid; n int := 0;
begin
  for rpc in select oid from pg_proc where pronamespace = 'public'::regnamespace
      and proname like 'preview_game_%' loop
    n := n + 1;
    assert has_function_privilege('service_role', rpc, 'execute');
    assert not has_function_privilege('anon', rpc, 'execute');
    assert not has_function_privilege('authenticated', rpc, 'execute');
  end loop;
  assert n = 7;
  insert into gambit_preview.matches(code,state,revision) values ('Q2X9MT','{}',0);
  delete from gambit_preview.matches where code='Q2X9MT';
  begin
    insert into gambit_preview.matches(code,state,revision) values ('Q2X9MTB','{}',0);
    raise exception 'Accepted a seven character code';
  exception when check_violation then null; end;
  assert exists(select from pg_publication_tables where pubname='supabase_realtime'
    and schemaname='public' and tablename='preview_revisions');
  assert not exists(select from pg_publication_tables where schemaname='gambit_preview');
end $$;

set role service_role;
do $$
declare
  host uuid := '253c52ca-61b6-4887-b86e-20176435115b';
  guest uuid := '514d6b23-0bd6-4609-a45c-5824bd4afa24';
  c jsonb := '{"type":"create","name":"Host"}';
  j jsonb := '{"type":"join","name":"Guest"}';
  created jsonb;
  joined jsonb;
  result jsonb;
begin
  for i in 1..12 loop assert public.preview_game_allow_join(guest); end loop;
  assert not public.preview_game_allow_join(guest);
  assert public.preview_game_allow_join(host);
  created := public.preview_game_create('GAMBITAA',host,'c1',c,'{"code":"GAMBITAA","revision":0}');
  assert created->>'status'='ok' and created->>'revision'='0';
  assert public.preview_game_create('GAMBITBB',host,'c1',c,'{}') = created;
  assert public.preview_game_get('GAMBITBB',null,null)->>'status'='missing';
  assert public.preview_game_create('GAMBITBB',host,'c1','{}','{}')->>'status'='id-conflict';
  assert public.preview_game_create('GAMBITAA',guest,'c2',c,'{}')->>'status'='code-conflict';
  assert public.preview_game_wait('GAMBITAA',0,'wake-0');

  joined := public.preview_game_submit('GAMBITAA',guest,'j1',j,0,'{"revision":1}',1,false,array[host,guest]);
  assert joined->>'status'='ok' and joined->>'revision'='1' and joined->>'callbackId'='wake-0';
  assert public.preview_game_submit('GAMBITAA',guest,'j1',j,0,'{}',1,false,array[host]) = joined;
  assert not has_function_privilege('authenticated','public.preview_table_presence(text,uuid)','execute');
  assert not has_function_privilege('anon','public.preview_table_presence(text,uuid)','execute');
  assert has_function_privilege('service_role','public.preview_table_presence(text,uuid)','execute');
  assert public.preview_table_presence('GAMBITAA',gen_random_uuid())='[]'::jsonb;
  assert public.preview_table_presence('GAMBITAA',host)=jsonb_build_array(host);
  assert public.preview_table_presence('GAMBITAA',host)=jsonb_build_array(host);
  assert jsonb_array_length(public.preview_table_presence('GAMBITAA',guest))=2;
  perform pg_sleep(6.05);
  assert public.preview_table_presence('GAMBITAA',host)=jsonb_build_array(host);
  assert public.preview_game_get('GAMBITAA',guest,'j1')->>'revision'='1';
  assert public.preview_game_submit('GAMBITAA',guest,'j1','{}',1,'{}',2,false,array[host])->>'status'='id-conflict';
  assert public.preview_game_submit('GAMBITAA',host,'s1','{}',0,'{}',1,false,array[host])->>'status'='stale';
  -- A losing write returns the current table and changes nothing.
  result := public.preview_game_submit('GAMBITAA',host,'s1','{}',0,'{}',1,false,array[host]);
  assert result - 'command' = joined - 'command' || '{"status":"stale"}' and result->>'command' is null;
  assert public.preview_game_get('GAMBITAA',host,'s1')->>'command' is null;
  assert public.preview_game_submit('GAMBITAA',host,'s1','{}',1,'{}',3,false,array[host])->>'status'='invalid-transition';
  assert not public.preview_game_wait('GAMBITAA',0,'late-wake');

  result := public.preview_game_advance('GAMBITAA',1,'{"revision":2,"phase":"leader"}',2,false);
  assert result->>'status'='ok' and result->>'revision'='2' and result->>'callbackId' is null;
  assert public.preview_game_advance('GAMBITAA',1,'{}',2,false)->>'status'='stale';
  assert public.preview_game_get('GAMBITAA',guest,'j1')->'command'=j;
  assert public.preview_game_get('GAMBITAA',host,'j1')->>'command' is null;
end $$;

set role anon;
do $$
begin
  begin perform * from public.preview_revisions; raise exception 'Anonymous revision access';
  exception when insufficient_privilege then null; end;
end $$;

set role authenticated;
set request.jwt.claim.sub = '586ab1e8-d2a0-4b0b-bea2-ef7ab6b64b58';
do $$
begin
  assert not exists(select from public.preview_revisions);
  begin perform public.preview_game_get('GAMBITAA',null,null); raise exception 'Authenticated snapshot access';
  exception when insufficient_privilege then null; end;
end $$;

set request.jwt.claim.sub = '514d6b23-0bd6-4609-a45c-5824bd4afa24';
do $$
begin
  assert (select count(*) from public.preview_revisions)=1;
  assert (select to_jsonb(r) from public.preview_revisions r)='{"code":"GAMBITAA","revision":2}'::jsonb;
  begin perform * from gambit_preview.matches; raise exception 'Member access to private state';
  exception when insufficient_privilege then null; end;
  begin update public.preview_revisions set revision=100; raise exception 'Member revision update';
  exception when insufficient_privilege then null; end;
end $$;

set role service_role;
do $$
begin
  assert public.preview_game_submit('GAMBITAA', '514d6b23-0bd6-4609-a45c-5824bd4afa24', 'l1',
    '{"type":"leave"}',2,'{"revision":3}',3,false,array['253c52ca-61b6-4887-b86e-20176435115b']::uuid[])->>'status'='ok';
end $$;
set role authenticated;
do $$ begin assert not exists(select from public.preview_revisions); end $$;
set request.jwt.claim.sub = '253c52ca-61b6-4887-b86e-20176435115b';
do $$ begin assert (select revision from public.preview_revisions)=3; end $$;
reset role;
SQL
echo "PostgreSQL preview migrations, duplicate commands, advancement and member isolation passed."

run_sql -1 -f - < ogentic/test-lobby.sql
# Race two different room codes under the same account.
create_once() {
  run_sql -At -v code="$1" <<'SQL'
begin;
set local role service_role;
select public.preview_game_create(:'code','dd752fcc-2a3e-4b84-a10e-3b343507b1ac',
  :'code','{"type":"create"}','{"phase":"lobby"}')->>'status';
select pg_sleep(0.25);
commit;
SQL
}
rooms=$(
  create_once RACEAA &
  create_once RACEBB &
  wait
)
[[ "$(grep -cx ok <<< "$rooms")" == 1 && "$(grep -cx active <<< "$rooms")" == 1 ]]
echo "Lobby recovery, privacy, expiry, bot takeover and concurrent admission passed."


run_sql <<'SQL'
begin;
do $$
declare
  receipt uuid := gen_random_uuid();
  v text := 'gambit-sms-2026-12-17-v1';
  sample text := '+12025550136';
  rev text := repeat('c',40);
  r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    assert not has_table_privilege(r,'gambit_preview.sms_consent','select,insert,update,delete');
    assert not has_table_privilege(r,'gambit_preview.sms_consent_key','select,insert,update,delete');
    assert has_function_privilege(r,'public.preview_record_sms_consent(uuid,text,text,boolean,text)','execute')
      = (r = 'service_role');
  end loop;
  set local role service_role;
  assert public.preview_record_sms_consent(receipt,v,sample,false,rev) = 'rejected';
  assert public.preview_record_sms_consent(receipt,v,sample,null,rev) = 'rejected';
  assert public.preview_record_sms_consent(receipt,'obsolete',sample,true,rev) = 'rejected';
  assert public.preview_record_sms_consent(receipt,v,'+12025550199',true,rev) = 'rejected';
  assert public.preview_record_sms_consent(receipt,v,sample,true,rev) = 'recorded';
  assert public.preview_record_sms_consent(receipt,v,sample,true,rev) = 'recorded';
  assert public.preview_record_sms_consent(receipt,v,sample,true,repeat('d',40)) = 'rejected';
  reset role;
  assert (select count(*) from gambit_preview.sms_consent) = 1;
  assert (select accepted and disposition = 'paused_test' and purpose = 'sign_in'
    and octet_length(recipient_hmac) = 32 and disclosure like '%Reply HELP%STOP%'
    from gambit_preview.sms_consent where request_id = receipt);
  for i in 1..29 loop
    assert public.preview_record_sms_consent(gen_random_uuid(),v,sample,true,rev) = 'recorded';
  end loop;
  assert public.preview_record_sms_consent(gen_random_uuid(),v,sample,true,rev) = 'limited';
  update gambit_preview.sms_consent set recorded_at = now() - interval '8 days';
  assert public.preview_record_sms_consent(gen_random_uuid(),v,sample,true,rev) = 'recorded';
  assert (select count(*) from gambit_preview.sms_consent) = 1;
end
$$;
rollback;
SQL
echo "SMS consent privacy, validation, deduplication, quotas and cleanup passed."

run_sql <<'SQL'
do $$
declare
  id uuid := gen_random_uuid();
  rev text := repeat('d',40);
  number text := '+12025552222';
  version text := 'gambit-sms-2026-12-18-v2';
begin
  assert not has_function_privilege('anon','public.preview_authorize_sms(uuid,text,text,boolean,text)','execute');
  assert not has_function_privilege('authenticated','public.preview_authorize_sms(uuid,text,text,boolean,text)','execute');
  assert not has_table_privilege('service_role','gambit_preview.sms_requests','select,insert,update,delete');
  assert public.preview_authorize_sms(id,version,number,false,rev) = 'rejected';
  assert public.preview_authorize_sms(id,version,'+12025550136',true,rev) = 'rejected';
  assert public.preview_authorize_sms(id,'gambit-sms-2026-12-17-v1',number,true,rev) = 'rejected';
  assert public.preview_authorize_sms(id,version,number,true,rev) = 'authorized';
  assert public.preview_authorize_sms(id,version,number,true,rev) = 'duplicate';
  assert public.preview_authorize_sms(gen_random_uuid(),version,number,true,rev) = 'limited';
  assert (select count(*) from gambit_preview.sms_requests where claim_eligible) = 1;
end $$;
SQL
echo "Live SMS consent is service-only, fresh, rate limited and non-replayable."

run_sql <<'SQL'
begin;
do $$
declare
  v text := 'gambit-sms-2026-12-18-v2';
  rev text := repeat('d',40);
  phone text := '+12025552222';
  event uuid := gen_random_uuid();
  r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    assert not has_table_privilege(r,'gambit_preview.sms_hook_claims','select,insert,update,delete');
    assert has_function_privilege(r,'public.preview_claim_sms(text,uuid,timestamptz)','execute')
      = (r = 'service_role');
  end loop;
  assert (select count(*) from gambit_preview.sms_requests where not claim_eligible) = 1;
  set local role service_role;
  assert not public.preview_claim_sms('+12025552221',event,clock_timestamp()); -- pre-migration
  assert not public.preview_claim_sms('+12025552223',event,clock_timestamp()); -- no consent
  assert not public.preview_claim_sms('12025552222',event,clock_timestamp());
  assert not public.preview_claim_sms(phone,null,clock_timestamp());
  assert not public.preview_claim_sms(phone,event,null);
  assert not public.preview_claim_sms(phone,event,clock_timestamp() + interval '2 seconds');
  reset role;
  assert not public.preview_claim_sms(phone,event,
    (select recorded_at - interval '2 seconds' from gambit_preview.sms_requests where claim_eligible));
  update gambit_preview.sms_requests set disclosure_version='obsolete' where claim_eligible;
  assert not public.preview_claim_sms(phone,event,clock_timestamp());
  update gambit_preview.sms_requests set disclosure_version=v where claim_eligible;
  assert public.preview_claim_sms(phone,event,clock_timestamp());
  assert not public.preview_claim_sms(phone,event,clock_timestamp());
  assert not public.preview_claim_sms(phone,gen_random_uuid(),clock_timestamp());
  -- A previously consumed event cannot claim a second receipt.
  assert public.preview_authorize_sms(gen_random_uuid(),v,'+12025552224',true,rev) = 'authorized';
  assert not public.preview_claim_sms('+12025552224',event,clock_timestamp());
  assert (select count(*) from gambit_preview.sms_hook_claims) = 1;
  update gambit_preview.sms_requests set recorded_at=clock_timestamp() - interval '31 seconds';
  assert not public.preview_claim_sms('+12025552224',gen_random_uuid(),clock_timestamp());
end $$;
rollback;
SQL

# Race independent hook connections against the one fresh receipt. Hold each
# transaction open briefly so the competing inserts also see it unclaimed.
claim_once() {
  run_sql -At <<'SQL'
begin;
set local role service_role;
select public.preview_claim_sms('+12025552222',gen_random_uuid(),clock_timestamp());
select pg_sleep(0.4);
commit;
SQL
}
claims=$(
  for _ in {1..4}; do
    claim_once &
  done
  wait
)
[[ "$(grep -cx t <<< "$claims")" == 1 && "$(grep -cx f <<< "$claims")" == 3 ]]
echo "SMS hook blocked missing, expired, mismatched and replayed claims. One concurrent claim won."
