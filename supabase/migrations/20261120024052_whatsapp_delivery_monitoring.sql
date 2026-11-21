-- Requires the official WhatsApp receipt migration, the marketplace Staff scope
-- and the existing native, AI and linked-contact send ledgers.
begin;
set local lock_timeout='3s';
create function lead_routing.wa_cloud_delivery_rows(p_id bigint,p_agency text,p_since timestamptz)
returns table(attempt uuid,source text,status text,started_at timestamptz,receipt_at timestamptz,error_code integer,excerpt text)
language plpgsql stable security invoker set search_path=pg_catalog,lead_routing as $$
begin
 return query
 with outbound as (
   select n.request_id as attempt,n.conversation,'staff'::text as source,coalesce(n.delivery,n.state) as status,
    n.started as started_at,n.receipt_at,n.provider_id,sha256(convert_to(l.recipient,'UTF8')) as peer,
    case when p_id is not null then left(r.body,140) end as excerpt
   from send_attempt n join conversation c on c.id=n.conversation join peer_lane l using(account,peer_key)
   left join marketplace_staff_reply r on (r.request_id,r.conversation)=(n.request_id,c.id)
   where c.account='1316430438228100' and l.lane='central' and (p_id is null or c.id=p_id)
    and (p_agency is null or c.agency=p_agency) and (p_since is null or n.started>=p_since)
   union all
   select t.id,c.id,'assistant',coalesce(t.delivery,case when t.provider_id is not null then 'accepted' else a.state end),
    t.started_at,t.receipt_at,t.provider_id,t.peer_hash,case when p_id is not null then left(a.reply,140) end
   from marketplace_transport_attempt t join marketplace_triage a on a.id=t.id join conversation c on c.id=a.conversation
   where t.channel='whatsapp' and (p_id is null or c.id=p_id)
    and (p_agency is null or c.agency=p_agency) and (p_since is null or t.started_at>=p_since)
   union all
   select t.id,c.id,'staff',coalesce(t.delivery,case when t.provider_id is not null then 'accepted' else r.state end),
    t.started_at,t.receipt_at,t.provider_id,t.peer_hash,case when p_id is not null then left(r.body,140) end
   from marketplace_transport_attempt t join marketplace_contact_staff_reply r on r.request_id=t.id
   join conversation c on c.id=r.conversation where t.channel='whatsapp' and (p_id is null or c.id=p_id)
    and (p_agency is null or c.agency=p_agency) and (p_since is null or t.started_at>=p_since)
 )
 select o.attempt,o.source,o.status,o.started_at,o.receipt_at,case when o.status='failed' then proof.error_code end,o.excerpt
 from outbound o left join wa_cloud_receipt proof on proof.peer_digest=o.peer
  and proof.provider_digest=sha256(convert_to(o.provider_id,'UTF8'));
end $$;

create function public.app_wa_cloud_staff_delivery(p_agency text,p_id bigint) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,lead_routing as $$
begin
 if p_id is null or p_agency is null or not exists(
    select from public.app_marketplace_staff_scope(p_agency,p_id,null) s where s.id=p_id::text and s.agency=p_agency
 ) then raise exception 'Current assigned Staff required' using errcode='42501'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(x) order by x.started_at desc,x.attempt),'[]'::jsonb) from (
  select * from wa_cloud_delivery_rows(p_id,p_agency,null) order by started_at desc,attempt limit 50
 ) x);
end $$;

create function public.app_wa_cloud_master_delivery(p_org uuid,p_agency text) returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,lead_routing as $$
begin
 perform require_marketplace_master(p_org);
 return (select coalesce(jsonb_object_agg(q.status,q.n),'{}'::jsonb) from (
  select h.status,count(*) n from wa_cloud_delivery_rows(null,p_agency,now()-interval '30 days') h group by h.status
 ) q);
end $$;
revoke all on function lead_routing.wa_cloud_delivery_rows(bigint,text,timestamptz),
 public.app_wa_cloud_staff_delivery(text,bigint),public.app_wa_cloud_master_delivery(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_wa_cloud_staff_delivery(text,bigint),public.app_wa_cloud_master_delivery(uuid,text) to authenticated;
do $$
begin
 if exists(select from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
 where p.oid in ('public.app_wa_cloud_staff_delivery(text,bigint)'::regprocedure,'public.app_wa_cloud_master_delivery(uuid,text)'::regprocedure)
 and a.grantee<>p.proowner and a.grantee<>'authenticated'::regrole) then raise exception 'Unexpected read RPC privileges'; end if;
end $$;
commit;
