-- Private read adapters over original evidence; no copied events or applicant/provider payloads.
begin;
set local lock_timeout='5s';

create function app_private.s17_protected_source(relation_name text, fields text[]) returns boolean
language sql stable set search_path='' as $$
 select exists(select from pg_class c where c.oid=to_regclass(relation_name) and c.relkind in ('r','p')
   and c.relrowsecurity and c.relowner='postgres'::regrole
   and not exists(select from unnest(fields) f where not exists(select from pg_attribute a
      where a.attrelid=c.oid and a.attname=f and a.attnum>0 and not a.attisdropped))
   and not exists(select from unnest(array['anon','authenticated']) u where
      has_table_privilege(u,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE') or has_any_column_privilege(u,c.oid,'INSERT,UPDATE')))
$$;

-- A Meta request persists a conversation and exact ownership version. Resolve the historical
-- agency from that version's routing journal, never from the conversation's current agency alone.
create function app_private.s17_request_agency(inquiry bigint,owner_version bigint,agency text) returns text
language sql stable set search_path='' as $$
 select a.agency from lead_routing.audit a where a.conversation=$1 and a.version=$2 and a.agency is not null
 and ($3 is null or a.agency=$3)
 and not exists(select from lead_routing.audit b where b.conversation=a.conversation and b.version=a.version and b.agency<>a.agency)
 limit 1
$$;

-- When a source lacks an ownership version, an observed timestamp only proves agency attribution
-- for an inquiry with ONE historical agency, a preceding recorded assignment, and the same current tenant.
create function app_private.s17_single_agency(inquiry bigint,at_time timestamptz,agency text) returns text
language sql stable set search_path='' as $$
 select c.agency from lead_routing.conversation c where c.id=$1 and ($3 is null or c.agency=$3)
 and exists(select from lead_routing.audit h where h.conversation=c.id and h.agency=c.agency
   and h.decision in ('assign','assigned','reassigned') and h.created_at<=$2)
 and not exists(select from lead_routing.audit h where h.conversation=c.id and h.agency<>c.agency)
$$;

-- Keep personal native record authorization independent of the historical agency event. A missing
-- live business table cannot break the separately authorized administrative audit timeline.
create function app_private.s17_native_visible(module_name text,record_no bigint,org uuid,viewer uuid,aliases text[]) returns boolean
language plpgsql stable set search_path='' as $$
begin
 if org is null or viewer is distinct from auth.uid() or aliases is null then return false;end if;
 if module_name='finance' then
   return exists(select from public.money_receipts r join public.passport_list p on p.id=r.passport_id
     where r.id=record_no and app_private.s15_bound(org,'money_receipts',r.id::text,viewer)
     and btrim(p.staff)=any(aliases) and app_private.s15_bound(org,'passport_list',p.id::text,viewer));
 end if;
 return exists(select from public.passport_list p where p.id=record_no and btrim(p.staff)=any(aliases)
   and app_private.s15_bound(org,'passport_list',p.id::text,viewer));
exception when undefined_table or undefined_column or undefined_function then return false;
end $$;

-- Optional ledgers must be present, tenant-bound, and protected from client writes. Metadata
-- availability is established before a source contributes any totals. Coverage describes each
-- source, not a guarantee that all operational events in its module were ever logged.
create function app_private.s17_source_coverage(p_role text,p_agency text,p_actor uuid,p_keys text[],p_from timestamptz,p_until timestamptz)
returns table(source text,module text,state text) language plpgsql stable set search_path='' as $$
declare routing boolean; replies boolean; ops boolean; crm boolean; receipt boolean; provider boolean; receipt_evidence boolean; prefs boolean;
  registration boolean; notice boolean; comments boolean; team_partial boolean:=false; org uuid; delegated boolean:=p_role in ('master_admin','central_admin','agency_admin');
begin
 if p_actor is null or p_actor is distinct from auth.uid() or (p_agency is null and p_role<>'master_admin') then raise insufficient_privilege;end if;
 routing:=app_private.s17_protected_source('lead_routing.audit',array['id','agency','version','conversation','decision','actor','staff','created_at']);
 replies:=routing and app_private.s17_protected_source('lead_routing.official_meta_reply',array['request_id','thread','subject','ownership_version','created_at','accepted_at','provider_id','status'])
  and app_private.s17_protected_source('lead_routing.official_meta_thread',array['id','inquiry','channel','account','peer']);
 provider:=replies and app_private.s17_protected_source('lead_routing.official_meta_event',array['id','thread','channel','account','peer','payload','kind','received_at']);
 receipt_evidence:=app_private.s17_protected_source('app_private.s15_posted_requests',array['actor','org','agency','request_id','receipt_id','occurred_at']);
 receipt:=receipt_evidence and (p_agency is null or p_agency='alislah');
 crm:=app_private.s17_protected_source('app_private.s16_marketing_events',array['actor','agency','id','occurred_at','target','section','action'])
   and (p_agency is null or p_agency='alislah');
 ops:=app_private.s17_protected_source('app_private.operations_work_audit',array['id','company','actor_id','passport_id','field','created_at'])
   and (p_agency is null or p_agency=any(array['alislah','thawabet','srp','ayman','mahmuda']));
 if not delegated then
   if p_role in ('finance_staff','operations_staff','marketing_staff') then
     org:=app_private.s15_org(p_agency);
     if org is null or app_private.s15_staff_aliases(p_agency) is null or not app_private.s15_table('app_record_ownership') then
       receipt:=false;crm:=false;ops:=false;
     end if;
   end if;
   receipt:=receipt and app_private.s15_table('money_receipts') and app_private.s15_table('passport_list');
   ops:=ops and app_private.s15_table('passport_list');
   if p_role='marketing_staff' then crm:=crm and app_private.s15_table('leads') and app_private.s16_crm_read_ready();end if;
   if p_role='team_leader' and 'audit.team.view'=any(p_keys) then team_partial:=app_private.s17_team_subjects(p_agency) is null;end if;
 end if;
 prefs:=routing and app_private.s17_protected_source('lead_routing.official_whatsapp_preference_event',array['account','provider_event','peer_key','opted_out','occurred_at'])
   and app_private.s17_protected_source('lead_routing.event',array['account','provider_event','conversation']);
 registration:=app_private.s17_protected_source('lead_routing.marketplace_registry_audit',array['agency','registered_by','registered_at']);
 notice:=app_private.s17_protected_source('lead_routing.marketplace_sla_notice',array['id','agency','opened_at'])
    and app_private.s17_protected_source('lead_routing.marketplace_sla_episode',array['notice_id','opened_at']);
 comments:=routing and app_private.s17_protected_source('lead_routing.official_meta_interaction_action',array['key','surface','provider_id','actor','created_at','action'])
   and app_private.s17_protected_source('lead_routing.official_meta_interaction',array['surface','provider_id','inquiry','detail']);
 return query select x.s,x.m,case when not app_private.s17_module_allowed(p_role,x.m,p_keys) then 'denied'
   when not x.can_read then 'unavailable' when x.incomplete then 'partial' else 'available' end
 from (values
   ('marketplace_registration','agency',registration,false),('staff_receipts','finance',receipt,false),('marketing_leads','leads',crm,false),
   ('routing_history','tasks',routing,team_partial),('routing_history','inquiries',routing,false),('routing_history','whatsapp',routing,false),
   ('operations_journal','medical',ops,false),('operations_journal','visa',ops,false),
   ('operations_journal','bmet',ops,false),('operations_journal','flight',ops,false),
   ('official_requests','whatsapp',replies,true),('official_requests','messenger',replies,true),
   ('official_acknowledgements','whatsapp',replies and delegated,true),('official_acknowledgements','messenger',replies and delegated,true),
   ('official_delivery','whatsapp',provider and delegated,true),('official_delivery','messenger',provider and delegated,true),
   ('official_preferences','whatsapp',prefs and delegated,true),('official_comments','facebook',comments,true),
   ('internal_notices','notifications',notice and delegated,false),
   ('document_access','documents',false,false),('passport_actions','passports',false,false),
   ('interview_decisions','interviews',false,false),('iqama_actions','iqama',false,false),
   ('campaign_changes','campaigns',false,false),('independent_payment_decisions','finance',false,false)
 ) x(s,m,can_read,incomplete);
end $$;

create function app_private.s17_source_events(p_role text,p_agency text,p_actor uuid,p_keys text[],p_from timestamptz,p_until timestamptz)
returns setof app_private.s17_event language plpgsql stable set search_path='' set plan_cache_mode='force_custom_plan' as $$
declare
  allowed text[]; delegated boolean:=p_role in ('master_admin','central_admin','agency_admin'); team uuid[]:='{}';
  aliases text[]; bound_org uuid;
begin
 if p_actor is distinct from auth.uid() or p_actor is null or (p_agency is null and p_role<>'master_admin')
   or p_from is null or p_until is null then raise insufficient_privilege;end if;
 if p_until<=p_from then return;end if;
 select coalesce(array_agg(c.source||'.'||c.module),'{}') into allowed from
   app_private.s17_source_coverage(p_role,p_agency,p_actor,p_keys,p_from,p_until) c where c.state in ('available','partial');
 if not delegated then
   bound_org:=app_private.s15_org(p_agency);aliases:=app_private.s15_staff_aliases(p_agency);
   if p_role='team_leader' and 'audit.team.view'=any(p_keys) then team:=coalesce(app_private.s17_team_subjects(p_agency),'{}');end if;
 end if;
 if 'marketplace_registration.agency'=any(allowed) then
   return query select 'registration-'||encode(sha256(convert_to(a.agency,'UTF8')),'hex'),a.registered_at,a.agency,a.registered_by,
     'human',null::text,'agency','agency.registered','success','marketplace_registration',null::text,null::text,null::text,null::text
     from lead_routing.marketplace_registry_audit a where a.registered_at>=p_from and a.registered_at<p_until
       and (p_agency is null or a.agency=p_agency);
 end if;
 if 'staff_receipts.finance'=any(allowed) then
   return query select 'receipt-'||e.org||'-'||e.request_id,e.occurred_at,e.agency,e.actor,'human','finance_staff','finance',
     'receipt.posted','success','staff_receipts',null::text,null::text,e.request_id::text,null::text
     from app_private.s15_posted_requests e where e.occurred_at>=p_from and e.occurred_at<p_until
     and (p_agency is null or e.agency=p_agency) and e.agency='alislah' and (delegated or e.actor=p_actor)
     and (delegated or e.org=bound_org and app_private.s17_native_visible('finance',e.receipt_id,bound_org,p_actor,aliases));
 end if;
 if 'marketing_leads.leads'=any(allowed) then
   return query select 'marketing-'||e.id,e.occurred_at,e.agency,e.actor,'human','marketing_staff','leads',
     'lead.'||e.action||'.changed','success','marketing_leads',
     case when not delegated then 'lead' end,case when not delegated then e.target::text end,null::text,null::text
     from app_private.s16_marketing_events e where e.occurred_at>=p_from and e.occurred_at<p_until and e.section='leads'
     and e.action in ('status','followup','note') and (p_agency is null or e.agency=p_agency)
     and (delegated or (e.actor=p_actor and p_role='marketing_staff' and exists(select from app_private.s16_lead_rows(p_agency,e.target))));
 end if;
 if allowed && array['routing_history.tasks','routing_history.inquiries','routing_history.whatsapp'] then
   return query with scoped as materialized (
     select a.*,case when a.decision in ('inquiry_work_updated','inquiry_completed','followup_scheduled','followup_cleared') then 'tasks'
       when a.decision='official_whatsapp_staff_takeover' then 'whatsapp' else 'inquiries' end as mod,
       case when a.actor~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         and a.decision in ('inquiry_work_updated','inquiry_completed','followup_scheduled','followup_cleared','staff_took_over','official_whatsapp_staff_takeover') then a.actor::uuid end subject
     from lead_routing.audit a where a.created_at>=p_from and a.created_at<p_until and a.agency is not null
       and (p_agency is null or a.agency=p_agency) and (delegated or a.actor=p_actor::text or a.actor=any(team::text[]))
       and a.decision in ('assign','assigned','reassigned','inquiry_work_updated','inquiry_completed','followup_scheduled','followup_cleared',
          'human_assistance_requested','staff_took_over','official_whatsapp_staff_takeover'))
   select 'routing-'||a.id,a.created_at,a.agency,a.subject,case when a.subject is not null then 'human'
     when a.actor='phase4_migration' and a.decision='followup_cleared' then 'imported'
     when a.actor in ('postgres','service_role') and a.decision in ('assign','assigned','reassigned') or a.actor='marketplace_intake' and a.decision='human_assistance_requested' then 'system' else 'unknown' end,
     null::text,a.mod,'routing.'||a.decision,'success','routing_history',
     case when not delegated and a.subject=p_actor and p_role='marketing_staff' and 'inquiry.view'=any(p_keys) then 'inquiry' end,
     case when not delegated and a.subject=p_actor and p_role='marketing_staff' and 'inquiry.view'=any(p_keys) then a.conversation::text end,null::text,null::text
   from scoped a where ('routing_history.'||a.mod)=any(allowed) and (delegated or (
     a.subject=p_actor and lead_routing.marketplace_work_visible(p_agency,'staff',a.conversation)) or (
       a.mod='tasks' and a.subject=any(team) and exists(select from lead_routing.conversation c join lead_routing.staff s
       on (s.agency,s.id)=(c.agency,c.staff) where c.id=a.conversation and c.agency=p_agency and s.auth_user_id=a.subject
       and s.active and not s.suspended and s.membership_verified_until>statement_timestamp())));
 end if;
 if allowed && array['operations_journal.medical','operations_journal.visa','operations_journal.bmet','operations_journal.flight'] then
   return query select 'workflow-'||a.id,a.created_at,a.company,a.actor_id,'human',null::text,m.module,m.module||'.workflow.updated',
     'success','operations_journal',null::text,null::text,null::text,null::text
     from app_private.operations_work_audit a join (values('medical_status','medical'),('visa_status','visa'),
       ('bmet_status','bmet'),('bmet_training_status','bmet'),('ticket_status','flight')) m(field,module) on m.field=a.field
     where a.created_at>=p_from and a.created_at<p_until and (p_agency is null or a.company=p_agency)
       and a.company in ('alislah','ayman','thawabet','srp','mahmuda') and ('operations_journal.'||m.module)=any(allowed)
       and (delegated or a.actor_id=p_actor and app_private.s17_native_visible(m.module,a.passport_id,bound_org,p_actor,aliases));
 end if;
 if allowed && array['official_requests.whatsapp','official_requests.messenger'] then
   return query select 'meta-request-'||r.request_id,r.created_at,h.agency,r.subject,'human',null::text,t.channel,'reply.requested',
     'requested','official_requests',null::text,null::text,r.request_id::text,null::text
   from lead_routing.official_meta_reply r join lead_routing.official_meta_thread t on t.id=r.thread
   cross join lateral (select app_private.s17_request_agency(t.inquiry,r.ownership_version,p_agency) agency) h
   where r.created_at>=p_from and r.created_at<p_until and r.subject is not null and h.agency is not null
     and (p_agency is null or exists(select from lead_routing.audit a where a.agency=p_agency and (a.conversation,a.version)=(t.inquiry,r.ownership_version)))
     and (t.channel,t.account) in (('whatsapp','1495328603655136'),('messenger','1444015505466912'))
     and ('official_requests.'||t.channel)=any(allowed) and (delegated or r.subject=p_actor and app_private.s16_work_owned(p_agency,t.inquiry));
 end if;
 if allowed && array['official_acknowledgements.whatsapp','official_acknowledgements.messenger'] then
   return query select 'meta-accepted-'||r.request_id,r.accepted_at,h.agency,null::uuid,'provider',null::text,t.channel,'reply.accepted',
     'accepted','official_acknowledgements',null::text,null::text,r.request_id::text,null::text
   from lead_routing.official_meta_reply r join lead_routing.official_meta_thread t on t.id=r.thread
   cross join lateral (select app_private.s17_request_agency(t.inquiry,r.ownership_version,p_agency) agency) h
   where r.accepted_at>=p_from and r.accepted_at<p_until and r.status='accepted' and nullif(r.provider_id,'') is not null
     and h.agency is not null and (p_agency is null or exists(select from lead_routing.audit a where a.agency=p_agency and (a.conversation,a.version)=(t.inquiry,r.ownership_version)))
     and (t.channel,t.account) in (('whatsapp','1495328603655136'),('messenger','1444015505466912'))
     and ('official_acknowledgements.'||t.channel)=any(allowed);
 end if;
 if allowed && array['official_delivery.whatsapp','official_delivery.messenger'] then
   return query select 'meta-receipt-'||e.id||'-'||r.request_id,e.received_at,h.agency,null::uuid,'provider',null::text,t.channel,'reply.'||v.status,
     case when v.status='failed' then 'failure' else 'delivered' end,'official_delivery',null::text,null::text,r.request_id::text,null::text
   from lead_routing.official_meta_event e join lead_routing.official_meta_thread t
     on (t.channel,t.account,t.peer)=(e.channel,e.account,e.peer) and (e.thread is null or e.thread=t.id)
   join lead_routing.official_meta_reply r on r.thread=t.id and r.provider_id is not null
     and (t.channel='whatsapp' and e.payload->>'id'=r.provider_id or t.channel='messenger' and
       jsonb_typeof(e.payload#>'{delivery,mids}')='array' and (e.payload#>'{delivery,mids}') ? r.provider_id)
   cross join lateral (select app_private.s17_request_agency(t.inquiry,r.ownership_version,p_agency) agency) h
   cross join lateral (select case when t.channel='whatsapp' then e.payload->>'status' else 'delivered' end status) v
   where e.received_at>=p_from and e.received_at<p_until and e.kind='receipt' and v.status in ('delivered','failed','read') and h.agency is not null
     and (t.channel,t.account) in (('whatsapp','1495328603655136'),('messenger','1444015505466912'))
     and ('official_delivery.'||t.channel)=any(allowed)
     and not exists(select from lead_routing.official_meta_reply other join lead_routing.official_meta_thread ot on ot.id=other.thread
       where other.request_id<>r.request_id and (ot.channel,ot.account,ot.peer)=(t.channel,t.account,t.peer)
       and other.provider_id=r.provider_id);
 end if;
 if 'official_preferences.whatsapp'=any(allowed) then
   return query select 'wa-preference-'||encode(sha256(convert_to(p.account||':'||p.provider_event,'UTF8')),'hex'),p.occurred_at,h.agency,
     null::uuid,'provider',null::text,'whatsapp',case when p.opted_out then 'contact.opted_out' else 'contact.opted_in' end,
     'success','official_preferences',null::text,null::text,null::text,null::text
   from lead_routing.official_whatsapp_preference_event p join lead_routing.event e on (e.account,e.provider_event)=(p.account,p.provider_event)
   cross join lateral (select app_private.s17_single_agency(e.conversation,p.occurred_at,p_agency) agency) h
   where p.occurred_at>=p_from and p.occurred_at<p_until and p.account='1316430438228100' and h.agency is not null;
 end if;
 if 'official_comments.facebook'=any(allowed) then
   return query select 'meta-comment-'||a.key,a.created_at,h.agency,a.actor,'human',null::text,'facebook','comment.'||a.action||'.requested',
     'requested','official_comments',null::text,null::text,a.key::text,null::text
   from lead_routing.official_meta_interaction_action a join lead_routing.official_meta_interaction i
     on (i.surface,i.provider_id)=(a.surface,a.provider_id) and i.detail->>'account'='1444015505466912'
   cross join lateral (select app_private.s17_single_agency(i.inquiry,a.created_at,p_agency) agency) h
   where a.created_at>=p_from and a.created_at<p_until and a.surface='comment' and a.action='reply'
     and h.agency is not null and (delegated or a.actor=p_actor and app_private.s16_work_owned(p_agency,i.inquiry));
 end if;
 if 'internal_notices.notifications'=any(allowed) then
   return query select 'notice-'||n.id||'-'||(extract(epoch from episode.opened_at)*1000000)::bigint,episode.opened_at,n.agency,
     null::uuid,'system',null::text,'notifications','notice.opened','success','internal_notices',null::text,null::text,null::text,'internal.notice'
   from lead_routing.marketplace_sla_notice n cross join lateral (
     select n.opened_at where n.opened_at>=p_from and n.opened_at<p_until union
     select h.opened_at from lead_routing.marketplace_sla_episode h where h.notice_id=n.id and h.opened_at>=p_from and h.opened_at<p_until) episode
   where p_agency is null or n.agency=p_agency;
 end if;
end $$;
revoke all on function app_private.s17_protected_source(text,text[]),app_private.s17_request_agency(bigint,bigint,text),
 app_private.s17_single_agency(bigint,timestamptz,text),app_private.s17_native_visible(text,bigint,uuid,uuid,text[]),app_private.s17_source_events(text,text,uuid,text[],timestamptz,timestamptz),
 app_private.s17_source_coverage(text,text,uuid,text[],timestamptz,timestamptz) from public,anon,authenticated,service_role;
-- Composite keys support agency/date windows and the exact historic assignment proof without a per-agency refresh.
create index s17_routing_agency_time on lead_routing.audit(agency,created_at,id);
create index s17_routing_time on lead_routing.audit(created_at,id);
create index s17_routing_version on lead_routing.audit(conversation,version,agency);
create index s17_marketing_agency_time on app_private.s16_marketing_events(agency,occurred_at,id) where section='leads';
create index s17_receipt_agency_time on app_private.s15_posted_requests(agency,occurred_at);
do $indexes$
begin
 if app_private.s17_protected_source('app_private.operations_work_audit',array['company','created_at','id']) then
   create index s17_operations_agency_time on app_private.operations_work_audit(company,created_at,id);
   create index s17_operations_time on app_private.operations_work_audit(created_at,id);
 end if;
 if app_private.s17_protected_source('lead_routing.official_meta_reply',array['created_at','accepted_at','thread','provider_id']) then
   create index s17_meta_request_time on lead_routing.official_meta_reply(created_at,thread);
   create index s17_meta_accepted_time on lead_routing.official_meta_reply(accepted_at,thread) where accepted_at is not null;
   create index s17_meta_provider_message on lead_routing.official_meta_reply(provider_id,thread) where provider_id is not null;
 end if;
 if app_private.s17_protected_source('lead_routing.official_meta_event',array['received_at','kind','account','peer']) then
   create index s17_meta_receipt_time on lead_routing.official_meta_event(received_at,account,peer) where kind='receipt';
 end if;
 if app_private.s17_protected_source('lead_routing.marketplace_sla_notice',array['agency','opened_at','id']) then
   create index s17_notice_agency_time on lead_routing.marketplace_sla_notice(agency,opened_at,id);
 end if;
end $indexes$;
commit;
