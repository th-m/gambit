-- Heartbeats never wake realtime subscribers or rewrite the game checkpoint.
create table gambit_preview.table_presence (
  code text not null references gambit_preview.matches(code) on delete cascade,
  actor uuid not null,
  seen timestamptz not null,
  primary key(code, actor)
);
alter table gambit_preview.table_presence enable row level security;
revoke all on gambit_preview.table_presence from public, anon, authenticated;

create function public.preview_table_presence(p_code text, p_actor uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from gambit_preview.members where code=p_code and actor=p_actor)
    then return '[]'::jsonb;
  end if;
  insert into gambit_preview.table_presence(code,actor,seen)
  values(p_code,p_actor,clock_timestamp())
  on conflict(code,actor) do update set seen=excluded.seen;
  return (select coalesce(jsonb_agg(actor),'[]'::jsonb)
    from gambit_preview.table_presence where code=p_code and seen>clock_timestamp()-interval '6 seconds');
end;
$$;
revoke all on function public.preview_table_presence(text,uuid) from public, anon, authenticated;
grant execute on function public.preview_table_presence(text,uuid) to service_role;
