-- Ten people can answer within the same second. Each losing write used to reload the
-- room and try again, which held API requests open while others were refused.
-- Only submit_room changes. Older API versions ignore the added fields, and the
-- current API falls back to a reload when they are absent, so either can deploy first.
create or replace function gambit_preview.submit_room(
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
  if result->>'status' = 'stale' then
    -- This caller already queued behind the write that beat it. Hand back the
    -- table it must answer now instead of making it load the room again.
    select gambit_preview.snapshot(m) || jsonb_build_object('status','stale') into result
      from gambit_preview.matches m where code = p_code;
  end if;
  return gambit_preview.with_contacts(p_code,result);
end $$;
