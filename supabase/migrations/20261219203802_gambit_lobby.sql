-- Keep the original revision and command receipts. Only current participation
-- and a temporary bot handoff belong to this table. Completed games keep their
-- members for results, but never hold the player's active-room slot.
alter table gambit_preview.matches add column lobby_expires_at timestamptz;
update gambit_preview.matches set lobby_expires_at = clock_timestamp() + interval '2 hours'
 where not finished and state->>'phase' = 'lobby';

create table gambit_preview.participation (
  actor uuid primary key,
  code text not null references gambit_preview.matches(code) on delete cascade,
  reclaimable boolean not null default false,
  contact text check (contact is null or (length(contact) between 1 and 512 and not reclaimable))
);
create index participation_code on gambit_preview.participation(code);
alter table gambit_preview.participation enable row level security;
revoke all on gambit_preview.participation from public, anon, authenticated, service_role;

-- Don't arbitrarily pick one of multiple old games. Protect the snapshot until
-- activation so no old-style admission can race the backfill.
lock table gambit_preview.members in share row exclusive mode;
do $$
begin
  if exists (
    select 1 from gambit_preview.members m join gambit_preview.matches g using (code)
    where not g.finished group by m.actor having count(*) > 1
  ) then
    raise exception 'Review multiple unfinished Gambit memberships before enabling lobby recovery';
  end if;
end $$;
insert into gambit_preview.participation(actor, code)
  select m.actor, m.code from gambit_preview.members m
  join gambit_preview.matches g using (code) where not g.finished;

-- The workflow and player commands can each finish a game. The trigger covers
-- both paths, including a previously published workflow still in flight.
create function gambit_preview.track_room() returns trigger language plpgsql
set search_path = '' as $$
begin
  -- A Lambda pinned to older rules silently drops the added fields on
  -- serialization. Never let it erase a handoff, reservation or timer.
  if tg_op = 'UPDATE' and old.state ? 'host_member' and not (new.state ? 'host_member') then
    raise check_violation using message = 'Gambit requires an updated game writer';
  end if;
  if new.finished then
    delete from gambit_preview.participation where code = new.code;
    new.lobby_expires_at := null;
  elsif new.state->>'phase' = 'lobby' then
    new.lobby_expires_at := clock_timestamp() + interval '2 hours';
  else
    new.lobby_expires_at := null;
    update gambit_preview.participation set contact = null
      where code = new.code and contact is not null;
  end if;
  return new;
end $$;
revoke execute on function gambit_preview.track_room() from public, anon, authenticated, service_role;
create trigger track_room before insert or update of revision on gambit_preview.matches
for each row execute function gambit_preview.track_room();

-- Membership checks stop at the actual expiry, even before lazy cleanup.
create or replace function gambit_preview.is_member(p_code text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from gambit_preview.members m join gambit_preview.matches g using (code)
    where m.code = p_code and actor = (select auth.uid())
      and (g.lobby_expires_at is null or g.lobby_expires_at > statement_timestamp())
  )
$$;

-- Keep the expired row as a tombstone so a retry or old code cannot resurrect
-- a room. Lock and recheck only expired matches on the read path.
create function gambit_preview.expired(p_code text) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform 1 from gambit_preview.matches
    where code = p_code and lobby_expires_at <= clock_timestamp() for update;
  if not found then return false; end if;
  delete from gambit_preview.participation where code = p_code;
  delete from gambit_preview.members where code = p_code;
  return true;
end $$;
revoke execute on function gambit_preview.expired(text) from public, anon, authenticated, service_role;

