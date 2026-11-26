-- Sprint 19 · Saudi Hub services per passport (owner decisions, 27 Nov 2026).
-- Records which of the five pre-departure services an agency orders for a passport, at the internal/B2B price of the
-- price book version in force, with the status of each. Native passport, medical and finance ledgers stay authoritative;
-- this is the order list the dashboards and the price book work from. Prepared for review; apply only with the owner's
-- separate migration approval. No seed, no legacy role conversion, no change to existing tables or functions.
begin;
set local lock_timeout='5s';
set local search_path=pg_catalog;

create table if not exists app_private.s19_saudi_services(
 id uuid primary key default gen_random_uuid(),
 agency text not null references lead_routing.agency(id),
 passport_no text not null check(passport_no ~ '^[A-Z0-9]{5,20}$'),
 passport_id bigint check(passport_id is null or passport_id>0),
 service text not null check(service in ('medical','takamol','police_clearance','mofa_attestation','pre_departure_pack')),
 channel text not null check(channel in ('internal','b2b')),
 cycle int not null check(cycle>0),
 price_book_version text not null check(price_book_version ~ '^[a-z0-9][a-z0-9.-]{3,63}$'),
 quantity int not null check(quantity between 1 and 20),
 unit_amount_minor bigint not null check(unit_amount_minor>0),
 amount_minor bigint not null check(amount_minor=unit_amount_minor*quantity),
 currency text not null default 'BDT' check(currency='BDT'),
 status text not null default 'requested' check(status in ('requested','in_progress','completed','cancelled','refunded')),
 note text check(note is null or (length(note) between 1 and 500 and note !~ '[[:cntrl:]]')),
 requested_by uuid not null references auth.users(id),requested_role text not null,
 updated_by uuid not null references auth.users(id),updated_role text not null,
 version int not null default 1 check(version>0),
 created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),
 unique(agency,passport_no,service,cycle)
);
-- One open order per passport and service; a completed or cancelled one may be followed by a new cycle.
create unique index if not exists s19_open_service on app_private.s19_saudi_services(agency,passport_no,service)
 where status in ('requested','in_progress');
create index if not exists s19_service_agency_order on app_private.s19_saudi_services(agency,updated_at desc,id);
create index if not exists s19_service_passport on app_private.s19_saudi_services(agency,passport_no,service,cycle);

create table if not exists app_private.s19_saudi_service_requests(
 actor uuid not null references auth.users(id),request_id uuid not null,agency text not null,
 fingerprint text not null check(fingerprint ~ '^[0-9a-f]{64}$'),result jsonb not null,
 created_at timestamptz not null default clock_timestamp(),
 primary key(actor,request_id)
);
create table if not exists app_private.s19_saudi_service_history(
 id bigint generated always as identity primary key,
 service_id uuid not null references app_private.s19_saudi_services(id),
 from_status text,to_status text not null,note text,
 by_user uuid not null references auth.users(id),by_role text not null,
 at timestamptz not null default clock_timestamp()
);
create index if not exists s19_history_service on app_private.s19_saudi_service_history(service_id,id);

alter table app_private.s19_saudi_services enable row level security;
alter table app_private.s19_saudi_service_requests enable row level security;
alter table app_private.s19_saudi_service_history enable row level security;
revoke all on app_private.s19_saudi_services,app_private.s19_saudi_service_requests,app_private.s19_saudi_service_history
 from public,anon,authenticated,service_role;
revoke all on sequence app_private.s19_saudi_service_history_id_seq from public,anon,authenticated,service_role;

-- The caller's effective permission keys for the role it claims on the agency (Sprint 18 resolution: master, or an
-- active, unexpired agency grant). Null keys mean no standing on that agency.
create function app_private.s19_keys(p_role text,p_agency text,p_required text[]) returns text[]
language plpgsql stable set search_path='' as $$
declare who uuid:=app_private.s11_actor();keys text[];
begin
 if who is null then raise exception using errcode='28000',message='AUTH_REQUIRED';end if;
 if p_agency is null or not exists(select from lead_routing.agency a where a.id=p_agency) then raise insufficient_privilege;end if;
 keys:=app_private.s18_effective(p_role,p_agency,who);
 if keys is null or not (keys @> p_required) then raise insufficient_privilege;end if;
 return keys;
end$$;

create function app_private.s19_dto(s app_private.s19_saudi_services) returns jsonb
language sql immutable set search_path='' as $$
 select jsonb_build_object('id',s.id,'agency',s.agency,'passportNo',s.passport_no,'passportId',s.passport_id,'service',s.service,
  'channel',s.channel,'cycle',s.cycle,'priceBookVersion',s.price_book_version,'quantity',s.quantity,
  'unitAmountMinor',s.unit_amount_minor,'amountMinor',s.amount_minor,'currency',s.currency,'status',s.status,'note',s.note,
  'version',s.version,'requestedAt',s.created_at,'updatedAt',s.updated_at)
