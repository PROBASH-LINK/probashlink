-- Central AL ISLAH only. The existing KSA reader retains authority over each passenger.
begin;

create table app_private.alislah_recruitment_completion (
  organization uuid not null references public.app_organizations(id),
  passenger_key text not null,
  assignment_version bigint not null,
  arrival_at timestamptz not null,
  representative text not null,
  employer text not null,
  job_position text not null,
  placement_reference text not null,
  joining_reference text not null,
  clearance_reference text not null,
  joined_at timestamptz not null check(joined_at>=arrival_at),
  verified_by uuid not null references auth.users(id),
  verified_at timestamptz not null default statement_timestamp(),
  primary key (organization,passenger_key,assignment_version,arrival_at,representative)
);
alter table app_private.alislah_recruitment_completion enable row level security;
revoke all on app_private.alislah_recruitment_completion from public,anon,authenticated,service_role;

create function public.app_alislah_recruitment_completion(p_org uuid,p_key text,p_input jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid:=auth.uid();
  ledger jsonb;
  passenger jsonb;
  flight jsonb;
  version bigint;
  arrived timestamptz;
  rep text;
  ready boolean:=false;
  verified app_private.alislah_recruitment_completion%rowtype;
  employer text;
  job_position text;
  placement_reference text;
  joining_reference text;
  clearance_reference text;
  joined timestamptz;
begin
  if actor is null or app_private.session_is_active() is not true or app_private.master_identity(actor,p_org) is not true
     or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2') then
    raise exception 'RECRUITMENT_ACCESS_DENIED' using errcode='42501';
  end if;
  if p_key is null or p_key !~ '^(passport:[1-9][0-9]{0,15}|processing:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$' then
    raise exception 'INVALID_RECRUITMENT_INPUT' using errcode='22023';
  end if;
  if p_input is not null then
    if coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'AAL2_REQUIRED' using errcode='42501'; end if;
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org::text||'/recruitment/'||p_key,0));
  end if;

  ledger:=public.alislah_ksa_work_read();
  if ledger->>'company' is distinct from 'alislah' or ledger->>'country' is distinct from 'Saudi Arabia'
    or jsonb_typeof(ledger->'passengers') is distinct from 'array' or jsonb_typeof(ledger->'flights') is distinct from 'array' then
    raise exception 'RECRUITMENT_LEDGER_UNAVAILABLE' using errcode='55000';
  end if;
  select (jsonb_agg(value)->0) into passenger from jsonb_array_elements(ledger->'passengers')
    where value->>'key'=p_key having count(*)=1;
  if passenger is null then raise exception 'PASSENGER_NOT_FOUND' using errcode='P0002'; end if;
  select (jsonb_agg(value)->0) into flight from jsonb_array_elements(ledger->'flights')
    where value->>'key'=p_key having count(*)=1;

  rep:=nullif(btrim(passenger->>'representative'),'');
  if rep is not null and rep=flight->>'representative' and flight->>'assignmentVersion' ~ '^[1-9][0-9]{0,15}$'
    and flight->>'arrivalAt' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$' then
    version:=(flight->>'assignmentVersion')::bigint;
    arrived:=(flight->>'arrivalAt')::timestamptz;
    ready:=coalesce(arrived<=statement_timestamp() and flight->>'ticketPath' ~
      ('^alislah/'||replace(p_key,':','/')||'/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.pdf$')
      and passenger @> '{"received":true,"working":true,"iqamaIssued":true,"completed":true,"left":false}',false);
  end if;

  if p_input is not null then
    if not ready then raise exception 'RECRUITMENT_PREREQUISITES_INCOMPLETE' using errcode='PT409'; end if;
    if jsonb_typeof(p_input)<>'object' or not p_input @> '{"evidenceVerified":true}' or exists(
      select from jsonb_object_keys(p_input) k where k not in ('employer','position','placementReference','joiningReference','clearanceReference','joinedAt','evidenceVerified')
    ) then raise exception 'INVALID_RECRUITMENT_INPUT' using errcode='22023'; end if;
    employer:=btrim(p_input->>'employer');
    job_position:=btrim(p_input->>'position');
    placement_reference:=btrim(p_input->>'placementReference');
    joining_reference:=btrim(p_input->>'joiningReference');
    clearance_reference:=btrim(p_input->>'clearanceReference');
    if not coalesce(length(employer) between 2 and 160 and length(job_position) between 2 and 120
        and length(placement_reference) between 6 and 120 and length(joining_reference) between 6 and 120
        and length(clearance_reference) between 6 and 120
        and lower(placement_reference)<>lower(joining_reference) and lower(clearance_reference) not in (lower(placement_reference),lower(joining_reference))
        and (employer||job_position||placement_reference||joining_reference||clearance_reference) !~ '[[:cntrl:]]'
        and p_input->>'joinedAt' ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$',false) then
      raise exception 'INVALID_RECRUITMENT_INPUT' using errcode='22023';
    end if;
    if exists(select from jsonb_each(p_input) field where field.key<>'evidenceVerified' and jsonb_typeof(field.value)<>'string') then
      raise exception 'INVALID_RECRUITMENT_INPUT' using errcode='22023';
    end if;
    joined:=(p_input->>'joinedAt')::timestamptz;
    if joined<arrived or joined>statement_timestamp() then raise exception 'INVALID_JOINING_TIME' using errcode='22023'; end if;
    insert into app_private.alislah_recruitment_completion values
      (p_org,p_key,version,arrived,rep,employer,job_position,placement_reference,joining_reference,clearance_reference,joined,actor,statement_timestamp())
      on conflict do nothing;
  end if;

  select * into verified from app_private.alislah_recruitment_completion c
    where (c.organization,c.passenger_key,c.assignment_version,c.arrival_at,c.representative)=(p_org,p_key,version,arrived,rep);
  if p_input is not null and (verified.employer,verified.job_position,verified.placement_reference,verified.joining_reference,
    verified.clearance_reference,verified.joined_at) is distinct from
    (employer,job_position,placement_reference,joining_reference,clearance_reference,joined) then
    raise exception 'RECRUITMENT_ALREADY_VERIFIED' using errcode='PT409';
  end if;
  return jsonb_build_object('key',p_key,'ready',ready,'confirmation',case when ready and verified.verified_at is not null then
    jsonb_build_object('employer',verified.employer,'position',verified.job_position,'joinedAt',verified.joined_at,'verifiedAt',verified.verified_at) end);
exception when invalid_datetime_format or datetime_field_overflow then
  raise exception 'INVALID_RECRUITMENT_DATE' using errcode='22023';
end $$;
revoke all on function public.app_alislah_recruitment_completion(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_alislah_recruitment_completion(uuid,text,jsonb) to authenticated;

create table app_private.alislah_lead_candidate (
  organization uuid not null references public.app_organizations(id),
  lead_id bigint not null,
  passport_id bigint not null,
  country text not null,
  linked_by uuid not null references auth.users(id),
  linked_at timestamptz not null default statement_timestamp(),
  primary key(organization,lead_id)
);
alter table app_private.alislah_lead_candidate enable row level security;
revoke all on app_private.alislah_lead_candidate from public,anon,authenticated,service_role;

create function public.app_alislah_lead_candidate(p_org uuid,p_lead bigint,p_country text default null,p_passport text default null,p_confirmed boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); candidate jsonb; link app_private.alislah_lead_candidate%rowtype; selected_id bigint;
begin
  if actor is null or p_lead is null or p_lead<1 or app_private.session_is_active() is not true
    or app_private.master_identity(actor,p_org) is not true or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2')
    or public.app_can_access_record('leads',p_lead::text,'leads.update',p_org) is not true then
    raise exception 'CANDIDATE_LINK_DENIED' using errcode='42501';
  end if;
  if p_country is not null or p_passport is not null then
    if p_confirmed is not true or p_country is null or length(p_country) not between 2 and 60 or p_passport is null or p_passport !~ '^[A-Z0-9]{5,20}$' then
      raise exception 'INVALID_CANDIDATE' using errcode='22023';
    end if;
    perform 1 from public.leads l where l.id=p_lead and l.status='Converted' for update;
    if not found then raise exception 'LEAD_NOT_CONVERTED' using errcode='PT409'; end if;
    if public.app_can_access_record('leads',p_lead::text,'leads.update',p_org) is not true then
      raise exception 'CANDIDATE_LINK_DENIED' using errcode='42501';
    end if;
    candidate:=public.app_workflow_passport_lookup(p_country,p_passport);
    if candidate->>'company' is distinct from 'alislah' or candidate->>'country' is distinct from p_country
      or upper(btrim(candidate->>'passportNo')) is distinct from p_passport
      or not coalesce(candidate->>'passportId' ~ '^[1-9][0-9]{0,15}$',false) then
      raise exception 'CANDIDATE_NOT_FOUND' using errcode='P0002';
    end if;
    selected_id:=(candidate->>'passportId')::bigint;
    insert into app_private.alislah_lead_candidate(organization,lead_id,passport_id,country,linked_by)
      values(p_org,p_lead,selected_id,p_country,actor) on conflict do nothing;
  end if;
  select * into link from app_private.alislah_lead_candidate where (organization,lead_id)=(p_org,p_lead);
  if selected_id is not null and (link.passport_id,link.country) is distinct from (selected_id,p_country) then
    raise exception 'CANDIDATE_ALREADY_LINKED' using errcode='PT409';
  end if;
  return jsonb_build_object('lead',p_lead::text,'candidate',case when link.passport_id is not null then
    jsonb_build_object('passportId',link.passport_id::text,'country',link.country,'linkedAt',link.linked_at) end);
end $$;
revoke all on function public.app_alislah_lead_candidate(uuid,bigint,text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.app_alislah_lead_candidate(uuid,bigint,text,text,boolean) to authenticated;
commit;
