begin;
set local lock_timeout='3s';
do $$ begin
 if (select md5(prosrc) from pg_proc where oid=to_regprocedure('lead_routing.marketplace_communication_facts(bigint)'))
    is distinct from '6833bc1f53d6341e91a943597e3109cb' then raise exception 'Unexpected communication workflow revision'; end if;
end $$;
drop trigger marketplace_web_reply_takeover on lead_routing.marketplace_staff_reply;
drop function lead_routing.marketplace_web_reply_takeover();
create or replace function lead_routing.marketplace_communication_facts(p_id bigint)
returns table(state text,channel text,agency text,staff text,version bigint,requested_at timestamptz,
 accepted_at timestamptz,resolved_at timestamptz,country text,work text,preference text,
 disposition text,event_revision text)
language sql stable set search_path=pg_catalog,lead_routing as $$
 select case when c.closed_at is not null or (action.resolved is not null and
               coalesce(incoming.occurred_at,'-infinity'::timestamptz)<=action.resolved and not (
                 coalesce(incoming.occurred_at,'-infinity'::timestamptz)>=date_trunc('second',action.resolved)
                 and incoming.total>action.event_count)) then 'resolved'
             when acceptance.since is not null then 'staff_active'
             when requested.since is not null or old_owner.held then
                case when c.staff is null then 'handover_requested' else 'waiting_for_staff' end
             else 'ai_active' end,
   i.channel,c.agency,c.staff,c.version,requested.since,acceptance.since,
   coalesce(c.closed_at,action.resolved),i.country,i.work,i.requested_agency,latest.disposition,
   encode(sha256(convert_to(jsonb_build_array(c.version,incoming.provider_event,incoming.occurred_at,incoming.total,action.resolved)::text,'UTF8')),'hex')
 from conversation c join marketplace_inquiry i on i.conversation=c.id
 left join official_whatsapp_takeover t on i.channel='whatsapp' and t.conversation=c.id
 left join lateral (select min(a.created_at) filter(where a.decision='website_staff_takeover') taken,
       max(a.created_at) filter(where a.decision='communication_resolved') resolved,
       (array_agg(a.communication_event_count order by a.created_at desc,a.id desc) filter(where a.decision='communication_resolved'))[1] event_count
   from audit a where a.conversation=c.id and (a.version,a.agency,a.staff)=(c.version,c.agency,c.staff)) action on true
 left join lateral (select min(r.created_at) first_reply from marketplace_staff_reply r where i.channel='website'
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
commit;
