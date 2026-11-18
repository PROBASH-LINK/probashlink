-- Apply to a verified company destination only. No identities are seeded.
begin;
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
-- Preserve the existing service-only reply transaction, including its feature,
-- verified-staff, conversation-ownership, rate and idempotency checks.
grant usage on schema company_binding_private to service_role;
grant select on company_binding_private.member to service_role;
create function public.company_bound_website_reply(p_company text,p_project text,p_actor uuid,p_role text,
  p_scope text,p_staff text,p_central_org uuid,p_conversation uuid,p_request uuid,p_text text)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  if not exists (select 1 from company_binding_private.member m where m.enabled
      and m.company=p_company and m.project_ref=p_project and m.subject=p_actor
      and m.company_role=p_role and m.identity_scope=p_scope and m.central_staff=p_staff
      and m.central_org is not distinct from p_central_org) then
    raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501';
  end if;
  return public.app_customer_website_staff(p_company,p_actor,p_conversation,p_request,p_text);
end
$$;
revoke all on function public.company_bound_website_reply(text,text,uuid,text,text,text,uuid,uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.company_bound_website_reply(text,text,uuid,text,text,text,uuid,uuid,uuid,text) to service_role;
commit;
