-- Exact protected Master; these three action bindings start disabled. No financial settings are copied.
begin;
set local lock_timeout='5s';
do $g$ begin
 if not exists (select 1 from lead_inbox.installation where singleton and agency='mahmuda' and project_ref='pkvklrqjievifymscozs')
 or not exists (select 1 from company_binding_private.primary_master_action where company='mahmuda' and project_ref='pkvklrqjievifymscozs' and principal_sha256='aa572c953834a1e44a2d3bb26c8221c06f2061f923f02a07d8bb2535d53f3183' and action='work_categories.list')
 then raise exception 'UNVERIFIED_DESTINATION';end if;
end $g$;
insert into company_binding_private.primary_master_action(company,project_ref,principal_sha256,action)
select 'mahmuda','pkvklrqjievifymscozs','aa572c953834a1e44a2d3bb26c8221c06f2061f923f02a07d8bb2535d53f3183', action from unnest(array['work_categories.catalogue','work_categories.create','work_categories.update']) action;

CREATE FUNCTION company_binding_private.category_current_policy()
 RETURNS mahmuda_private.finance_policy_versions
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$select p from mahmuda_private.finance_policy_versions p where effective_at<=now()order by effective_at desc limit 1$function$;
revoke all on function company_binding_private.category_current_policy() from public,anon,authenticated,service_role;

CREATE FUNCTION company_binding_private.category_pricing()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$select case when coalesce((select enabled from mahmuda_private.finance_settings where singleton),false)then jsonb_build_object('policyVersion',p.version,'baseFee',(p.terms->>'baseAmount')::numeric,'medicalFee',(p.terms->>'medicalFee')::numeric,'takamulNormalFee',(p.terms->>'takamulNormalFee')::numeric,'takamulPremiumFee',(p.terms->>'takamulPremiumFee')::numeric,'trainingFee',(p.terms->>'trainingFee')::numeric,'manpowerFee',(p.terms->>'manpowerFee')::numeric)else null end from company_binding_private.category_current_policy()p$function$;
revoke all on function company_binding_private.category_pricing() from public,anon,authenticated,service_role;

CREATE FUNCTION company_binding_private.category_document(p_row mahmuda.work_categories)
 RETURNS jsonb
 LANGUAGE sql
 IMMUTABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('id',p_row.id,'trade',p_row.trade,'rate',p_row.rate,
  'type',coalesce(p_row.type,'Normal'),'destination',coalesce(p_row.destination,'Saudi Arabia'),
  'revision',md5(jsonb_build_object('id',p_row.id,'trade',p_row.trade,'rate',p_row.rate,
   'type',p_row.type,'destination',p_row.destination,'admin',p_row.admin)::text))
$function$;
revoke all on function company_binding_private.category_document(mahmuda.work_categories) from public,anon,authenticated,service_role;

