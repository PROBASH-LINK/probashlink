-- Reviewed exact destination; this migration establishes one inactive identity commitment.
begin;
set local lock_timeout='5s';
do $guard$
begin
 if not exists(select 1 from lead_inbox.installation where singleton and agency='thawabet' and project_ref='yuiwevtkskpnadgxshoz')
   or not exists(select 1 from pg_constraint where conrelid='company_binding_private.member'::regclass and conname='verified_project_only')
   or not exists(select 1 from pg_class where oid='thawabet.work_categories'::regclass and relkind='r' and relrowsecurity)
 then raise exception 'UNVERIFIED_DESTINATION'; end if;
end $guard$;
create table company_binding_private.primary_master_action (
  company text not null check (company='thawabet'),
  project_ref text not null check (project_ref='yuiwevtkskpnadgxshoz'),
  principal_sha256 text not null check(principal_sha256 ~ '^[a-f0-9]{64}$'),
  action text not null check(action in ('work_categories.list','work_categories.catalogue','work_categories.create','work_categories.update')),
  enabled boolean not null default false,
  primary key(company,project_ref,principal_sha256,action)
);
alter table company_binding_private.primary_master_action enable row level security;
revoke all on company_binding_private.primary_master_action from public,anon,authenticated,service_role;
insert into company_binding_private.primary_master_action(company,project_ref,principal_sha256,action)
values ('thawabet','yuiwevtkskpnadgxshoz','4664bce951d043da0c2e6cc6639f60898ce65bf311bba63b5339a47f9c0b0129','work_categories.list');

create function company_binding_private.require_primary_action(p_actor uuid,p_org uuid,p_action text)
returns void language plpgsql security definer set search_path='' as $gate$
begin
 if p_actor is null or p_org is null or not exists (
     select 1 from lead_inbox.installation where singleton and agency='thawabet' and project_ref='yuiwevtkskpnadgxshoz'
 ) or not exists (
     select 1 from company_binding_private.primary_master_action
     where company='thawabet' and project_ref='yuiwevtkskpnadgxshoz' and enabled and action=p_action
      and principal_sha256=encode(sha256(convert_to('thawabet|'||p_actor::text||'|'||p_org::text||'|7','UTF8')),'hex')
     for share
 ) then raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501'; end if;
end $gate$;
revoke all on function company_binding_private.require_primary_action(uuid,uuid,text) from public,anon,authenticated,service_role;

create function public.company_primary_category_rows(p_actor uuid,p_org uuid,p_page integer,p_search text)
returns jsonb language plpgsql security definer set search_path='' as $rows$
declare result jsonb;
begin
 perform company_binding_private.require_primary_action(p_actor,p_org,'work_categories.list');
 if p_page is null or p_page not between 1 and 999999 or p_search is null or length(p_search)>80 then
  raise exception 'INVALID_FILTER' using errcode='22023'; end if;
 with matches as materialized (
   select c.id,c.trade,c.rate,c.type,c.destination from thawabet.work_categories c
   where p_search='' or strpos(lower(c.trade),lower(p_search))>0 or strpos(lower(c.destination),lower(p_search))>0
 ), page_rows as (
   select * from matches order by id desc limit 30 offset ((p_page-1)*30)
 )
 select jsonb_build_object('company','thawabet','module','categories','page',p_page,'pageSize',30,
    'total',(select count(*) from matches),'rows',coalesce((select jsonb_agg(to_jsonb(r) order by r.id desc) from page_rows r),'[]'::jsonb)) into result;
 return result;
end $rows$;
revoke all on function public.company_primary_category_rows(uuid,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function public.company_primary_category_rows(uuid,uuid,integer,text) to service_role;
notify pgrst,'reload schema';
commit;
