-- Existing invitations stay valid. The primary key still arbitrates competing creates.
alter table gambit_preview.matches
  drop constraint matches_code_check,
  add constraint matches_code_check check (code ~ '^([A-Z2-9]{6}|[A-Z2-9]{8})$');

-- One row per caller across all Lambda instances. Never record guesses.
create table gambit_preview.join_limits (
  actor uuid primary key references auth.users(id) on delete cascade,
  started_at timestamptz not null,
  attempts integer not null
);
alter table gambit_preview.join_limits enable row level security;
revoke all on gambit_preview.join_limits from public, anon, authenticated, service_role;

create function public.preview_game_allow_join(p_actor uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  moment timestamptz := clock_timestamp();
  cutoff timestamptz := moment - interval '1 minute';
  used integer;
begin
  insert into gambit_preview.join_limits as limits (actor, started_at, attempts)
  values (p_actor, moment, 1)
  on conflict (actor) do update
    set attempts = case when limits.started_at <= cutoff then 1 else least(limits.attempts + 1, 13) end,
        started_at = case when limits.started_at <= cutoff then moment else limits.started_at end
  returning attempts into used;
  return used <= 12;
end
$$;
revoke execute on function public.preview_game_allow_join(uuid) from public, anon, authenticated;
grant execute on function public.preview_game_allow_join(uuid) to service_role;
