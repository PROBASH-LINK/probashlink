begin;
set local lock_timeout='3s';
lock table lead_routing.marketplace_triage in share row exclusive mode;
-- Preserve pending ownership and active customers' ability to use their existing receipt.
do $$ begin
 if exists(select from lead_routing.conversation c join lead_routing.audit a on a.conversation=c.id
     where a.decision='customer_requested_human_routing' and c.closed_at is null)
 then raise exception 'Open human referrals require the current assignment and continuation rules'; end if;
end $$;
drop trigger marketplace_route_new_handover on lead_routing.marketplace_triage;
do $patch$ declare f regprocedure:=to_regprocedure('public.app_marketplace_web_inquiry(text,uuid,text,text,text,text,text,uuid,boolean,boolean)');
begin
 if (select md5(prosrc) from pg_proc where oid=f) is distinct from 'a95510d00c08f6fa373273371aa864bb' then raise exception 'Unexpected public.app_marketplace_web_inquiry revision'; end if;
 execute replace(pg_get_functiondef(f),$old$select * into strict ctx from marketplace_inquiry where conversation=target and channel='website';
      -- Reuse the scope of the authenticated parent receipt on an ordinary follow-up.
      if c.campaign='marketplace-human' and not p_change_preference
         and exists(select from audit mark where mark.conversation=target and mark.decision='customer_requested_human_routing') then
        p_country:=coalesce(p_country,ctx.country); p_work:=coalesce(p_work,ctx.work);
        p_service:=coalesce(p_service,ctx.service); p_agency:=coalesce(p_agency,c.preferred_agency);
      end if;$old$,$new$select * into strict ctx from marketplace_inquiry where conversation=target and channel='website';$new$);
 if (select md5(prosrc) from pg_proc where oid=f) is distinct from 'b236fb25b46b5ed5369c1a5d22ebf951' then raise exception 'Unverified public.app_marketplace_web_inquiry change'; end if;
end $patch$;
do $patch$ declare f regprocedure:=to_regprocedure('lead_routing.assign_pending(bigint,text)');
begin
 if (select md5(prosrc) from pg_proc where oid=f) is distinct from '590139922ab4b6af1604bb15ae49fed9' then raise exception 'Unexpected lead_routing.assign_pending revision'; end if;
 execute replace(pg_get_functiondef(f),$old$and (context.service is null or offer.id=context.service)
          and ((offer.country=context.country and offer.work=context.work) or
           (inquiry.campaign='marketplace-human' and context.channel in ('website','whatsapp')
            and a.id in ('alislah','thawabet','srp','mahmuda','ayman')
            and exists(select from lead_routing.audit mark where mark.conversation=p_id and mark.decision='customer_requested_human_routing')
            and exists(select from lead_routing.marketplace_service topic where topic.id=offer.id and topic.opportunity_type='information')
            and (context.country is null or offer.country=context.country)
            and (context.work is null or offer.work=context.work)))$old$,$new$and offer.country=context.country and offer.work=context.work
          and (context.service is null or offer.id=context.service)$new$);
 if (select md5(prosrc) from pg_proc where oid=f) is distinct from '953842bd951b2db91d2a2f5fe9520b8a' then raise exception 'Unverified lead_routing.assign_pending change'; end if;
end $patch$;
drop function lead_routing.marketplace_route_new_handover();
drop function lead_routing.marketplace_handoff_agencies(text);
drop function lead_routing.marketplace_handoff_words(text);
commit;
