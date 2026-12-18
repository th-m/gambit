-- Keep paused proof records separate. Nothing in this table is a delivery queue.
create table gambit_preview.sms_requests (
  request_id uuid primary key,
  recorded_at timestamptz not null,
  recipient_hmac bytea not null check (octet_length(recipient_hmac) = 32),
  disclosure_version text not null,
  disclosure text not null,
  accepted boolean not null check (accepted),
  source_path text not null check (source_path = '/sms-preview'),
  purpose text not null check (purpose = 'sign_in'),
  release text not null check (release ~ '^[a-f0-9]{40}$')
);
create index sms_requests_by_recipient on gambit_preview.sms_requests (recipient_hmac, recorded_at);
create index sms_requests_by_time on gambit_preview.sms_requests (recorded_at);
alter table gambit_preview.sms_requests enable row level security;
revoke all on gambit_preview.sms_requests from public, anon, authenticated, service_role;

create function public.preview_authorize_sms(
  p_id uuid, p_version text, p_phone text, p_accepted boolean, p_release text
) returns text language plpgsql security definer set search_path = ''
as $$
declare
  wording constant text := 'I agree to receive one SMS from Gambit for each sign-in code I request. Message and data rates may apply. Reply HELP for help or STOP to opt out.';
  recipient bytea;
  moment timestamptz;
begin
  if p_id is null or p_id::text !~ '^[a-f0-9-]{14}4[0-9a-f]{3}-[89ab]' or
     p_accepted is not true or p_version is distinct from 'gambit-sms-2026-12-18-v2' or
     p_phone is null or p_phone !~ '^[+]1[2-9][0-9]{2}[2-9][0-9]{6}$' or
     p_phone ~ '55501[0-9]{2}$' or p_release is null or p_release !~ '^[a-f0-9]{40}$' then
    return 'rejected';
  end if;
  select extensions.hmac(convert_to(p_phone, 'UTF8'), secret, 'sha256')
    into strict recipient from gambit_preview.sms_consent_key where singleton;
  perform pg_advisory_xact_lock(710293, 2);
  moment := clock_timestamp();
  if exists (select 1 from gambit_preview.sms_requests where request_id = p_id) or
     exists (select 1 from gambit_preview.sms_consent where request_id = p_id) then
    return 'duplicate';
  end if;
  if exists (select 1 from gambit_preview.sms_requests where recipient_hmac = recipient
        and recorded_at >= moment - interval '60 seconds') or
     (select count(*) from gambit_preview.sms_requests where recipient_hmac = recipient
        and recorded_at >= moment - interval '1 hour') >= 4 or
     (select count(*) from gambit_preview.sms_requests where recorded_at >= moment - interval '1 hour') >= 20 or
     (select count(*) from gambit_preview.sms_requests where recorded_at >= moment - interval '1 day') >= 60 then
    return 'limited';
  end if;
  insert into gambit_preview.sms_requests values
    (p_id, moment, recipient, p_version, wording, true, '/sms-preview', 'sign_in', p_release);
  return 'authorized';
end
$$;
revoke all on function public.preview_authorize_sms(uuid,text,text,boolean,text) from public, anon, authenticated;
grant execute on function public.preview_authorize_sms(uuid,text,text,boolean,text) to service_role;
