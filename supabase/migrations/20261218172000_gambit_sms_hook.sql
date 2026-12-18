-- Earlier receipts may already have sent through the native SMS provider.
-- Leave those ineligible, even if they were recorded seconds before cutover.
alter table gambit_preview.sms_requests
  add column claim_eligible boolean not null default false;
alter table gambit_preview.sms_requests
  alter column claim_eligible set default true;

-- The HTTP hook commits a claim before contacting Twilio. A claim records
-- permission consumed, even if the provider times out or Auth rolls back.
create table gambit_preview.sms_hook_claims (
  request_id uuid primary key references gambit_preview.sms_requests(request_id),
  hook_event_id uuid not null unique,
  claimed_at timestamptz not null default clock_timestamp()
);
alter table gambit_preview.sms_hook_claims enable row level security;
revoke all on gambit_preview.sms_hook_claims from public, anon, authenticated, service_role;

create function public.preview_claim_sms(
  p_phone text, p_event_id uuid, p_event_at timestamptz
) returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  recipient bytea;
  moment timestamptz := clock_timestamp();
begin
  if p_phone is null or p_phone !~ '^[+]1[2-9][0-9]{2}[2-9][0-9]{6}$' or
     p_phone ~ '55501[0-9]{2}$' or p_event_id is null or p_event_at is null or
     p_event_at <= moment - interval '30 seconds' or
     p_event_at > moment + interval '1 second' then
    return false;
  end if;
  select extensions.hmac(convert_to(p_phone, 'UTF8'), secret, 'sha256')
    into strict recipient from gambit_preview.sms_consent_key where singleton;

  -- The authorization cooldown is 60 seconds. At most one receipt is fresh.
  -- Allow a second of clock skew between Auth and Postgres, never an older
  -- receipt. Both the request id and the signed event id are single-use.
  insert into gambit_preview.sms_hook_claims(request_id, hook_event_id)
    select request_id, p_event_id
    from gambit_preview.sms_requests
    where recipient_hmac = recipient and claim_eligible and accepted
      and purpose = 'sign_in' and source_path = '/sms-preview'
      and disclosure_version = 'gambit-sms-2026-12-18-v2'
      and recorded_at > moment - interval '30 seconds'
      and recorded_at <= moment
      and recorded_at <= p_event_at + interval '1 second'
    order by recorded_at desc limit 1
    on conflict do nothing;
  return found;
end
$$;
revoke all on function public.preview_claim_sms(text,uuid,timestamptz)
  from public, anon, authenticated, service_role;
grant execute on function public.preview_claim_sms(text,uuid,timestamptz)
  to service_role;