$$;

-- Commands: record {requestId, passportNo, passportId?, priceBookVersion, channel, items:[{service, quantity, unitAmountMinor}]}
--           set_status {requestId, id, version, status, note?}
-- Every command carries confirmed:true. Recording is idempotent per actor and requestId: the same payload returns the
-- first result; a different payload under the same requestId is refused.
create function public.s19_saudi_services_action(p_role text,p_agency text,p_command jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' set timezone='UTC' set lock_timeout='5s' as $$
declare who uuid:=app_private.s11_actor();keys text[];cmd text:=p_command->>'action';nonce uuid;fingerprint text;prior jsonb;
 passport text;pid bigint;book text;channel text;item jsonb;svc text;qty int;unit bigint;next_cycle int;
 svc_row app_private.s19_saudi_services;prev text;items jsonb:='[]'::jsonb;skipped jsonb:='[]'::jsonb;result jsonb;
 target uuid;expected int;desired text;note text;allowed_fields text[];
begin
 if jsonb_typeof(p_command) is distinct from 'object' or pg_column_size(p_command)>8192
    or (p_command->'confirmed') is distinct from 'true'::jsonb or cmd is null then
  raise exception using errcode='22023',message='INVALID_SERVICE_COMMAND';end if;
 if cmd='record' then allowed_fields:=array['passportNo','passportId','priceBookVersion','channel','items'];
 elsif cmd='set_status' then allowed_fields:=array['id','version','status','note'];
 else raise exception using errcode='22023',message='INVALID_SERVICE_ACTION';end if;
 if exists(select from jsonb_object_keys(p_command) f where f<>all(allowed_fields||array['action','requestId','confirmed'])) then
  raise exception using errcode='22023',message='INVALID_SERVICE_FIELDS';end if;
 begin
  nonce:=(p_command->>'requestId')::uuid;target:=(p_command->>'id')::uuid;expected:=(p_command->>'version')::int;pid:=(p_command->>'passportId')::bigint;
 exception when invalid_text_representation or numeric_value_out_of_range then
  raise exception using errcode='22023',message='INVALID_SERVICE_FIELDS';end;
 if nonce is null then raise exception using errcode='22023',message='INVALID_SERVICE_FIELDS';end if;
 keys:=app_private.s19_keys(p_role,p_agency,array['passport.edit']);
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(p_role,p_agency,p_command)::text,'UTF8')),'hex');
 perform pg_advisory_xact_lock(hashtextextended(who::text||nonce::text,619));
 select r.result into prior from app_private.s19_saudi_service_requests r where r.actor=who and r.request_id=nonce;
 if prior is not null then
  if prior->>'fingerprint'=fingerprint then return prior-'fingerprint';end if;
  raise exception using errcode='22023',message='REQUEST_CONFLICT';
 end if;
 perform app_private.s12_lock_agency(p_agency);

 if cmd='record' then
  passport:=upper(btrim(p_command->>'passportNo'));book:=p_command->>'priceBookVersion';channel:=p_command->>'channel';
  if passport is null or passport !~ '^[A-Z0-9]{5,20}$' or book is null or book !~ '^[a-z0-9][a-z0-9.-]{3,63}$'
     or channel is null or channel not in ('internal','b2b') or (p_command?'passportId' and (pid is null or pid<=0))
     or jsonb_typeof(p_command->'items') is distinct from 'array' or jsonb_array_length(p_command->'items') not between 1 and 5 then
   raise exception using errcode='22023',message='INVALID_SERVICE_FIELDS';end if;
  for item in select * from jsonb_array_elements(p_command->'items') loop
   if jsonb_typeof(item) is distinct from 'object' or (item-array['service','quantity','unitAmountMinor'])<>'{}'::jsonb
      or jsonb_typeof(item->'quantity') is distinct from 'number' or jsonb_typeof(item->'unitAmountMinor') is distinct from 'number' then
    raise exception using errcode='22023',message='INVALID_SERVICE_ITEM';end if;
   svc:=item->>'service';
   begin qty:=(item->>'quantity')::int;unit:=(item->>'unitAmountMinor')::bigint;
   exception when invalid_text_representation or numeric_value_out_of_range then raise exception using errcode='22023',message='INVALID_SERVICE_ITEM';end;
   if svc is null or svc not in ('medical','takamol','police_clearance','mofa_attestation','pre_departure_pack')
      or qty is null or qty not between 1 and 20 or (svc<>'mofa_attestation' and qty<>1) or unit is null or unit<=0 or unit>100000000
      or (item->>'quantity') !~ '^[0-9]+$' or (item->>'unitAmountMinor') !~ '^[0-9]+$' then
    raise exception using errcode='22023',message='INVALID_SERVICE_ITEM';end if;
   if exists(select from jsonb_array_elements(items) e where e->>'service'=svc) then
    raise exception using errcode='22023',message='DUPLICATE_SERVICE_ITEM';end if;
   -- An open order for this passport and service stands; the request is reported as skipped, not duplicated.
   select s.* into svc_row from app_private.s19_saudi_services s
    where s.agency=p_agency and s.passport_no=passport and s.service=svc and s.status in ('requested','in_progress') for update;
   if found then skipped:=skipped||to_jsonb(svc);items:=items||app_private.s19_dto(svc_row);continue;end if;
   select coalesce(max(s.cycle),0)+1 into next_cycle from app_private.s19_saudi_services s
    where s.agency=p_agency and s.passport_no=passport and s.service=svc;
   insert into app_private.s19_saudi_services(agency,passport_no,passport_id,service,channel,cycle,price_book_version,quantity,unit_amount_minor,amount_minor,
     requested_by,requested_role,updated_by,updated_role)
    values(p_agency,passport,pid,svc,channel,next_cycle,book,qty,unit,unit*qty,who,p_role,who,p_role) returning * into svc_row;
   insert into app_private.s19_saudi_service_history(service_id,from_status,to_status,by_user,by_role) values(svc_row.id,null,'requested',who,p_role);
   items:=items||app_private.s19_dto(svc_row);
  end loop;
  result:=jsonb_build_object('ok',true,'action','record','agency',p_agency,'passportNo',passport,'items',items,'skipped',skipped);
 else
  desired:=p_command->>'status';note:=p_command->>'note';
  if target is null or expected is null or expected<1 or desired is null or desired not in ('in_progress','completed','cancelled','refunded')
     or (note is not null and (length(note) not between 1 and 500 or note ~ '[[:cntrl:]]')) then
   raise exception using errcode='22023',message='INVALID_SERVICE_FIELDS';end if;
  select s.* into svc_row from app_private.s19_saudi_services s where s.id=target and s.agency=p_agency for update;
  if not found then raise exception using errcode='22023',message='SERVICE_NOT_FOUND';end if;
  if svc_row.version<>expected then raise exception using errcode='40001',message='SERVICE_VERSION_CHANGED';end if;
  prev:=svc_row.status;
  if not ((prev='requested' and desired in ('in_progress','cancelled')) or (prev='in_progress' and desired in ('completed','cancelled'))
          or (prev='completed' and desired='refunded')) then
   raise exception using errcode='22023',message='INVALID_SERVICE_TRANSITION';end if;
  if desired in ('cancelled','refunded') and note is null then raise exception using errcode='22023',message='NOTE_REQUIRED';end if;
  update app_private.s19_saudi_services s set status=desired,note=coalesce(p_command->>'note',s.note),version=s.version+1,
    updated_by=who,updated_role=p_role,updated_at=clock_timestamp() where s.id=svc_row.id returning * into svc_row;
  insert into app_private.s19_saudi_service_history(service_id,from_status,to_status,note,by_user,by_role) values(svc_row.id,prev,desired,note,who,p_role);
  result:=jsonb_build_object('ok',true,'action','set_status','agency',p_agency,'item',app_private.s19_dto(svc_row));
 end if;
 insert into app_private.s19_saudi_service_requests(actor,request_id,agency,fingerprint,result) values(who,nonce,p_agency,fingerprint,result||jsonb_build_object('fingerprint',fingerprint));
 return result;
