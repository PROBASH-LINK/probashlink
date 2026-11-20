-- Central only. Requires the marketplace catalog/intake, communication, and linked replies
-- migrations. No form, permission, token, or subscription is enabled by this migration.
begin;
set local search_path=pg_catalog,lead_routing;

create table lead_routing.marketplace_lead_form (
  page_id text not null references marketplace_page(page_id) check(page_id='1444015505466912'),
  form_id text not null check(form_id ~ '^[0-9]{5,30}$'),
  enabled boolean not null default false,
  service text references marketplace_service(id),
  allowed_fields text[] not null default '{}' check(cardinality(allowed_fields)<=24),
  agency_field text check(agency_field=any(allowed_fields)),
  -- Exact published form terms and checkbox labels, reviewed before enabling a form.
  disclosure jsonb not null check(jsonb_typeof(disclosure)='object'
    and jsonb_typeof(disclosure->'terms') is not distinct from 'string'
    and length(btrim(disclosure->>'terms')) between 1 and 12000
    and jsonb_typeof(disclosure->'checkboxes') is not distinct from 'object'),
  primary key (page_id,form_id)
);
create table lead_routing.marketplace_ad_lead (
  page_id text not null, form_id text not null, lead_id text not null check(lead_id ~ '^[0-9]{5,30}$'),
  conversation bigint not null unique references conversation,
  submitted_at timestamptz not null, consent_snapshot jsonb not null,
  primary key(page_id,lead_id), foreign key(page_id,form_id) references marketplace_lead_form
);
alter table marketplace_lead_form enable row level security;
alter table marketplace_ad_lead enable row level security;
revoke all on marketplace_lead_form,marketplace_ad_lead from public,anon,authenticated,service_role;

alter table marketplace_inquiry drop constraint marketplace_inquiry_channel_check;
alter table marketplace_inquiry add check(channel in('website','whatsapp','messenger','lead_ads'));

-- An Instant Form submission is intake only. It is never a direct-message event,
-- even when the submitted answers contain a phone number.
create or replace trigger marketplace_stage_triage after insert on message
  for each row when (new.content->>'channel' is distinct from 'lead_ads' or new.provider_event not like 'leadgen:%')
  execute function lead_routing.marketplace_stage_triage();

create function lead_routing.guard_ad_lead_reply() returns trigger
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
  if exists(select from marketplace_inquiry where conversation=new.conversation and channel='lead_ads') then
    raise exception 'LEAD_FORM_IS_NOT_A_REPLY_CHANNEL' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function guard_ad_lead_reply() from public,anon,authenticated,service_role;
create trigger guard_lead_ads_reply before insert on marketplace_staff_reply
  for each row execute function guard_ad_lead_reply();
create trigger guard_lead_ads_contact_reply before insert on marketplace_contact_staff_reply
  for each row execute function guard_ad_lead_reply();

create function public.app_marketplace_lead_ads_form(p_page text,p_form text,p_lead text)
returns jsonb language plpgsql security definer stable set search_path=pg_catalog,lead_routing as $$
declare f marketplace_lead_form%rowtype;
begin
  select * into f from marketplace_lead_form where (page_id,form_id)=(p_page,p_form) and enabled;
  if not found then return null; end if;
  if exists(select from marketplace_ad_lead where (page_id,lead_id)=(p_page,p_lead) and form_id<>p_form) then
    raise exception 'CONFLICTING_LEAD_FORM' using errcode='23505';
  end if;
  if exists(select from marketplace_ad_lead where (page_id,lead_id)=(p_page,p_lead)) then return null; end if;
  perform require_marketplace_writes();
  if not exists(select from marketplace_page where page_id=p_page and enabled and verified_at is not null
    and webhook_verified_at is not null) then raise exception 'PAGE_NOT_READY' using errcode='55000'; end if;
  return jsonb_build_object('fields',f.allowed_fields,'version',md5(to_jsonb(f)::text));
end $$;

create function public.app_marketplace_accept_lead_ad(p_page text,p_form text,p_lead text,p_time timestamptz,
  p_version text,p_answers jsonb,p_checks jsonb)
returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare
  f marketplace_lead_form%rowtype; offer published_services%rowtype; target bigint;
  acct constant text:='1316430438228100'; ref text; peer text; topic text;
  preference text; options text[]; agency_key text; review boolean; answer_text text;
