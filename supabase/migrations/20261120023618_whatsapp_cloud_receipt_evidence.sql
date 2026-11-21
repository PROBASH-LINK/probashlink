-- Central official WhatsApp phone only. Requires the existing native Staff and
-- marketplace transport ledgers. No control, send lease or Page subscription changes.
begin;
set local lock_timeout='3s';
create table lead_routing.wa_cloud_receipt (
 peer_digest bytea not null, provider_digest bytea not null,
 delivery text not null check(delivery in ('sent','failed','delivered','read')),
 receipt_at timestamptz not null, error_code integer check(error_code>=0), error_at timestamptz,
 expires_at timestamptz not null,
 primary key(peer_digest,provider_digest)
);
alter table lead_routing.wa_cloud_receipt enable row level security;
revoke all on lead_routing.wa_cloud_receipt from public,anon,authenticated,service_role;
create index wa_cloud_receipt_expiry on lead_routing.wa_cloud_receipt(expires_at);

create function lead_routing.wa_cloud_status_rank(s text) returns integer
language sql immutable parallel safe set search_path='' as $$
 select case s when 'sent' then 1 when 'failed' then 2 when 'delivered' then 3 when 'read' then 4 else 0 end
$$;

-- The normal provider finish and a receipt arriving with a callback UUID both
-- set provider_id. Reconcile exact MIDs here, including a receipt that arrived first.
create function lead_routing.wa_cloud_project_receipt() returns trigger
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare peer bytea; proof wa_cloud_receipt%rowtype;
begin
 if new.provider_id is null then return new; end if;
 if tg_table_name='marketplace_transport_attempt' then
   if new.channel<>'whatsapp' then return new; end if;
   peer:=new.peer_hash;
 else
   select sha256(convert_to(l.recipient,'UTF8')) into peer from conversation c
   join peer_lane l using(account,peer_key) where c.id=new.conversation
   and c.account='1316430438228100' and l.lane='central';
   if peer is null then return new; end if;
 end if;
 select * into proof from wa_cloud_receipt
 where peer_digest=peer and provider_digest=sha256(convert_to(new.provider_id,'UTF8')) and expires_at>clock_timestamp();
 if not found then return new; end if;
 if wa_cloud_status_rank(proof.delivery)>wa_cloud_status_rank(new.delivery) then
   new.delivery:=proof.delivery; new.receipt_at:=proof.receipt_at;
 elsif proof.delivery=new.delivery then new.receipt_at:=greatest(new.receipt_at,proof.receipt_at);
 end if;
 return new;
end $$;
create trigger wa_cloud_receipt_native before update of provider_id on lead_routing.send_attempt
 for each row execute function lead_routing.wa_cloud_project_receipt();
create trigger wa_cloud_receipt_marketplace before update of provider_id on lead_routing.marketplace_transport_attempt
 for each row when (new.channel='whatsapp') execute function lead_routing.wa_cloud_project_receipt();

