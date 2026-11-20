-- Reconcile a stale takeover projection only against the current verified owner.
-- A separate successor inquiry retains its independent assignment and consent cutoff.
begin;
set local lock_timeout='3s';
do $guard$
begin
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('public.app_official_whatsapp_take_over(text,bigint)')) is distinct from '06103c01181ed04dede128c87c43bf8e' then
  raise exception 'Unexpected existing WhatsApp takeover implementation'; end if;
end $guard$;
create or replace function public.app_official_whatsapp_take_over(p_agency text,p_id bigint)
returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $f$
declare owner record; last_decision text;
begin
 perform require_marketplace_writes();
 if auth.uid() is null or not exists(select from public.app_marketplace_staff_scope(p_agency,p_id,null) s where s.id=p_id::text) then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501'; end if;
 perform from lead_routing.cursor where account='1316430438228100' for update;
 select c.id,c.agency,c.staff,c.version,i.country,i.work,i.requested_agency into owner
 from conversation c join marketplace_inquiry i on i.conversation=c.id and i.channel='whatsapp'
 join peer_lane l on (l.account,l.peer_key,l.lane)=(c.account,c.peer_key,'central')
 cross join lateral public.app_marketplace_staff_scope(c.agency,c.id,null) s
 where c.id=p_id and c.account='1316430438228100' and c.agency=p_agency and c.closed_at is null
 and (s.id,s.agency,s.staff,s.version::bigint)=(c.id::text,c.agency,c.staff,c.version)
 for update of c;
 if not found then raise exception 'ASSIGNED_STAFF_REQUIRED' using errcode='42501'; end if;
 -- begin() also locks the work row. After taking the locks, a fresh statement sees the winner.
 perform from marketplace_triage t where t.conversation=p_id and t.state in ('queued','working','sending') order by t.id for update;
 if exists(select from marketplace_triage t join marketplace_transport_attempt a on a.id=t.id
   where t.conversation=p_id and t.state='sending' and a.channel='whatsapp' and a.started_at>clock_timestamp()-interval '3 minutes'
   and a.provider_id is null and a.delivery is null) then
   raise exception 'WHATSAPP_AI_SEND_IN_FLIGHT' using errcode='55000'; end if;
 insert into official_whatsapp_takeover(conversation,agency,staff,subject,owner_version)
 values(p_id,owner.agency,owner.staff,auth.uid(),owner.version)
 on conflict(conversation) do update set agency=excluded.agency,staff=excluded.staff,subject=excluded.subject,
   owner_version=excluded.owner_version,taken_at=clock_timestamp()
 where (official_whatsapp_takeover.agency,official_whatsapp_takeover.staff,official_whatsapp_takeover.subject,official_whatsapp_takeover.owner_version)
   is distinct from (excluded.agency,excluded.staff,excluded.subject,excluded.owner_version);
 if found then
   insert into audit(conversation,version,agency,staff,decision,actor)
   values(p_id,owner.version,owner.agency,owner.staff,'official_whatsapp_staff_takeover',auth.uid()::text);
 end if;
 update marketplace_triage t set state='suppressed',lease_until=null where t.conversation=p_id and t.state in('queued','working','sending')
 and not exists(select from marketplace_transport_attempt a where a.id=t.id and (a.provider_id is not null or a.delivery is not null));
 select disposition into last_decision from marketplace_triage where conversation=p_id order by created_at desc,id desc limit 1;
 return jsonb_build_object('state','staff_active','summary',nullif(concat_ws(' · ',owner.country,owner.work,owner.requested_agency,last_decision),''));
end $f$;
commit;
