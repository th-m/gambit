// New, empty production Supabase project ONLY. Emit reviewable SQL, never connect.
// The old app's public tables and profile trigger are intentionally excluded.
// The game adapter uses the established gambit_preview namespace in each database.
import {readFileSync} from "node:fs";
import {join} from "node:path";

const files = [
  "20261216230736_gambit_preview_runtime.sql",
  "20261217003116_gambit_short_codes.sql",
  "20261217212000_gambit_sms_consent.sql",
  "20261218163000_gambit_sms_requests.sql",
  "20261218172000_gambit_sms_hook.sql",
  "20261219203802_gambit_lobby.sql",
];
const mode = process.argv[2];
if (!["--rehearse", "--install"].includes(mode) || process.argv.length !== 3) {
  throw Error("Select --rehearse (rollback) or --install (commit) for a new project.");
}
const statements = files.map(file => {
  const body = readFileSync(join(import.meta.dir, "../supabase/migrations", file), "utf8");
  if (!body.trim() || body.includes("$gambit_migration$")) throw Error("Invalid migration");
  const version = file.slice(0, 14), name = file.slice(15, -4);
  return body + "\ninsert into supabase_migrations.schema_migrations(version,name,statements) values ('" +
    version + "','" + name + "',array[$gambit_migration$" + body + "$gambit_migration$]);";
});
console.log(`begin;
set local lock_timeout = '5s';
select pg_advisory_xact_lock(961238056);
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (
  version text primary key, statements text[], name text
);
do $$ begin
  if exists(select from auth.users) or exists(select from supabase_migrations.schema_migrations)
    or to_regnamespace('gambit_preview') is not null
    or exists(select from pg_tables where schemaname='public') then
    raise exception 'Expected a fresh Supabase project';
  end if;
end $$;
create extension if not exists pgcrypto with schema extensions;
${statements.join("\n")}
do $$ declare rpc oid; n int := 0;
begin
  for rpc in select oid from pg_proc where pronamespace='public'::regnamespace
      and proname like 'preview_game_%' loop
    n := n + 1;
    if has_function_privilege('anon',rpc,'execute')
      or has_function_privilege('authenticated',rpc,'execute')
      or not has_function_privilege('service_role',rpc,'execute') then
      raise exception 'Unexpected game RPC grant';
    end if;
  end loop;
  if n <> 7 or not exists(select from pg_publication_tables where pubname='supabase_realtime'
      and schemaname='public' and tablename='preview_revisions')
      or exists(select from pg_publication_tables where schemaname='gambit_preview')
      or not exists(select from pg_policies where schemaname='public'
        and tablename='preview_revisions' and policyname='preview_revisions_member_read')
      or not (select relrowsecurity from pg_class where oid='public.preview_revisions'::regclass)
      or has_table_privilege('anon','public.preview_revisions','select') then
    raise exception 'Unexpected game or Realtime permissions';
  end if;
end $$;
notify pgrst, 'reload schema';
${mode === "--install" ? "commit;" : "rollback;"}`);
