set plpgsql.check_asserts = on;
do $$
declare
  r text;
  host uuid := gen_random_uuid();
  guest uuid := gen_random_uuid();
  c jsonb := '{"type":"create"}';
  j jsonb := '{"type":"join"}';
  lobby jsonb := '{"phase":"lobby"}';
  game jsonb := '{"phase":"leader"}';
  done jsonb := '{"phase":"finished"}';
  email text := 'long.game.runner.username@example.invalid';
  phone text := '+12025550199';
  result jsonb;
  cutoff timestamptz;
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    assert not has_table_privilege(r,'gambit_preview.participation','select,insert,update,delete');
    assert not has_function_privilege(r,'gambit_preview.preview_game_create(text,uuid,text,jsonb,jsonb)','execute');
    assert not has_function_privilege(r,'gambit_preview.preview_game_submit(text,uuid,text,jsonb,bigint,jsonb,bigint,boolean,uuid[])','execute');
    assert not has_function_privilege(r,'gambit_preview.preview_game_get(text,uuid,text)','execute');
    assert has_function_privilege(r,'gambit_preview.active_room(uuid)','execute') = (r='service_role');
  end loop;

  -- Pre-migration history survives. Do not allow old serializers to lose
  -- fields once a game has adopted the new rules.
  assert public.preview_game_active('ef1363f6-42b1-4967-9337-b6ad4221725c')->>'code'='OLDNEW';
  assert (select lobby_expires_at is not null from gambit_preview.matches where code='OLDNEW');
  assert (select lobby_expires_at is null from gambit_preview.matches where code='OLDEND');
  assert public.preview_game_advance('OLDNEW',0,'{"phase":"leader","host_member":1}',1,false)->>'status'='ok';
  begin
    perform public.preview_game_advance('OLDNEW',1,game,2,false);
    raise exception 'Legacy workflow overwrote a new room';
  exception when check_violation then null; end;
  begin
    perform public.preview_game_submit('OLDNEW',host,'stale','{"type":"vote"}',1,game,2,false,array[host]);
    raise exception 'Legacy API overwrote a new room';
  exception when check_violation then null; end;
  assert public.preview_game_get('OLDNEW',host,'stale')->>'command' is null;
  assert public.preview_game_get('OLDNEW',null,null)->>'revision'='1';

  set local role service_role;
  result := public.preview_game_create('ROOMAA',host,'c1',c,lobby,email);
  assert result->'labels'->>host::text = email;
  assert public.preview_game_active(host) = '{"code":"ROOMAA"}'::jsonb;
  assert public.preview_game_create('ROOMBB',host,'c2',c,lobby)->>'status' = 'active';
  reset role;
  select lobby_expires_at into cutoff from gambit_preview.matches where code='ROOMAA';
  assert cutoff between now() + interval '2 hours' and clock_timestamp() + interval '2 hours';
  set local role service_role;
  assert public.preview_game_create('ROOMBB',host,'c1',c,lobby,phone) = result;
  assert public.preview_game_wait('ROOMAA',0,'wake');
  assert public.preview_game_get('ROOMAA',null,null)->'labels'->>host::text = email;
  reset role;
  assert (select lobby_expires_at=cutoff from gambit_preview.matches where code='ROOMAA');
  set local role service_role;
  -- Waiters count toward the one-room limit. Only the service gets the map.
  result := public.preview_game_submit('ROOMAA',guest,'j',j,0,lobby,1,false,array[host,guest],phone);
  assert result->'labels' = jsonb_build_object(host::text,email,guest::text,phone);
  assert public.preview_game_active(guest)->>'code' = 'ROOMAA';
  assert public.preview_game_create('ROOMCC',guest,'c',c,lobby)->>'status' = 'active';
  reset role;
  assert (select lobby_expires_at>cutoff from gambit_preview.matches where code='ROOMAA');
  assert (select state=lobby from gambit_preview.matches where code='ROOMAA');
  assert (select command=c from gambit_preview.creates where code='ROOMAA');
  assert (select command=j from gambit_preview.receipts where code='ROOMAA');
  assert not exists(select from gambit_preview.events e where code='ROOMAA'
    and (e.result::text like '%@%' or e.result::text like '%+1202%'));

  result := public.preview_game_submit('ROOMAA',host,'confirm','{"type":"confirm"}',1,lobby,2,false,array[host,guest]);
  assert result->'labels' = jsonb_build_object(guest::text,phone);
  assert (select contact is null from gambit_preview.participation where actor=host);
  assert public.preview_game_submit('ROOMAA',host,'kick','{"type":"remove"}',2,lobby,3,false,array[host])->>'status'='ok';
  assert public.preview_game_active(guest) = '{"code":null}'::jsonb;
  assert public.preview_game_submit('ROOMAA',guest,'j',j,0,lobby,1,false,array[host,guest],phone)->'labels'='{}'::jsonb;
  assert public.preview_game_active(guest) = '{"code":null}'::jsonb;
  assert public.preview_game_submit('ROOMAA',guest,'j2',j,3,lobby,4,false,array[host,guest],phone)->>'status'='ok';

  -- Elapsed lobby lifetime hides Realtime rows even before cleanup.
  perform set_config('request.jwt.claim.sub',host::text,true);
  assert gambit_preview.is_member('ROOMAA');
  update gambit_preview.matches set lobby_expires_at=now()-interval '1 minute' where code='ROOMAA';
  assert not gambit_preview.is_member('ROOMAA');
  assert public.preview_game_active(host) = '{"code":null,"expired":true}'::jsonb;
  assert not exists(select from gambit_preview.participation where code='ROOMAA');
  assert not exists(select from gambit_preview.members where code='ROOMAA');
  assert public.preview_game_get('ROOMAA',guest,null)->>'status'='expired';
  assert public.preview_game_submit('ROOMAA',host,'s','{"type":"start"}',4,game,5,false,array[host,guest])->>'status'='expired';
  assert public.preview_game_create('ROOMBB',host,'c1',c,lobby)->>'status'='expired';

  -- A successful admission elsewhere supersedes the right to reclaim a seat.
  assert public.preview_game_create('ROOMBB',host,'c2',c,lobby,email)->>'status'='ok';
  assert public.preview_game_submit('ROOMBB',guest,'j',j,0,lobby,1,false,array[host,guest],phone)->>'status'='ok';
  assert public.preview_game_submit('ROOMBB',host,'s','{"type":"start"}',1,game,2,false,array[host,guest])->>'status'='ok';
  assert (select lobby_expires_at is null from gambit_preview.matches where code='ROOMBB');
  assert not exists(select from gambit_preview.participation where code='ROOMBB' and contact is not null);
  assert public.preview_game_submit('ROOMBB',guest,'l','{"type":"leave"}',2,game,3,false,array[host])->>'status'='ok';
  assert public.preview_game_active(guest) = '{"code":null,"rejoin":"ROOMBB"}'::jsonb;
  assert public.preview_game_submit('ROOMBB',gen_random_uuid(),'r','{"type":"rejoin"}',3,game,4,false,array[host,guest])->>'status'='missing';
  assert public.preview_game_create('ROOMBB',guest,'c',c,lobby)->>'status'='code-conflict';
  assert public.preview_game_submit('ROOMBB',guest,'r','{"type":"rejoin"}',3,game,4,false,array[host,guest])->>'status'='ok';
  assert public.preview_game_active(guest) = '{"code":"ROOMBB"}'::jsonb;
  assert public.preview_game_submit('ROOMBB',guest,'l2','{"type":"leave"}',4,game,5,false,array[host])->>'status'='ok';
  assert public.preview_game_create('ROOMCC',guest,'c',c,lobby)->>'status'='ok';
  assert public.preview_game_submit('ROOMCC',guest,'l','{"type":"leave"}',0,done,1,true,array[]::uuid[])->>'status'='ok';
  assert public.preview_game_active(guest) = '{"code":null}'::jsonb;
  assert public.preview_game_submit('ROOMBB',guest,'r2','{"type":"rejoin"}',5,game,6,false,array[host,guest])->>'status'='missing';
  -- Terminal workflow updates release players too, without removing results.
  assert public.preview_game_advance('ROOMBB',5,done,6,true)->>'status'='ok';
  assert public.preview_game_active(host) = '{"code":null}'::jsonb;
  assert gambit_preview.is_member('ROOMBB');
  assert public.preview_game_create('ROOMDD',host,'c3',c,lobby)->>'status'='ok';
  update gambit_preview.matches set lobby_expires_at=now()-interval '2 hours' where code='ROOMDD';
  assert public.preview_game_create('ROOMEE',host,'c4',c,lobby)->>'status'='ok';
end $$;
