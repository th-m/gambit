-- One-time guard for the dormant Gambit database. Apply in the same
-- transaction as the preview schema, before allowing preview signups.
-- Existing users keep their legacy access. Accounts created after the
-- snapshot have no access to the original app's tables, in either direction.
lock table public.profiles in share row exclusive mode;
create table gambit_preview.legacy_members (
  id uuid primary key references auth.users(id) on delete cascade
);
alter table gambit_preview.legacy_members enable row level security;
revoke all on gambit_preview.legacy_members from public, anon, authenticated, service_role;
insert into gambit_preview.legacy_members (id)
select id from public.profiles;

create function gambit_preview.legacy_access(p_profile uuid default null)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from gambit_preview.legacy_members where id = (select auth.uid()))
     and (p_profile is null or exists (
       select 1 from gambit_preview.legacy_members where id = p_profile
     ))
$$;
revoke execute on function gambit_preview.legacy_access(uuid) from public, anon, service_role;
grant execute on function gambit_preview.legacy_access(uuid) to authenticated;

create policy preview_fence on public.profiles as restrictive for all to authenticated
  using (gambit_preview.legacy_access(id))
  with check (gambit_preview.legacy_access(id));

do $$
declare
  target text;
begin
  foreach target in array array[
    'gambit_games', 'gambit_players', 'gambit_game_actions',
    'gambit_game_logs', 'gambit_game_modifiers', 'gambit_player_statuses'
  ] loop
    execute format(
      'create policy preview_fence on public.%I as restrictive for all to authenticated
       using ((select gambit_preview.legacy_access()))
       with check ((select gambit_preview.legacy_access()))',
      target
    );
  end loop;
end
$$;
