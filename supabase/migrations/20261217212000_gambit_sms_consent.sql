-- Only the preview Lambda may submit a receipt. A paused request cannot
-- authorize later delivery, and there is no queue or provider trigger.
create table gambit_preview.sms_consent_key (
  singleton boolean primary key default true check (singleton),
  secret bytea not null
);
alter table gambit_preview.sms_consent_key enable row level security;
revoke all on gambit_preview.sms_consent_key from public, anon, authenticated, service_role;
insert into gambit_preview.sms_consent_key (secret) values (extensions.gen_random_bytes(32));

create table gambit_preview.sms_consent (
  request_id uuid primary key,
  recorded_at timestamptz not null default clock_timestamp(),
  recipient_hmac bytea not null check (octet_length(recipient_hmac) = 32),
  disclosure_version text not null,
  disclosure text not null,
  accepted boolean not null check (accepted),
  purpose text not null check (purpose = 'sign_in'),
  source_path text not null check (source_path = '/sms-preview'),
  disposition text not null check (disposition = 'paused_test'),
  release text not null check (release ~ '^[a-f0-9]{40}$')
);
create index sms_consent_time on gambit_preview.sms_consent (recorded_at);
alter table gambit_preview.sms_consent enable row level security;
revoke all on gambit_preview.sms_consent from public, anon, authenticated, service_role;

create function public.preview_record_sms_consent(
  p_id uuid, p_version text, p_phone text, p_accepted boolean, p_release text
) returns text language plpgsql security definer set search_path = ''
as $$
declare
  wording constant text := 'I agree to receive one SMS from Gambit for each sign-in code I request. Message and data rates may apply. Reply HELP for help or STOP to opt out.';
  recipient bytea;
  moment timestamptz;
begin
  if p_id is null or p_id::text !~ '^[a-f0-9-]{14}4[0-9a-f]{3}-[89ab]' or
     p_accepted is not true or p_version is distinct from 'gambit-sms-2026-12-17-v1' or
     p_phone is distinct from '+12025550136' or p_release is null or p_release !~ '^[a-f0-9]{40}$' then
    return 'rejected';
  end if;

  select extensions.hmac(convert_to(p_phone, 'UTF8'), secret, 'sha256')
    into strict recipient from gambit_preview.sms_consent_key where singleton;

  -- Bound storage and serialize the quota check across concurrent Lambdas.
  perform pg_advisory_xact_lock(710293, 1);
  moment := clock_timestamp();
  delete from gambit_preview.sms_consent
    where disposition = 'paused_test' and recorded_at < moment - interval '7 days';

  if exists (select 1 from gambit_preview.sms_consent where request_id = p_id) then
    if exists (select 1 from gambit_preview.sms_consent where request_id = p_id
      and recipient_hmac = recipient and disclosure_version = p_version
      and release = p_release and disposition = 'paused_test') then
      return 'recorded';
    end if;
    return 'rejected';
  end if;
  if (select count(*) from gambit_preview.sms_consent
      where recorded_at >= moment - interval '1 minute') >= 30 or
     (select count(*) from gambit_preview.sms_consent
      where recorded_at >= moment - interval '1 day') >= 500 then
    return 'limited';
  end if;

  insert into gambit_preview.sms_consent
    (request_id, recipient_hmac, disclosure_version, disclosure, accepted,
     purpose, source_path, disposition, release)
  values (p_id, recipient, p_version, wording, true,
          'sign_in', '/sms-preview', 'paused_test', p_release);
  return 'recorded';
end
$$;
revoke all on function public.preview_record_sms_consent(uuid,text,text,boolean,text)
  from public, anon, authenticated;
grant execute on function public.preview_record_sms_consent(uuid,text,text,boolean,text)
  to service_role;