CREATE FUNCTION public.company_primary_category_catalogue(p_actor uuid,p_org uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare pricing jsonb;
begin
 perform company_binding_private.require_primary_action(p_actor,p_org,'work_categories.catalogue');
 pricing:=company_binding_private.category_pricing();
 if pricing is null or coalesce((pricing->>'baseFee')::numeric,0)<=0 then
  raise exception 'CATEGORY_SETUP_PENDING';
 end if;
 return jsonb_build_object('company','mahmuda','canEdit',true,
  'saudiBaseAmount',(pricing->>'baseFee')::numeric,'categories',coalesce((
   select jsonb_agg(company_binding_private.category_document(c) order by lower(c.trade),c.type,c.id)
   from mahmuda.work_categories c
   where coalesce(c.destination,'Saudi Arabia')='Saudi Arabia'
    and coalesce(c.type,'Normal') in ('Normal','B2B')
  ),'[]'::jsonb));
end $function$;
revoke all on function public.company_primary_category_catalogue(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.company_primary_category_catalogue(uuid,uuid) to service_role;

CREATE FUNCTION public.company_primary_category_save(p_actor uuid,p_org uuid,p_request_id uuid, p_action text, p_category jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 actor uuid:=p_actor;
 saved_request mahmuda_private.work_category_requests;
 old_row mahmuda.work_categories;
 saved_row mahmuda.work_categories;
 normalized jsonb;
 before_value jsonb;
 output jsonb;
 trade_value text;
 type_value text;
 rate_value numeric;
 base_value numeric;
 category_id bigint;
begin
 if p_action is null or p_action not in ('create','update') then raise exception 'INVALID_CATEGORY' using errcode='22023'; end if;
 perform company_binding_private.require_primary_action(p_actor,p_org,'work_categories.'||p_action);
 if exists(select 1 from pg_trigger where tgrelid in ('mahmuda.work_categories'::regclass,'mahmuda_private.work_category_requests'::regclass) and not tgisinternal and tgenabled<>'D')
    or exists(select 1 from pg_rewrite where ev_class in ('mahmuda.work_categories'::regclass,'mahmuda_private.work_category_requests'::regclass))
    or (select count(*) from pg_class where oid in ('mahmuda.work_categories'::regclass,'mahmuda_private.work_category_requests'::regclass) and relkind='r' and relrowsecurity)<>2
 then raise exception 'CATEGORY_WRITE_SCHEMA_UNVERIFIED' using errcode='55000'; end if;
 if p_request_id is null or p_action is null or p_action not in ('create','update')
  or p_category is null or jsonb_typeof(p_category)<>'object'
  or exists(select 1 from jsonb_object_keys(p_category) k where k not in ('id','revision','trade','type','rate','destination'))
  or jsonb_typeof(p_category->'trade') is distinct from 'string'
  or jsonb_typeof(p_category->'type') is distinct from 'string'
  or jsonb_typeof(p_category->'rate') is distinct from 'string'
  or p_category->>'destination' is distinct from 'Saudi Arabia'
 then raise exception 'INVALID_CATEGORY' using errcode='22023';end if;
 trade_value:=btrim(regexp_replace(p_category->>'trade','[[:space:]]+',' ','g'));
 type_value:=p_category->>'type';
 if length(trade_value)<1 or length(trade_value)>160
  or type_value not in ('Normal','B2B')
  or (p_category->>'rate')!~'^[0-9]{1,8}(\.[0-9]{1,2})?$'
 then raise exception 'INVALID_CATEGORY' using errcode='22023';end if;
 rate_value:=(p_category->>'rate')::numeric;
 if rate_value<=0 or rate_value>10000000 then raise exception 'INVALID_CATEGORY' using errcode='22023';end if;
 if p_action='create' then
  if p_category?'id' or p_category?'revision' then raise exception 'INVALID_CATEGORY' using errcode='22023';end if;
 else
  if jsonb_typeof(p_category->'id') is distinct from 'number'
   or coalesce(p_category->>'id','')!~'^[0-9]{1,15}$'
   or coalesce(p_category->>'revision','')!~'^[0-9a-f]{32}$'
  then raise exception 'INVALID_CATEGORY' using errcode='22023';end if;
  category_id:=(p_category->>'id')::bigint;
  if category_id<=0 then raise exception 'INVALID_CATEGORY' using errcode='22023';end if;
 end if;
 normalized:=jsonb_build_object('trade',trade_value,'type',type_value,'rate',rate_value::text,'destination','Saudi Arabia');
 if p_action='update' then normalized:=normalized||jsonb_build_object('id',category_id,'revision',p_category->>'revision');end if;

 -- Serialize retries and duplicate checks without exposing the private ledger.
 perform pg_advisory_xact_lock(704608,1);
 select * into saved_request from mahmuda_private.work_category_requests where request_id=p_request_id;
 if found then
  if saved_request.actor_id is distinct from actor or saved_request.action is distinct from p_action
   or saved_request.input is distinct from normalized then
   raise exception 'REQUEST_CONFLICT' using errcode='23505';
  end if;
  return saved_request.result;
 end if;
 base_value:=(company_binding_private.category_pricing()->>'baseFee')::numeric;
 if base_value is null or base_value<=0 then raise exception 'CATEGORY_SETUP_PENDING';end if;
 if rate_value is distinct from base_value then raise exception 'CATEGORY_RATE_CHANGED' using errcode='40001';end if;
 if p_action='update' then
  -- This delegated editor can change categories created by the same verified principal only.
  if not exists (select 1 from mahmuda_private.work_category_requests q where q.actor_id=actor and q.action='create'
      and q.result->'category'->>'id'=category_id::text) then raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501'; end if;
  select * into old_row from mahmuda.work_categories where id=category_id for update;
  if not found or coalesce(old_row.destination,'Saudi Arabia')<>'Saudi Arabia'
   or coalesce(old_row.type,'Normal') not in ('Normal','B2B') then
   raise exception 'CATEGORY_NOT_FOUND' using errcode='P0002';
  end if;
  before_value:=company_binding_private.category_document(old_row);
  if before_value->>'revision' is distinct from p_category->>'revision' then
   raise exception 'STALE_CATEGORY' using errcode='40001';
  end if;
 end if;
 if exists(select 1 from mahmuda.work_categories c
  where lower(btrim(regexp_replace(c.trade,'[[:space:]]+',' ','g')))=lower(trade_value)
   and coalesce(c.type,'Normal')=type_value
   and coalesce(c.destination,'Saudi Arabia')='Saudi Arabia'
   and (category_id is null or c.id<>category_id)) then
  raise exception 'DUPLICATE_CATEGORY' using errcode='23505';
 end if;
 if p_action='create' then
  insert into mahmuda.work_categories(admin,trade,rate,type,destination)
   values('Mahmuda Global',trade_value,base_value::text,type_value,'Saudi Arabia') returning * into saved_row;
 else
  update mahmuda.work_categories set trade=trade_value,rate=base_value::text,type=type_value,destination='Saudi Arabia'
   where id=category_id returning * into saved_row;
 end if;
 output:=jsonb_build_object('company','mahmuda','saved',true,'category',company_binding_private.category_document(saved_row));
 insert into mahmuda_private.work_category_requests(request_id,actor_id,action,input,before_value,result)
  values(p_request_id,actor,p_action,normalized,before_value,output);
 return output;
end $function$;
revoke all on function public.company_primary_category_save(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.company_primary_category_save(uuid,uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