begin
  if p_page is distinct from '1444015505466912' or p_lead is null or p_lead !~ '^[0-9]{5,30}$'
    or p_time is null or p_time not between '2000-01-01'::timestamptz and clock_timestamp()+interval '5 minutes'
    or jsonb_typeof(p_answers) is distinct from 'object' or jsonb_typeof(p_checks) is distinct from 'object'
    or octet_length(p_answers::text)>64000 or octet_length(p_checks::text)>16000
    then raise exception 'INVALID_LEAD_RECORD' using errcode='22023'; end if;
  perform require_marketplace_writes();
  select * into f from marketplace_lead_form where (page_id,form_id)=(p_page,p_form) and enabled for share;
  if not found or md5(to_jsonb(f)::text) is distinct from p_version then return false; end if;
  perform from marketplace_page where page_id=p_page and enabled and verified_at is not null and webhook_verified_at is not null for share;
  if not found then return false; end if;
  insert into lead_routing.cursor(account) values(acct) on conflict do nothing;
  perform from lead_routing.cursor where account=acct for update;
  if exists(select from marketplace_ad_lead where (page_id,lead_id)=(p_page,p_lead)) then
    return exists(select from marketplace_ad_lead where (page_id,lead_id,form_id)=(p_page,p_lead,p_form));
  end if;
  if exists(select from jsonb_each(p_answers) a where a.key<>all(f.allowed_fields) or jsonb_typeof(a.value)<>'array')
    or exists(select from jsonb_each(p_checks) d where jsonb_typeof(d.value)<>'boolean') then
    raise exception 'UNAUTHORIZED_LEAD_FIELDS' using errcode='22023';
  end if;
  if exists(select from jsonb_each(p_answers) a cross join lateral jsonb_array_elements(a.value) v
    where jsonb_typeof(v)<>'string' or length(v#>>'{}')>2000) then
    raise exception 'INVALID_LEAD_ANSWER' using errcode='22023';
  end if;

  select * into offer from published_services where id=f.service;
  preference:=nullif(btrim(p_answers->f.agency_field->>0),'');
  if preference is not null then
    select array_agg(agency) into options from marketplace_profile where published and
      (lower(display_name)=lower(preference) or lower(agency)=lower(preference));
    if cardinality(options)=1 and jsonb_array_length(p_answers->f.agency_field)=1 then agency_key:=options[1]; end if;
  end if;
  review:=offer.id is null or (preference is not null and agency_key is null);
  ref:='leadgen:'||p_page||':'||p_lead;
  peer:='leadgen:'||encode(sha256(convert_to(ref,'UTF8')),'hex');
  if review then
    insert into conversation(account,peer_key,kind,pending_reason,origin_event)
      values(acct,peer,'clarification','inquiry_context_required',ref) returning id into target;
  else
    topic:=jsonb_build_array(offer.country,offer.work,offer.id)::text;
    insert into conversation(account,peer_key,kind,campaign,topic,inquiry_key,preferred_agency,origin_event)
      values(acct,peer,'inquiry','marketplace',topic,md5(ref),agency_key,ref) returning id into target;
  end if;
  insert into marketplace_inquiry(conversation,channel,country,work,service,requested_agency)
    values(target,'lead_ads',offer.country,offer.work,offer.id,agency_key);
  insert into marketplace_ad_lead(page_id,form_id,lead_id,conversation,submitted_at,consent_snapshot)
    values(p_page,p_form,p_lead,target,p_time,jsonb_build_object('form',f.disclosure,'responses',p_checks));
  select string_agg(a.key||': '||array_to_string(array(select jsonb_array_elements_text(a.value)),', '),chr(10) order by a.key)
    into answer_text from jsonb_each(p_answers) a;
  perform marketplace_save(target,ref,p_time,jsonb_build_object('type','lead_form','channel','lead_ads',
    'text',coalesce(answer_text,'Facebook Lead Ads form submitted'),'answers',p_answers,
    'form_id',p_form,'lead_id',p_lead,'page_id',p_page));
  insert into audit(conversation,version,decision,actor) values(target,0,'lead_ads_form_received','facebook_lead_form');
  if not review then perform assign_pending(target,acct); end if;
  return true;
end $$;

create function public.app_master_lead_ads(p_org uuid,p_agency text default null,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,lead_routing as $$
declare result jsonb;
begin
  perform require_marketplace_master(p_org);
  if p_agency is not null and not exists(select from agency where id=p_agency) then
    raise exception 'UNKNOWN_AGENCY' using errcode='22023';
  end if;
  with scoped as (
    select l.conversation,c.agency,c.staff,l.form_id,l.submitted_at from marketplace_ad_lead l
      join conversation c on c.id=l.conversation where p_agency is null or c.agency=p_agency
  ), recent as (
    select * from scoped where p_before is null or conversation<p_before order by conversation desc limit 26
  ), shown as (select * from recent order by conversation desc limit 25)
  select jsonb_build_object('enabledForms',(select count(*) from marketplace_lead_form where enabled),
    'total',(select count(*) from scoped),'inquiries',coalesce((select jsonb_agg(jsonb_build_object(
      'id',conversation::text,'form',form_id,'agency',agency,'staff',staff,'createdAt',submitted_at)
      order by conversation desc) from shown),'[]'::jsonb),
    'next',case when (select count(*) from recent)>25 then (select min(conversation)::text from shown) end)
    into result;
  return result;
end $$;

revoke all on function public.app_marketplace_lead_ads_form(text,text,text),
  public.app_marketplace_accept_lead_ad(text,text,text,timestamptz,text,jsonb,jsonb),public.app_master_lead_ads(uuid,text,bigint)
  from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_lead_ads_form(text,text,text),
  public.app_marketplace_accept_lead_ad(text,text,text,timestamptz,text,jsonb,jsonb) to service_role;
grant execute on function public.app_master_lead_ads(uuid,text,bigint) to authenticated;
commit;
