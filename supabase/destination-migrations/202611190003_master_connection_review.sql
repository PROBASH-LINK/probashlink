-- Restricted preview capability. The reviewed project-bound installation sets an exact Master digest, run and expiry.
begin;
create schema company_connection_private;
revoke all on schema company_connection_private from public,anon,authenticated,service_role;
create function company_connection_private.authorized_review() returns jsonb
language sql immutable set search_path='' as $authorized$select '{}'::jsonb$authorized$;
revoke all on function company_connection_private.authorized_review() from public,anon,authenticated,service_role;
create function company_connection_private.master_connection_review(p_company text,p_project text,p_actor uuid,p_organization uuid,
 p_master_staff text,p_username text,p_record boolean,p_expected_run uuid,p_capability text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 scope jsonb;
 identity_digest text;
 username_digest text;
 action text;
 expectation text;
 run uuid;
 label text;
 categories bigint;
 journal_id bigint;
 matching integer;
 total integer;
 target regclass;
begin
 if p_actor is null or p_organization is null or p_master_staff is distinct from '7' or
    p_company is null or p_company not in ('thawabet','srp','mahmuda','ayman') or p_record is null or
    p_username is null or length(btrim(p_username)) not between 1 and 160 then raise exception 'MASTER_CONNECTION_DENIED' using errcode='42501'; end if;
 scope:=company_connection_private.authorized_review();
 identity_digest:=encode(sha256(convert_to(p_company||'|'||p_actor::text||'|'||p_organization::text||'|'||p_master_staff,'UTF8')),'hex');
 username_digest:=encode(sha256(convert_to(p_username,'UTF8')),'hex');
 if not exists(select 1 from lead_inbox.installation where singleton and agency=p_company and project_ref=p_project)
    or scope->>'authorized_master' is distinct from identity_digest
    or scope->>'master_username_digest' is distinct from username_digest
    or nullif(scope->>'preview_expires','') is null
    or (scope->>'preview_expires')::timestamptz<=clock_timestamp()
    then raise exception 'MASTER_CONNECTION_DENIED' using errcode='42501'; end if;
 run:=(scope->>'preview_run')::uuid;
 if run is null or (p_record and p_expected_run is distinct from run) or p_capability is null or p_capability !~ '^[a-f0-9]{64}$' then
  raise exception 'MASTER_CONNECTION_DENIED' using errcode='42501'; end if;
 action:=case when p_record then 'write' else 'read' end;
 expectation:=encode(sha256(convert_to(concat_ws('|',p_company,p_project,identity_digest,username_digest,run::text,
    scope->>'preview_expires',action,p_capability),'UTF8')),'hex');
 if scope->>(action||'_commitment') is distinct from expectation then
  raise exception 'MASTER_CONNECTION_DENIED' using errcode='42501'; end if;
 target:=to_regclass(format('%I.activity_logs',p_company));
 if not exists(select 1 from pg_class where oid=target and relkind='r' and relrowsecurity)
    or not exists(select 1 from pg_class where oid=to_regclass(format('%I.work_categories',p_company)) and relkind='r' and relrowsecurity)
    then raise exception 'MASTER_CONNECTION_SCHEMA_UNAVAILABLE' using errcode='55000'; end if;

 execute format('select count(*) from %I.work_categories',p_company) into categories;
 label:='PL-TEST: verified Master destination read '||p_company||' '||run::text;
 if p_record then
  perform pg_advisory_xact_lock(hashtextextended('master-connection/'||p_company||'/'||run::text,0));
  execute format('lock table %I.activity_logs in row exclusive mode',p_company);
  if exists(select 1 from pg_trigger where tgrelid=target and not tgisinternal and tgenabled<>'D' and (tgtype::int & 4)=4)
     or exists(select 1 from pg_rewrite where ev_class=target and rulename<>'_RETURN' and ev_type='3') then
   raise exception 'MASTER_CONNECTION_INSERT_EFFECT_UNVERIFIED' using errcode='55000'; end if;
 end if;
 execute format('select count(*),count(*) filter(where username=$2 and role=''Admin'' and action_type=''ADD''),min(id) from %I.activity_logs where module=''Master destination check'' and details=$1',p_company)
   into total,matching,journal_id using label,p_username;
 if total>1 or total<>matching then raise exception 'MASTER_CONNECTION_RECORD_CONFLICT' using errcode='PT409'; end if;
 if p_record and total=0 then
  execute format('insert into %I.activity_logs(username,role,action_type,module,details) values($1,''Admin'',''ADD'',''Master destination check'',$2) returning id',p_company)
    into strict journal_id using p_username,label;
 end if;
 return jsonb_build_object('company',p_company,'project',p_project,'run',run,'categories',categories,'journalId',journal_id);
end;
$$;
revoke all on function company_connection_private.master_connection_review(text,text,uuid,uuid,text,text,boolean,uuid,text) from public,anon,authenticated,service_role;
grant usage on schema company_connection_private to anon;
grant execute on function company_connection_private.master_connection_review(text,text,uuid,uuid,text,text,boolean,uuid,text) to anon;
create function public.company_master_connection_review(p_company text,p_project text,p_actor uuid,p_organization uuid,
 p_master_staff text,p_username text,p_record boolean,p_expected_run uuid,p_capability text)
returns jsonb language sql security invoker set search_path='' as $$
 select company_connection_private.master_connection_review(p_company,p_project,p_actor,p_organization,p_master_staff,p_username,p_record,p_expected_run,p_capability)
$$;
revoke all on function public.company_master_connection_review(text,text,uuid,uuid,text,text,boolean,uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.company_master_connection_review(text,text,uuid,uuid,text,text,boolean,uuid,text) to anon;
commit;