create function gambit_preview.active_room(p_actor uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare seat gambit_preview.participation;
begin
  select * into seat from gambit_preview.participation where actor = p_actor;
  if not found then return jsonb_build_object('code',null); end if;
  if gambit_preview.expired(seat.code) then
    return jsonb_build_object('code',null,'expired',true);
  end if;
  if seat.reclaimable then return jsonb_build_object('code',null,'rejoin',seat.code); end if;
  return jsonb_build_object('code',seat.code);
end $$;

-- Reuse the previous atomic revision and receipt handling. Move the old entry
-- points out of the exposed schema and prevent callers bypassing the new checks.
alter function public.preview_game_create(text,uuid,text,jsonb,jsonb) set schema gambit_preview;
alter function public.preview_game_submit(text,uuid,text,jsonb,bigint,jsonb,bigint,boolean,uuid[]) set schema gambit_preview;
alter function public.preview_game_get(text,uuid,text) set schema gambit_preview;
revoke execute on function gambit_preview.preview_game_create(text,uuid,text,jsonb,jsonb),
  gambit_preview.preview_game_submit(text,uuid,text,jsonb,bigint,jsonb,bigint,boolean,uuid[]),
  gambit_preview.preview_game_get(text,uuid,text)
from public, anon, authenticated, service_role;

-- Keep temporary contacts outside the serialized game, command payloads, event
-- stream and Realtime. Only the API projects these onto unconfirmed seats.
create function gambit_preview.with_contacts(p_code text, result jsonb)
returns jsonb language sql stable set search_path = '' as $$
  select case when result->'state'->>'phase' = 'lobby' then
    result || jsonb_build_object('labels',coalesce((
      select jsonb_object_agg(actor::text,contact) from gambit_preview.participation
       where code = p_code and contact is not null
    ),'{}'::jsonb))
  else result end
$$;
revoke execute on function gambit_preview.with_contacts(text,jsonb) from public, anon, authenticated, service_role;

create function gambit_preview.read_room(p_code text,p_actor uuid,p_command_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if gambit_preview.expired(p_code) then return jsonb_build_object('status','expired'); end if;
  return gambit_preview.with_contacts(p_code,
    gambit_preview.preview_game_get(p_code,p_actor,p_command_id));
end $$;

create function gambit_preview.create_room(
  p_code text, p_actor uuid, p_command_id text, p_command jsonb, p_state jsonb, p_contact text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  prior text;
  result jsonb;
begin
  -- Serialize the same identity across different room codes and command IDs.
  perform pg_advisory_xact_lock(hashtextextended(p_actor::text, 731));
  select code into prior from gambit_preview.creates
    where actor = p_actor and command_id = p_command_id;
  if prior is not null then
    if gambit_preview.expired(prior) then return jsonb_build_object('status','expired'); end if;
  elsif gambit_preview.active_room(p_actor)->>'code' is not null then
    return jsonb_build_object('status','active');
  end if;
  result := gambit_preview.preview_game_create(p_code,p_actor,p_command_id,p_command,p_state);
  if prior is null and result->>'status' = 'ok' then
    -- A successful new admission replaces any previous right to reclaim.
    insert into gambit_preview.participation(actor,code,contact)
      values(p_actor,p_code,p_contact)
      on conflict(actor) do update set code = excluded.code, contact = excluded.contact,
        reclaimable = false;
  end if;
  return gambit_preview.with_contacts(coalesce(prior,p_code),result);
end $$;

create function gambit_preview.submit_room(
  p_code text, p_actor uuid, p_command_id text, p_command jsonb, p_from_revision bigint,
  p_state jsonb, p_revision bigint, p_finished boolean, p_members uuid[], p_contact text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  kind text := p_command->>'type';
  old_phase text;
  active jsonb;
  result jsonb;
  replay boolean;
begin
  if kind in ('join','rejoin') then
    perform pg_advisory_xact_lock(hashtextextended(p_actor::text, 731));
    active := gambit_preview.active_room(p_actor);
  end if;
  select state->>'phase' into old_phase from gambit_preview.matches where code = p_code for update;
  if not found then return jsonb_build_object('status','missing'); end if;
  if gambit_preview.expired(p_code) then return jsonb_build_object('status','expired'); end if;
  select exists(select from gambit_preview.receipts where code = p_code
    and actor = p_actor and command_id = p_command_id) into replay;
  if not replay then
    if active->>'code' is not null then return jsonb_build_object('status','active'); end if;
    if kind = 'rejoin' and active->>'rejoin' is distinct from p_code then
      return jsonb_build_object('status','missing');
    end if;
  end if;
  result := gambit_preview.preview_game_submit(p_code,p_actor,p_command_id,p_command,
    p_from_revision,p_state,p_revision,p_finished,p_members);
  if not replay and result->>'status' = 'ok' and not p_finished and p_revision <> p_from_revision then
    if kind in ('join','rejoin') and p_actor = any(p_members) then
      insert into gambit_preview.participation(actor,code,contact)
        values(p_actor,p_code,case when kind = 'join' then p_contact end)
        on conflict(actor) do update set code = excluded.code, contact = excluded.contact,
          reclaimable = false;
    elsif kind = 'leave' and old_phase in ('leader','team','mission','final') then
      update gambit_preview.participation set reclaimable = true, contact = null
        where actor = p_actor and code = p_code;
    elsif kind = 'confirm' then
      update gambit_preview.participation set contact = null
        where actor = p_actor and code = p_code;
    end if;
    -- Covers voluntary lobby leave, host removal and displaced waiters.
    delete from gambit_preview.participation
      where code = p_code and not reclaimable and not (actor = any(p_members));
  end if;
  return gambit_preview.with_contacts(p_code,result);
end $$;

-- Only service-role calls may reach the privileged private implementations.
-- The optional final parameter keeps older API callers working during rollout.
grant usage on schema gambit_preview to service_role;
create function public.preview_game_active(p_actor uuid) returns jsonb
  language sql security invoker set search_path = ''
  as $$ select gambit_preview.active_room(p_actor) $$;
create function public.preview_game_get(p_code text, p_actor uuid, p_command_id text) returns jsonb
  language sql security invoker set search_path = ''
  as $$ select gambit_preview.read_room(p_code,p_actor,p_command_id) $$;
create function public.preview_game_create(
  p_code text, p_actor uuid, p_command_id text, p_command jsonb, p_state jsonb,
  p_contact text default null
) returns jsonb language sql security invoker set search_path = ''
  as $$ select gambit_preview.create_room(p_code,p_actor,p_command_id,p_command,p_state,p_contact) $$;
create function public.preview_game_submit(
  p_code text, p_actor uuid, p_command_id text, p_command jsonb, p_from_revision bigint,
  p_state jsonb, p_revision bigint, p_finished boolean, p_members uuid[],
  p_contact text default null
) returns jsonb language sql security invoker set search_path = ''
  as $$ select gambit_preview.submit_room(p_code,p_actor,p_command_id,p_command,
      p_from_revision,p_state,p_revision,p_finished,p_members,p_contact) $$;

revoke execute on function gambit_preview.active_room(uuid),
  gambit_preview.read_room(text,uuid,text),
  gambit_preview.create_room(text,uuid,text,jsonb,jsonb,text),
  gambit_preview.submit_room(text,uuid,text,jsonb,bigint,jsonb,bigint,boolean,uuid[],text),
  public.preview_game_active(uuid),
  public.preview_game_get(text,uuid,text),
  public.preview_game_create(text,uuid,text,jsonb,jsonb,text),
  public.preview_game_submit(text,uuid,text,jsonb,bigint,jsonb,bigint,boolean,uuid[],text)
from public, anon, authenticated;
grant execute on function gambit_preview.active_room(uuid),
  gambit_preview.read_room(text,uuid,text),
  gambit_preview.create_room(text,uuid,text,jsonb,jsonb,text),
  gambit_preview.submit_room(text,uuid,text,jsonb,bigint,jsonb,bigint,boolean,uuid[],text),
  public.preview_game_active(uuid),
  public.preview_game_get(text,uuid,text),
  public.preview_game_create(text,uuid,text,jsonb,jsonb,text),
  public.preview_game_submit(text,uuid,text,jsonb,bigint,jsonb,bigint,boolean,uuid[],text)
to service_role;

notify pgrst, 'reload schema';