create function public.app_wa_cloud_receipt(p_account text,p_peer text,p_provider text,p_key uuid,
 p_status text,p_at timestamptz,p_error integer) returns boolean
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare peer bytea; provider bytea; item record; native_key uuid; transport_key uuid; pending boolean:=false;
begin
 if p_account is distinct from '1316430438228100' or coalesce(p_peer,'') !~ '^[0-9]{5,30}$'
  or coalesce(length(p_provider),0) not between 1 and 500 or wa_cloud_status_rank(p_status)=0 or p_at is null
  or p_at not between timestamptz '2000-01-01' and clock_timestamp()+interval '5 minutes'
  or (p_error is not null and (p_error<0 or p_status<>'failed')) then return false; end if;
 peer:=sha256(convert_to(p_peer,'UTF8')); provider:=sha256(convert_to(p_provider,'UTF8'));
 -- All sends reserve their ledger row before the provider call. Lock eligible
 -- reservations in a stable order, so a racing finish either sees this proof
 -- in its BEFORE trigger or is already visible here with its exact provider ID.
 for item in select a.request_id as k,a.provider_id from send_attempt a
   join conversation c on c.id=a.conversation join peer_lane l using(account,peer_key)
   where c.account=p_account and l.recipient=p_peer and l.lane='central'
    and (p_key is null or a.request_id=p_key) and (a.provider_id=p_provider or
      (a.provider_id is null and (a.request_id=p_key or a.started>=clock_timestamp()-interval '7 days')))
   order by a.request_id for update of a loop
   if item.provider_id=p_provider or item.k=p_key then native_key:=item.k; else pending:=true; end if;
 end loop;
 for item in select a.id as k,a.provider_id from marketplace_transport_attempt a
   where a.channel='whatsapp' and a.peer_hash=peer and (p_key is null or a.id=p_key)
    and (a.provider_id=p_provider or (a.provider_id is null and (a.id=p_key or a.started_at>=clock_timestamp()-interval '7 days')))
   order by a.id for update loop
   if item.provider_id=p_provider or item.k=p_key then transport_key:=item.k; else pending:=true; end if;
 end loop;
 if native_key is not null and transport_key is not null then
   raise exception 'Ambiguous WhatsApp receipt ownership' using errcode='23505';
 end if;
 if native_key is null and transport_key is null and not pending then return false; end if;
 delete from wa_cloud_receipt where (peer_digest,provider_digest) in
   (select e.peer_digest,e.provider_digest from wa_cloud_receipt e where e.expires_at<=clock_timestamp()
    order by e.expires_at limit 100 for update skip locked);
 insert into wa_cloud_receipt as r(peer_digest,provider_digest,delivery,receipt_at,error_code,error_at,expires_at)
 values(peer,provider,p_status,p_at,p_error,case when p_error is not null then p_at end,clock_timestamp()+interval '7 days')
 on conflict(peer_digest,provider_digest) do update set
 delivery=case when wa_cloud_status_rank(excluded.delivery)>wa_cloud_status_rank(r.delivery) then excluded.delivery else r.delivery end,
 receipt_at=case when wa_cloud_status_rank(excluded.delivery)>wa_cloud_status_rank(r.delivery) then excluded.receipt_at
                 when excluded.delivery=r.delivery then greatest(r.receipt_at,excluded.receipt_at) else r.receipt_at end,
 error_code=case when excluded.error_at is not null and (r.error_at is null or excluded.error_at>r.error_at)
                  then excluded.error_code else r.error_code end,
 error_at=greatest(r.error_at,excluded.error_at),expires_at=greatest(r.expires_at,excluded.expires_at);
 if native_key is not null then
   update send_attempt set provider_id=p_provider,state='accepted' where request_id=native_key;
 elsif transport_key is not null then
   update marketplace_transport_attempt set provider_id=p_provider where id=transport_key;
 end if;
 -- Unmatched receipts may belong to the existing operational/legacy sender.
 return native_key is not null or transport_key is not null;
end $$;
revoke all on function lead_routing.wa_cloud_status_rank(text),lead_routing.wa_cloud_project_receipt(),
 public.app_wa_cloud_receipt(text,text,text,uuid,text,timestamptz,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_wa_cloud_receipt(text,text,text,uuid,text,timestamptz,integer) to service_role;
do $$
declare route oid:='public.app_wa_cloud_receipt(text,text,text,uuid,text,timestamptz,integer)'::regprocedure;
begin
 if exists(select from pg_proc p cross join lateral aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) a
   where p.oid=route and a.grantee<>p.proowner and a.grantee<>'service_role'::regrole)
 or not has_function_privilege('service_role',route,'EXECUTE')
 or exists(select from pg_class c cross join lateral aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a
   where c.oid='lead_routing.wa_cloud_receipt'::regclass and a.grantee<>c.relowner)
 then raise exception 'Unexpected receipt object access'; end if;
end $$;
commit;
