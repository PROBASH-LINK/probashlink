-- Reviewed target thawabet yuiwevtkskpnadgxshoz. Connection helpers only. Creates no accounts or grants to people.
begin;
do $guard$
begin
 if not exists(select 1 from lead_inbox.installation where singleton and agency='thawabet' and project_ref='yuiwevtkskpnadgxshoz') then raise exception 'WRONG_DESTINATION_PROJECT'; end if;
end;
$guard$;
do $pre$
begin
 if to_regnamespace('company_binding_private') is not null
    or to_regprocedure('public.company_business_binding(text)') is not null
 then raise exception 'EXISTING_CONNECTION_CONTRACT_VERIFY_FIRST'; end if;
end;
$pre$;
create schema company_binding_private;
revoke all on schema company_binding_private from public, anon, authenticated;
create table company_binding_private.member (
  company text not null,
  project_ref text not null,
  subject uuid not null,
  identity_scope text not null check (identity_scope in ('management', 'company')),
  company_role text not null check (company_role in ('owner','admin','hr','staff','operations')),
  central_staff text not null check (btrim(central_staff) <> ''),
  target_staff text not null check (btrim(target_staff) <> ''),
  central_org uuid,
  target_org uuid,
  enabled boolean not null default false,
  primary key (company,subject),
  unique (company,identity_scope,target_staff),
  check ((company,project_ref) in (
    ('thawabet','yuiwevtkskpnadgxshoz'),('srp','ubeopzisaiymwguqchvm'),
    ('mahmuda','pkvklrqjievifymscozs'),('ayman','xwrkcgiqbeksczvwqgux')
  )),
  check ((identity_scope='management' and company_role='owner' and central_org is not null and target_org is not null)
    or (identity_scope='company' and central_org is null and target_org is null))
);
alter table company_binding_private.member enable row level security;
revoke all on company_binding_private.member from public, anon, authenticated;
grant usage on schema company_binding_private to authenticated;
grant select on company_binding_private.member to authenticated;
create policy own_verified_binding on company_binding_private.member for select to authenticated
using (enabled and subject=(select auth.uid())
  and (select auth.jwt()->>'iss')='https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1');
create function public.company_business_binding(p_company text)
returns jsonb language sql stable security invoker set search_path='' as $$
  select to_jsonb(m) - 'enabled' from company_binding_private.member m
  where m.company=p_company and m.subject=(select auth.uid()) and m.enabled
    and (select auth.jwt()->>'iss')='https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'
$$;
revoke all on function public.company_business_binding(text) from public, anon, authenticated;
grant execute on function public.company_business_binding(text) to authenticated;
alter table company_binding_private.member add constraint verified_project_only check(company='thawabet' and project_ref='yuiwevtkskpnadgxshoz');
commit;