end$$;

create function public.s19_saudi_services_read(p_role text,p_agency text,p_passport_no text default null,p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare keys text[];passport text:=upper(btrim(p_passport_no));items jsonb;n int;
begin
 keys:=app_private.s19_keys(p_role,p_agency,array['passport.view']);
 if p_limit is null or p_limit not between 1 and 500 or (passport is not null and passport !~ '^[A-Z0-9]{5,20}$') then
  raise exception using errcode='22023',message='INVALID_SERVICE_QUERY';end if;
 select count(*),coalesce(jsonb_agg(app_private.s19_dto(s) order by s.updated_at desc,s.id),'[]') into n,items from (
  select * from app_private.s19_saudi_services s where s.agency=p_agency and (passport is null or s.passport_no=passport)
   order by s.updated_at desc,s.id limit p_limit) s;
 return jsonb_build_object('agency',p_agency,'passportNo',passport,'asOf',statement_timestamp(),'total',n,'items',items);
end$$;

revoke all on function app_private.s19_keys(text,text,text[]),app_private.s19_dto(app_private.s19_saudi_services),
 public.s19_saudi_services_action(text,text,jsonb),public.s19_saudi_services_read(text,text,text,int) from public,anon,authenticated,service_role;
grant execute on function public.s19_saudi_services_action(text,text,jsonb),public.s19_saudi_services_read(text,text,text,int) to authenticated;
notify pgrst,'reload schema';
commit;
