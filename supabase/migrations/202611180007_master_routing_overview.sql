-- Central project only. Approving a read authority and deploying the UI are separate operations.
begin;
create table lead_routing.master_read_control (
  account text primary key check(account='1316430438228100'),
  organization_id uuid references public.app_organizations(id)
);
alter table lead_routing.master_read_control enable row level security;
revoke all on lead_routing.master_read_control from public,anon,authenticated,service_role;
insert into lead_routing.master_read_control values ('1316430438228100',null);

create function public.app_master_routing_overview(p_org uuid,p_agency text,p_view text,p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; items jsonb; counts jsonb; page_size constant integer:=25;
begin
  if auth.uid() is null or p_org is null or coalesce(auth.jwt()->>'aal','') not in ('aal1','aal2')
    or app_private.session_is_active() is not true or app_private.master_identity(auth.uid(),p_org) is not true
    or not exists(select 1 from lead_routing.master_read_control where organization_id=p_org)
  then raise exception 'MASTER_ROUTING_DENIED' using errcode='42501'; end if;
  if p_view is null or p_view not in ('assignments','unassigned','history','processing')
    or (p_agency is not null and not exists(select 1 from lead_routing.agency where id=p_agency))
    or (p_before is not null and p_before<=0) then raise exception 'INVALID_ROUTING_FILTER' using errcode='22023'; end if;
  select jsonb_build_object('total',count(*),'assigned',count(staff),'unassigned',count(*)-count(staff))
    into counts from lead_routing.conversation
    where account='1316430438228100' and closed_at is null and (p_agency is null or agency=p_agency);
  if p_view='history' then
    select coalesce(jsonb_agg(to_jsonb(item) order by item.sort_id desc),'[]'::jsonb) into items from (
      select a.id sort_id,a.id::text cursor,a.conversation::text lead,a.agency,a.staff,a.decision state,a.created_at occurred
      from lead_routing.audit a join lead_routing.conversation c on c.id=a.conversation
      where c.account='1316430438228100' and (p_agency is null or a.agency=p_agency) and (p_before is null or a.id<p_before)
      order by a.id desc limit page_size+1
    ) item;
  else
    select coalesce(jsonb_agg(to_jsonb(item) order by item.sort_id desc),'[]'::jsonb) into items from (
      select d.id sort_id,d.id::text cursor,d.id::text lead,d.agency,d.staff,d.state,
        d.pending,d.failed
      from lead_routing.delivery_status d join lead_routing.conversation c using(id)
      where c.account='1316430438228100' and c.closed_at is null and (p_agency is null or d.agency=p_agency)
        and (p_before is null or d.id<p_before)
        and (p_view='assignments' or (p_view='unassigned' and d.staff is null) or
          (p_view='processing' and d.staff is not null and (d.failed>0 or d.pending>0)))
      order by d.id desc limit page_size+1
    ) item;
  end if;
  result:=jsonb_build_object('counts',counts,'next',case when jsonb_array_length(items)>page_size then items->(page_size-1)->>'cursor' end,
    'rows',coalesce((select jsonb_agg(x.item-'sort_id'-'cursor' order by x.n) from jsonb_array_elements(items) with ordinality x(item,n) where x.n<=page_size),'[]'::jsonb));
  return result;
end $$;
revoke all on function public.app_master_routing_overview(uuid,text,text,bigint) from public,anon,authenticated,service_role;
grant execute on function public.app_master_routing_overview(uuid,text,text,bigint) to authenticated;
commit;
