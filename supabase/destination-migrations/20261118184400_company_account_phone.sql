-- Deploy per company after its staff, memberships and explicitly verified bindings are reconciled.
begin;
create function company_binding_private.my_phone(
  p_company text, p_project text, p_subject uuid, p_central_staff text, p_role text,
  p_update boolean, p_phone text, p_previous text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  bound_staff text;
  local_staff text;
  stored_phone text;
  editable boolean;
begin
  if p_company is null or p_company not in ('thawabet','srp','mahmuda','ayman')
      or p_update is null then
    raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501';
  end if;
  select target_staff into strict bound_staff from company_binding_private.member
    where company=p_company and project_ref=p_project and subject=p_subject and enabled
      and identity_scope='company' and company_role=p_role and central_staff=p_central_staff
    for share;
  execute format(
    'select coalesce(staff_id::text,$3) from %I.memberships where auth_user_id=$1 and access_role=$2
       and active and verified_at is not null and verified_by is not null for share',p_company||'_private')
    into strict local_staff using p_subject,p_role,p_company||'-owner';
  if local_staff is distinct from bound_staff then
    raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501';
  end if;
  editable := p_role <> 'owner' and p_central_staff ~ '^[0-9]+$' and local_staff ~ '^[0-9]+$';
  if p_update then
    if not editable then raise exception 'OWNER_PROTECTED' using errcode='42501'; end if;
    if p_phone is null or length(btrim(p_phone))>30 or p_phone~'[[:cntrl:]]' or p_previous is null then
      raise exception 'INVALID_PHONE' using errcode='22023';
    end if;
    execute format('select coalesce(phone,'''') from %I.staff_list where id::text=$1 for update',p_company)
      into strict stored_phone using local_staff;
    if stored_phone is distinct from btrim(p_phone) then
      if stored_phone is distinct from p_previous then raise exception 'ACCOUNT_CHANGED' using errcode='PT409'; end if;
      execute format('update %I.staff_list set phone=$1 where id::text=$2 returning phone',p_company)
        into strict stored_phone using btrim(p_phone),local_staff;
    end if;
  elsif local_staff ~ '^[0-9]+$' then
    execute format('select coalesce(phone,'''') from %I.staff_list where id::text=$1',p_company)
      into strict stored_phone using local_staff;
  end if;
  return jsonb_build_object('company',p_company,'phone',coalesce(stored_phone,''),'can_edit_phone',editable);
exception when no_data_found or too_many_rows then
  raise exception 'COMPANY_ACCESS_DENIED' using errcode='42501';
end;
$$;
revoke all on function company_binding_private.my_phone(text,text,uuid,text,text,boolean,text,text) from public,anon,authenticated,service_role;
grant execute on function company_binding_private.my_phone(text,text,uuid,text,text,boolean,text,text) to service_role;

create function public.company_bound_account_phone(
  p_company text, p_project text, p_subject uuid, p_central_staff text, p_role text,
  p_update boolean, p_phone text, p_previous text
) returns jsonb language sql security invoker set search_path='' as $$
  select company_binding_private.my_phone(p_company,p_project,p_subject,p_central_staff,p_role,p_update,p_phone,p_previous)
$$;
revoke all on function public.company_bound_account_phone(text,text,uuid,text,text,boolean,text,text) from public,anon,authenticated,service_role;
grant execute on function public.company_bound_account_phone(text,text,uuid,text,text,boolean,text,text) to service_role;
commit;
