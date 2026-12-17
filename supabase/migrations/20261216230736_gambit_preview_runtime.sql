create schema gambit_preview;
revoke all on schema gambit_preview from public, anon, authenticated, service_role;
grant usage on schema gambit_preview to authenticated;

create table gambit_preview.matches (
  code text primary key check (code ~ '^[A-Z2-9]{8}$'),
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  revision bigint not null check (revision >= 0),
  finished boolean not null default false,
  callback_id text
);

create table gambit_preview.members (
  code text not null references gambit_preview.matches(code) on delete cascade,
  actor uuid not null,
  primary key (code, actor)
);

create table gambit_preview.receipts (
  code text not null references gambit_preview.matches(code) on delete cascade,
  actor uuid not null,
  command_id text not null check (length(command_id) between 1 and 128),
  command jsonb not null,
  primary key (code, actor, command_id)
);

create table gambit_preview.creates (
  actor uuid not null,
  command_id text not null check (length(command_id) between 1 and 128),
  command jsonb not null,
  code text not null references gambit_preview.matches(code) on delete cascade,
  primary key (actor, command_id)
);

create table gambit_preview.events (
  code text not null references gambit_preview.matches(code) on delete cascade,
  revision bigint not null check (revision >= 0),
  kind text not null check (kind in ('created', 'command', 'advanced')),
  actor uuid,
  command_id text,
  result jsonb not null,
  primary key (code, revision)
);

alter table gambit_preview.events enable row level security;
alter table gambit_preview.matches enable row level security;
alter table gambit_preview.members enable row level security;
alter table gambit_preview.receipts enable row level security;
alter table gambit_preview.creates enable row level security;
revoke all on all tables in schema gambit_preview from public, anon, authenticated, service_role;

create table public.preview_revisions (
  code text primary key references gambit_preview.matches(code) on delete cascade,
  revision bigint not null check (revision >= 0)
);

alter table public.preview_revisions enable row level security;
revoke all on public.preview_revisions from public, anon, authenticated, service_role;
grant select on public.preview_revisions to authenticated;

create function gambit_preview.is_member(p_code text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from gambit_preview.members
    where code = p_code and actor = (select auth.uid())
  )
$$;

revoke execute on function gambit_preview.is_member(text) from public, anon, service_role;
grant execute on function gambit_preview.is_member(text) to authenticated;

create policy preview_revisions_member_read on public.preview_revisions
for select to authenticated using (gambit_preview.is_member(code));

do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.preview_revisions;
  end if;
end
$$;

create function gambit_preview.snapshot(p_match gambit_preview.matches, p_command jsonb default null)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'status', 'ok', 'state', p_match.state, 'revision', p_match.revision,
    'finished', p_match.finished, 'callbackId', p_match.callback_id, 'command', p_command
  )
$$;

revoke execute on function gambit_preview.snapshot(gambit_preview.matches, jsonb)
from public, anon, authenticated, service_role;

create function gambit_preview.record_revision(
  p_code text, p_revision bigint, p_kind text, p_state jsonb,
  p_actor uuid default null, p_command_id text default null
)
returns void language plpgsql set search_path = ''
as $$
begin
  insert into gambit_preview.events (code, revision, kind, actor, command_id, result)
  values (p_code, p_revision, p_kind, p_actor, p_command_id, jsonb_build_object(
    'phase', p_state -> 'phase', 'round', p_state -> 'round', 'good', p_state -> 'good',
    'evil', p_state -> 'evil', 'outcome', p_state -> 'outcome', 'lastLog', p_state -> 'log' -> -1
  ));
  insert into public.preview_revisions (code, revision) values (p_code, p_revision)
  on conflict (code) do update set revision = excluded.revision;
end
$$;

revoke execute on function gambit_preview.record_revision(text, bigint, text, jsonb, uuid, text)
from public, anon, authenticated, service_role;

create function public.preview_game_get(p_code text, p_actor uuid, p_command_id text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select gambit_preview.snapshot(m, r.command)
    from gambit_preview.matches m
    left join gambit_preview.receipts r
      on r.code = m.code and r.actor = p_actor and r.command_id = p_command_id
    where m.code = p_code
  ), jsonb_build_object('status', 'missing'))
$$;

