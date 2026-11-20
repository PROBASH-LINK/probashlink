-- Serialize Staff lifecycle evidence with the existing conversation lock. No historic customer changes.
begin;
set local lock_timeout='3s';
do $$ begin
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('lead_routing.marketplace_communication_facts(bigint)')) is distinct from '6833bc1f53d6341e91a943597e3109cb'
    or (select md5(prosrc) from pg_proc where oid=to_regprocedure('lead_routing.marketplace_web_reply_takeover()')) is distinct from '52fc6daf2bf98bb83e861bdbeb4ca625'
 then raise exception 'Unexpected Staff workflow revision'; end if;
end $$;
create or replace function lead_routing.marketplace_communication_facts(p_id bigint)
returns table(state text,channel text,agency text,staff text,version bigint,requested_at timestamptz,
 accepted_at timestamptz,resolved_at timestamptz,country text,work text,preference text,
 disposition text,event_revision text)
language sql stable set search_path=pg_catalog,lead_routing as $$
 select case when c.closed_at is not null or (action.resolved is not null and action.resolved_id>coalesce(action.reopened_id,0) and
               coalesce(replied.last_reply,'-infinity'::timestamptz)<=action.resolved and
               coalesce(incoming.occurred_at,'-infinity'::timestamptz)<=action.resolved and not (
                 coalesce(incoming.occurred_at,'-infinity'::timestamptz)>=date_trunc('second',action.resolved)
                 and incoming.total>action.event_count)) then 'resolved'
             when acceptance.since is not null then 'staff_active'
             when requested.since is not null or old_owner.held then
                case when c.staff is null then 'handover_requested' else 'waiting_for_staff' end
             else 'ai_active' end,
   i.channel,c.agency,c.staff,c.version,requested.since,acceptance.since,
   coalesce(c.closed_at,action.resolved),i.country,i.work,i.requested_agency,latest.disposition,
   encode(sha256(convert_to(jsonb_build_array(c.version,incoming.provider_event,incoming.occurred_at,incoming.total,replied.last_reply,replied.total,action.resolved_id,action.reopened_id)::text,'UTF8')),'hex')
 from conversation c join marketplace_inquiry i on i.conversation=c.id
 left join official_whatsapp_takeover t on i.channel='whatsapp' and t.conversation=c.id
 left join lateral (select min(a.created_at) filter(where a.decision='website_staff_takeover') taken,
       (array_agg(a.created_at order by a.id desc) filter(where a.decision='communication_resolved'))[1] resolved,
       max(a.id) filter(where a.decision='communication_resolved') resolved_id,
       max(a.id) filter(where a.decision='website_staff_reopened') reopened_id,
       (array_agg(a.communication_event_count order by a.id desc) filter(where a.decision='communication_resolved'))[1] event_count
   from audit a where a.conversation=c.id and (a.version,a.agency,a.staff)=(c.version,c.agency,c.staff)) action on true
 left join lateral (select min(r.created_at) first_reply,max(r.created_at) last_reply,count(*) total from marketplace_staff_reply r where i.channel='website'
       and (r.conversation,r.version,r.agency,r.staff)=(c.id,c.version,c.agency,c.staff)) replied on true
 cross join lateral (select case when i.channel='whatsapp' and (t.owner_version,t.agency,t.staff)=(c.version,c.agency,c.staff)
       then t.taken_at when i.channel='website' then least(action.taken,replied.first_reply) end since) acceptance
 cross join lateral (select t.conversation is not null or exists(select from audit a where a.conversation=c.id
       and a.decision='website_staff_takeover') or exists(select from marketplace_staff_reply r where i.channel='website'
       and r.conversation=c.id) held) old_owner
 left join lateral (select min(q.created_at) since from marketplace_triage q where q.conversation=c.id
       and q.disposition='handover') requested on true
 left join lateral (select q.disposition from marketplace_triage q where q.conversation=c.id
       order by q.created_at desc,q.id desc limit 1) latest on true
 left join lateral (select m.provider_event,m.occurred_at,count(*) over(partition by date_trunc('second',m.occurred_at)) total from event e join message m using(account,provider_event)
       where e.conversation=c.id and m.content->>'type' not in ('reaction','status')
       order by m.occurred_at desc,m.provider_event desc limit 1) incoming on true
 where c.id=p_id and c.account='1316430438228100' and i.channel in ('website','whatsapp')
$$;

create or replace function lead_routing.marketplace_web_reply_takeover() returns trigger
language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
 if not exists(select from marketplace_inquiry where conversation=new.conversation and channel='website') then return null; end if;
 -- A concurrent AI publication holds SHARE on this conversation. Refuse the competing transaction
 -- and let the caller reuse its idempotency key after the competing commit.
 perform from conversation where id=new.conversation and account='1316430438228100' and closed_at is null
   and (agency,staff,version)=(new.agency,new.staff,new.version) for update nowait;
 if not found then raise exception 'INQUIRY_CHANGED' using errcode='40001'; end if;
 if not exists(select from audit where conversation=new.conversation and version=new.version and decision='website_staff_takeover') then
   insert into audit(conversation,version,agency,staff,decision,actor)
    values(new.conversation,new.version,new.agency,new.staff,'website_staff_takeover',new.subject::text);
 end if;
 -- The enclosing conversation lock serializes resolution and new replies. Postgres transaction
 -- timestamps can be equal or older even when the distinct reply commits after the resolution.
 if (select a.decision from audit a where a.conversation=new.conversation and a.version=new.version
       and (a.agency,a.staff)=(new.agency,new.staff) and a.decision in('communication_resolved','website_staff_reopened')
       order by a.id desc limit 1)='communication_resolved' then
   insert into audit(conversation,version,agency,staff,decision,actor,created_at)
   values(new.conversation,new.version,new.agency,new.staff,'website_staff_reopened',new.subject::text,clock_timestamp());
 end if;
 update marketplace_triage set state='suppressed',lease=null,lease_until=null
   where conversation=new.conversation and state in ('working','queued');
 return null;
end $$;
commit;
