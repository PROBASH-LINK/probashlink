-- A verified opt-in authorizes the selected inquiry only. Normal website and Messenger replies keep their original channel.
begin;
create table lead_routing.marketplace_contact_staff_reply (
 request_id uuid primary key, conversation bigint not null references lead_routing.conversation, agency text not null, staff text not null,
 subject uuid not null, version bigint not null, body text not null check(length(btrim(body)) between 1 and 1900),
 state text not null default 'draft' check(state in('draft','sending','accepted','review')), provider_id text,
 created_at timestamptz not null default clock_timestamp(),foreign key(agency,staff) references lead_routing.staff(agency,id)
);
create index marketplace_contact_reply_thread on lead_routing.marketplace_contact_staff_reply(conversation,created_at);
alter table lead_routing.marketplace_contact_staff_reply enable row level security;
revoke all on lead_routing.marketplace_contact_staff_reply from public,anon,authenticated,service_role;
create function public.app_marketplace_contact_available(p_agency text,p_id bigint) returns boolean language sql stable security definer set search_path=pg_catalog,lead_routing as $$
 select exists(select from public.app_marketplace_staff_scope(p_agency,p_id,null) scope join marketplace_inquiry i on i.conversation=scope.id::bigint
 where i.channel in('website','messenger') and marketplace_verified_contact(i.conversation) is not null)
$$;
create function public.app_marketplace_contact_reply(p_agency text,p_id bigint,p_key uuid,p_body text) returns text language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare owner record; prior marketplace_contact_staff_reply%rowtype;
begin
 perform require_marketplace_writes();
 if p_key is null or coalesce(length(btrim(p_body)),0) not between 1 and 1900 then raise exception 'Invalid reply' using errcode='22023'; end if;
 select * into owner from public.app_marketplace_staff_scope(p_agency,p_id,null) where id=p_id::text;
 if not found or not public.app_marketplace_contact_available(p_agency,p_id) then raise exception 'Confirmed contact and assigned staff required' using errcode='42501'; end if;
 insert into marketplace_contact_staff_reply(request_id,conversation,agency,staff,subject,version,body) values(p_key,p_id,p_agency,owner.staff,auth.uid(),owner.version::bigint,p_body) on conflict do nothing;
 if not found then
  select * into strict prior from marketplace_contact_staff_reply where request_id=p_key;
  if (prior.conversation,prior.agency,prior.staff,prior.subject,prior.version,prior.body) is distinct from (p_id,p_agency,owner.staff,auth.uid(),owner.version::bigint,p_body)
   then raise exception 'Request conflict' using errcode='23505'; end if;
 end if;
 return 'linked_whatsapp';
end $$;
create function public.app_marketplace_contact_reply_begin(p_key uuid,p_id bigint,p_subject uuid,p_version bigint,p_agency text) returns jsonb language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
declare recipient text; draft marketplace_contact_staff_reply%rowtype;
begin
 perform require_marketplace_writes();
 select r.* into draft from marketplace_contact_staff_reply r join conversation c on c.id=r.conversation where r.request_id=p_key
 and (r.conversation,r.agency,r.subject,r.version)=(p_id,p_agency,p_subject,p_version) and (c.agency,c.staff,c.version)=(r.agency,r.staff,r.version)
 and exists(select from owner_scope(p_id,p_subject) s where (s.agency_id,s.owner_version)=(p_agency,p_version)) for update of r;
 if not found then return null; end if;
 select marketplace_verified_contact(p_id) into recipient;
 if recipient is null or (public.app_marketplace_channel_settings()->>'send_enabled')::boolean is not true then return null; end if;
 if draft.state<>'draft' then return jsonb_build_object('state',case when draft.state='accepted' then 'accepted' else 'review' end); end if;
 update marketplace_contact_staff_reply set state='sending' where request_id=p_key;
 perform marketplace_transport_reserve(p_key,'whatsapp',recipient);
 return jsonb_build_object('state','ready','recipient',recipient,'text',draft.body);
end $$;
create function public.app_marketplace_contact_reply_finish(p_key uuid,p_provider text) returns boolean language plpgsql security definer set search_path=pg_catalog,lead_routing as $$
begin
 if not exists(select from marketplace_contact_staff_reply where request_id=p_key and state='sending' for update) then return false;end if;
 p_provider:=marketplace_transport_finish(p_key,p_provider);
 update marketplace_contact_staff_reply set state=case when length(p_provider) between 1 and 500 then 'accepted' else 'review' end,
 provider_id=case when length(p_provider) between 1 and 500 then p_provider end where request_id=p_key and state='sending';return found;
end $$;
-- Keep the original history cursor shape; the customer website reads a separate, session-bound feed.
create or replace function public.app_marketplace_staff_messages(p_agency text,p_id bigint,p_before_time timestamptz default null,p_before_event text default null)
returns table(provider_event text,occurred_at timestamptz,body text,kind text)
language sql stable security definer set search_path=pg_catalog,lead_routing as $$
 with owned as (select id::bigint from public.app_marketplace_staff_scope(p_agency,p_id,null) where id::bigint=p_id), history as (
 select m.provider_event,m.occurred_at,m.content->>'text' body,m.content->>'type' kind from owned o join event e on e.conversation=o.id join message m using(account,provider_event)
 union all select 'reply:'||r.request_id::text,r.created_at,r.body,'staff_reply' from owned o join marketplace_staff_reply r on r.conversation=o.id
 union all select 'wa-reply:'||r.request_id::text,r.created_at,r.body,'linked_whatsapp_'||r.state from owned o join marketplace_contact_staff_reply r on r.conversation=o.id
 union all select 'agent:'||t.id::text,t.created_at,t.reply,'assistant_'||t.state from owned o join marketplace_triage t on t.conversation=o.id where t.state in('published','accepted'))
 select h.* from history h where p_before_time is null or (h.occurred_at,h.provider_event)<(p_before_time,p_before_event) order by h.occurred_at desc,h.provider_event desc limit 50
$$;
revoke all on function public.app_marketplace_contact_available(text,bigint),public.app_marketplace_contact_reply(text,bigint,uuid,text),public.app_marketplace_contact_reply_begin(uuid,bigint,uuid,bigint,text),public.app_marketplace_contact_reply_finish(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_marketplace_contact_available(text,bigint),public.app_marketplace_contact_reply(text,bigint,uuid,text) to authenticated;
grant execute on function public.app_marketplace_contact_reply_begin(uuid,bigint,uuid,bigint,text),public.app_marketplace_contact_reply_finish(uuid,text) to service_role;
commit;