create function public.preview_game_create(
  p_code text, p_actor uuid, p_command_id text, p_command jsonb, p_state jsonb
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  receipt gambit_preview.creates;
  match_row gambit_preview.matches;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text || ':' || p_command_id, 0));
  select * into receipt from gambit_preview.creates where actor = p_actor and command_id = p_command_id;
  if found then
    if receipt.command <> p_command then return jsonb_build_object('status', 'id-conflict'); end if;
    select * into strict match_row from gambit_preview.matches where code = receipt.code;
    return gambit_preview.snapshot(match_row, p_command);
  end if;

  insert into gambit_preview.matches (code, state, revision)
  values (p_code, p_state, 0) on conflict (code) do nothing returning * into match_row;
  if not found then return jsonb_build_object('status', 'code-conflict'); end if;

  insert into gambit_preview.creates (actor, command_id, command, code)
  values (p_actor, p_command_id, p_command, p_code);
  insert into gambit_preview.members (code, actor) values (p_code, p_actor);
  perform gambit_preview.record_revision(p_code, 0, 'created', p_state, p_actor, p_command_id);
  return gambit_preview.snapshot(match_row, p_command);
end
$$;

create function public.preview_game_submit(
  p_code text, p_actor uuid, p_command_id text, p_command jsonb,
  p_from_revision bigint, p_state jsonb, p_revision bigint, p_finished boolean, p_members uuid[]
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  match_row gambit_preview.matches;
  previous_command jsonb;
begin
  select * into match_row from gambit_preview.matches where code = p_code for update;
  if not found then return jsonb_build_object('status', 'missing'); end if;

  select command into previous_command from gambit_preview.receipts
  where code = p_code and actor = p_actor and command_id = p_command_id;
  if found then
    if previous_command <> p_command then return jsonb_build_object('status', 'id-conflict'); end if;
    return gambit_preview.snapshot(match_row, previous_command);
  end if;

  if match_row.revision <> p_from_revision then return jsonb_build_object('status', 'stale'); end if;
  if match_row.finished then return jsonb_build_object('status', 'finished'); end if;
  if p_revision < p_from_revision or p_revision - p_from_revision > 1
     or (p_revision = p_from_revision and (p_state <> match_row.state or p_finished <> match_row.finished)) then
    return jsonb_build_object('status', 'invalid-transition');
  end if;

  insert into gambit_preview.receipts (code, actor, command_id, command)
  values (p_code, p_actor, p_command_id, p_command);
  if p_revision <> p_from_revision then
    update gambit_preview.matches set state = p_state, revision = p_revision, finished = p_finished
    where code = p_code returning * into match_row;
    delete from gambit_preview.members where code = p_code and not (actor = any(p_members));
    insert into gambit_preview.members (code, actor)
    select p_code, member from unnest(p_members) as member
    on conflict do nothing;
    perform gambit_preview.record_revision(p_code, p_revision, 'command', p_state, p_actor, p_command_id);
  end if;
  return gambit_preview.snapshot(match_row, p_command);
end
$$;

create function public.preview_game_advance(
  p_code text, p_from_revision bigint, p_state jsonb, p_revision bigint, p_finished boolean
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  match_row gambit_preview.matches;
begin
  select * into match_row from gambit_preview.matches where code = p_code for update;
  if not found then return jsonb_build_object('status', 'missing'); end if;
  if match_row.revision <> p_from_revision then return jsonb_build_object('status', 'stale'); end if;
  if p_revision <= p_from_revision or p_revision - p_from_revision <> 1 or match_row.finished then
    return jsonb_build_object('status', 'invalid-transition');
  end if;

  update gambit_preview.matches
  set state = p_state, revision = p_revision, finished = p_finished, callback_id = null
  where code = p_code returning * into match_row;
  perform gambit_preview.record_revision(p_code, p_revision, 'advanced', p_state);
  return gambit_preview.snapshot(match_row);
end
$$;

create function public.preview_game_wait(p_code text, p_revision bigint, p_callback_id text)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  update gambit_preview.matches set callback_id = p_callback_id
  where code = p_code and revision = p_revision and not finished;
  return found;
end
$$;

revoke execute on function public.preview_game_get(text, uuid, text) from public, anon, authenticated;
revoke execute on function public.preview_game_create(text, uuid, text, jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.preview_game_submit(text, uuid, text, jsonb, bigint, jsonb, bigint, boolean, uuid[]) from public, anon, authenticated;
revoke execute on function public.preview_game_advance(text, bigint, jsonb, bigint, boolean) from public, anon, authenticated;
revoke execute on function public.preview_game_wait(text, bigint, text) from public, anon, authenticated;

grant execute on function public.preview_game_get(text, uuid, text) to service_role;
grant execute on function public.preview_game_create(text, uuid, text, jsonb, jsonb) to service_role;
grant execute on function public.preview_game_submit(text, uuid, text, jsonb, bigint, jsonb, bigint, boolean, uuid[]) to service_role;
grant execute on function public.preview_game_advance(text, bigint, jsonb, bigint, boolean) to service_role;
grant execute on function public.preview_game_wait(text, bigint, text) to service_role;
