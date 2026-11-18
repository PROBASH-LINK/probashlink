-- Exact verified existing SRP/central native owner. The public identity and local staff row already exist.
begin;
set local lock_timeout='5s';
do $enroll$
declare linked record; prior company_binding_private.member; actor_commitment text:='26a315723f8e6ef50048f1ef54e5d25b750b14df7e325bd2808d3333c9c90251'; mapping_commitment text:='9775d2b035ee20eeb801d7f3c32ea1567934a987a6bb1a931853ac55c09497ac';
begin
 if not exists(select 1 from lead_inbox.installation where singleton and agency='srp' and project_ref='ubeopzisaiymwguqchvm')
  or md5(pg_get_functiondef('public.app_my_srp_access()'::regprocedure)) is distinct from 'c74b5551f8b8a0a5373fa7f70afdbc95' then
  raise exception 'UNVERIFIED_SRP_NATIVE_CONTRACT';end if;
 perform pg_advisory_xact_lock(hashtextextended('srp:verified-native-owner',0));
 select m.auth_user_id subject,m.staff_id::text staff into strict linked from srp_private.memberships m
 join auth.users u on u.id=m.auth_user_id join srp.staff_list s on s.id=m.staff_id
 where m.active and m.access_role='owner' and m.verified_at is not null and m.verified_by is not null and
 u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and
 encode(sha256(convert_to(u.id::text,'UTF8')),'hex')=actor_commitment and
 encode(sha256(convert_to('srp|'||u.id::text||'|'||s.id::text,'UTF8')),'hex')=mapping_commitment
 for share of m,s;
 insert into company_binding_private.member(company,project_ref,subject,identity_scope,company_role,central_staff,target_staff,central_org,target_org,enabled)
 values('srp','ubeopzisaiymwguqchvm',linked.subject,'company','owner',linked.staff,linked.staff,null,null,false)
 on conflict(company,subject) do nothing;
 select * into strict prior from company_binding_private.member where company='srp' and subject=linked.subject for share;
 if prior.project_ref is distinct from 'ubeopzisaiymwguqchvm' or prior.identity_scope is distinct from 'company'
   or prior.company_role is distinct from 'owner' or prior.central_staff is distinct from linked.staff
   or prior.target_staff is distinct from linked.staff or prior.central_org is not null or prior.target_org is not null
 then raise exception 'EXISTING_SRP_NATIVE_LINK_CONFLICT';end if;
end $enroll$;
commit;
