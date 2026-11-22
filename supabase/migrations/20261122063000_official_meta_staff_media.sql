-- Central qxuxaymcsrjpzjserwzd only. Staff-originated media (image/PDF/voice) and location replies for the
-- official Meta inbox. Same Staff scope and 24-hour customer window as official_meta_queue_reply; files live in a
-- private bucket readable only through service_role. No tenant chats, leads or provider receipts are touched.
begin;

do $guard$
begin
 if to_regprocedure('public.official_meta_queue_reply(text,uuid,uuid,text)') is null
    or to_regprocedure('public.official_meta_claim_reply()') is null
    or to_regprocedure('public.official_meta_staff_messages(text)') is null
    or to_regprocedure('lead_routing.official_meta_reply_window(uuid)') is null
    or to_regclass('lead_routing.official_meta_reply') is null then
  raise exception 'OFFICIAL_META_INBOX_DEPENDENCY_MISSING';
 end if;
end;
$guard$;

-- 1. Reply row: text stays the default; media rows carry a private object, location rows a point.
alter table lead_routing.official_meta_reply
  add column kind text not null default 'text',
  add column media_path text,
  add column media_mime text,
  add column media_size integer,
  add column media_name text,
  add column media_duration integer,
  add column location jsonb;
alter table lead_routing.official_meta_reply alter column body drop not null;
do $drop$
declare c record;
begin
 for c in select conname from pg_constraint where conrelid='lead_routing.official_meta_reply'::regclass and contype='c'
   and pg_get_constraintdef(oid) ilike '%btrim(body)%' loop
  execute format('alter table lead_routing.official_meta_reply drop constraint %I',c.conname);
 end loop;
end;
$drop$;
alter table lead_routing.official_meta_reply add constraint official_meta_reply_kind_check check (
  kind in ('text','image','document','audio','location')
  and (kind<>'text' or (body is not null and length(btrim(body)) between 1 and 1900 and media_path is null and location is null))
  and (kind not in ('image','document','audio') or (
        media_path ~ '^[a-z0-9_-]+/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf|ogg|webm|m4a)$'
    and media_mime in ('image/jpeg','image/png','image/webp','application/pdf','audio/ogg','audio/webm','audio/mp4')
    and media_size between 1 and 4000000 and (body is null or length(body)<=1024) and location is null))
  and (kind<>'location' or (
        (location->>'latitude')::numeric between -90 and 90 and (location->>'longitude')::numeric between -180 and 180
    and length(coalesce(location->>'name',''))<=120 and media_path is null))
);

-- 2. Private bucket for Staff-originated outbound files. Nothing reads it without service_role.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('official-meta-outbound','official-meta-outbound',false,4000000,
  array['image/jpeg','image/png','image/webp','application/pdf','audio/ogg','audio/webm','audio/mp4'])
on conflict (id) do nothing;

-- 3. Shared Staff authorization for a thread: scoped inquiry, open, inside the customer window.
create function lead_routing.official_meta_staff_thread_owner(p_agency text,p_thread uuid)
returns lead_routing.conversation language plpgsql volatile security definer set search_path='' as $$
declare owner_row lead_routing.conversation%rowtype;
begin
  select c.* into owner_row from lead_routing.conversation c
    join lead_routing.official_meta_thread t on t.inquiry=c.id
    where t.id=p_thread and c.agency=p_agency and c.kind='inquiry' and c.closed_at is null for share of c;
  if not found or not exists(select from public.app_marketplace_staff_scope(p_agency,owner_row.id,null) s
    where s.id=owner_row.id::text) then raise exception 'INQUIRY_ACCESS_REQUIRED' using errcode='42501'; end if;
  if not lead_routing.official_meta_reply_window(p_thread)
  then raise exception 'REPLY_WINDOW_CLOSED' using errcode='22023'; end if;
  return owner_row;
end $$;
revoke all on function lead_routing.official_meta_staff_thread_owner(text,uuid) from public, anon, authenticated, service_role;

-- 4. Reserve: authorizes the upload and returns the only object path the server may write for this request.
create function public.official_meta_reserve_media(p_agency text,p_thread uuid,p_key uuid,p_kind text,p_mime text,p_size integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare owner_row lead_routing.conversation%rowtype; ext text;
begin
  if auth.uid() is null then raise exception 'SIGN_IN_REQUIRED' using errcode='42501'; end if;
  owner_row:=lead_routing.official_meta_staff_thread_owner(p_agency,p_thread);
  ext:=case p_mime when 'image/jpeg' then 'jpg' when 'image/png' then 'png' when 'image/webp' then 'webp' when 'application/pdf' then 'pdf'
       when 'audio/ogg' then 'ogg' when 'audio/webm' then 'webm' when 'audio/mp4' then 'm4a' end;
  if ext is null or p_size is null or p_size not between 1 and 4000000
     or not ((p_kind='image' and p_mime like 'image/%') or (p_kind='document' and p_mime='application/pdf') or (p_kind='audio' and p_mime like 'audio/%'))
     or (p_kind='audio' and p_size>2000000) then
    raise exception 'INVALID_MEDIA' using errcode='22023';
  end if;
  if exists(select from lead_routing.official_meta_reply r where r.request_id=p_key) then
    raise exception 'REQUEST_CONFLICT' using errcode='22023';
  end if;
  return jsonb_build_object('bucket','official-meta-outbound','path',p_agency||'/'||p_thread::text||'/'||p_key::text||'.'||ext,
    'inquiry',owner_row.id,'version',owner_row.version);
end $$;
revoke all on function public.official_meta_reserve_media(text,uuid,uuid,text,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.official_meta_reserve_media(text,uuid,uuid,text,text,integer) to authenticated;

-- 5. Queue a media reply once the object exists in the bucket (service_role uploaded it on the caller's behalf).
create function public.official_meta_queue_media(p_agency text,p_thread uuid,p_key uuid,p_kind text,p_path text,p_mime text,p_size integer,
  p_name text default null,p_duration integer default null,p_caption text default null)
returns void language plpgsql security definer set search_path='' as $$
declare owner_row lead_routing.conversation%rowtype; stored_size bigint;
begin
  if auth.uid() is null then raise exception 'SIGN_IN_REQUIRED' using errcode='42501'; end if;
  owner_row:=lead_routing.official_meta_staff_thread_owner(p_agency,p_thread);
  if p_path<>p_agency||'/'||p_thread::text||'/'||p_key::text||'.'||split_part(p_path,'.',array_length(string_to_array(p_path,'.'),1)) then
    raise exception 'INVALID_MEDIA' using errcode='22023';
  end if;
  select nullif(o.metadata->>'size','')::bigint into stored_size from storage.objects o where o.bucket_id='official-meta-outbound' and o.name=p_path;
  if stored_size is null or stored_size<>p_size then raise exception 'MEDIA_NOT_UPLOADED' using errcode='22023'; end if;
  insert into lead_routing.official_meta_reply(request_id,thread,subject,ownership_version,kind,body,media_path,media_mime,media_size,media_name,media_duration)
    values(p_key,p_thread,auth.uid(),owner_row.version,p_kind,nullif(btrim(coalesce(p_caption,'')),''),p_path,p_mime,p_size,left(p_name,200),p_duration)
    on conflict(request_id) do nothing;
  if not exists(select from lead_routing.official_meta_reply r where r.request_id=p_key and r.thread=p_thread
    and r.subject=auth.uid() and r.media_path=p_path)
  then raise exception 'REQUEST_CONFLICT' using errcode='22023'; end if;
end $$;
revoke all on function public.official_meta_queue_media(text,uuid,uuid,text,text,text,integer,text,integer,text) from public, anon, authenticated, service_role;
grant execute on function public.official_meta_queue_media(text,uuid,uuid,text,text,text,integer,text,integer,text) to authenticated;

-- 6. Queue a location reply. The body keeps a plain text fallback (Messenger map link, list preview).
create function public.official_meta_queue_location(p_agency text,p_thread uuid,p_key uuid,p_latitude numeric,p_longitude numeric,p_name text default null)
returns void language plpgsql security definer set search_path='' as $$
declare owner_row lead_routing.conversation%rowtype; point jsonb; fallback text;
begin
  if auth.uid() is null then raise exception 'SIGN_IN_REQUIRED' using errcode='42501'; end if;
  owner_row:=lead_routing.official_meta_staff_thread_owner(p_agency,p_thread);
  if p_latitude is null or p_longitude is null or p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    raise exception 'INVALID_LOCATION' using errcode='22023';
  end if;
  point:=jsonb_build_object('latitude',round(p_latitude,6),'longitude',round(p_longitude,6))
    || case when nullif(btrim(coalesce(p_name,'')),'') is null then '{}'::jsonb else jsonb_build_object('name',left(btrim(p_name),120)) end;
  fallback:=concat_ws(E'\n',nullif(left(btrim(coalesce(p_name,'')),120),''),
    'https://www.google.com/maps/search/?api=1&query='||round(p_latitude,6)||','||round(p_longitude,6));
  insert into lead_routing.official_meta_reply(request_id,thread,subject,ownership_version,kind,body,location)
    values(p_key,p_thread,auth.uid(),owner_row.version,'location',fallback,point)
    on conflict(request_id) do nothing;
  if not exists(select from lead_routing.official_meta_reply r where r.request_id=p_key and r.thread=p_thread
    and r.subject=auth.uid() and r.kind='location')
  then raise exception 'REQUEST_CONFLICT' using errcode='22023'; end if;
end $$;
revoke all on function public.official_meta_queue_location(text,uuid,uuid,numeric,numeric,text) from public, anon, authenticated, service_role;
grant execute on function public.official_meta_queue_location(text,uuid,uuid,numeric,numeric,text) to authenticated;

-- 7. Claim: unchanged checks, extended payload so the worker knows what to send.
create or replace function public.official_meta_claim_reply() returns jsonb
language plpgsql security definer set search_path='' as $$
declare job lead_routing.official_meta_reply%rowtype; target lead_routing.official_meta_thread%rowtype;
begin
  select * into job from lead_routing.official_meta_reply
    where status='queued' and next_attempt<=clock_timestamp()
    order by next_attempt,created_at for update skip locked limit 1;
  if not found then return null; end if;
  select * into strict target from lead_routing.official_meta_thread where id=job.thread;
  if not exists(select from lead_routing.owner_scope(target.inquiry,job.subject) o
    where o.owner_version=job.ownership_version
      and lead_routing.marketplace_member_role(o.agency_id,o.staff_id,job.subject)='staff')
    or not lead_routing.official_meta_reply_window(job.thread) then
    update lead_routing.official_meta_reply set status='failed' where request_id=job.request_id;
    return null;
  end if;
  update lead_routing.official_meta_reply set status='sending',attempts=attempts+1,next_attempt=clock_timestamp()
    where request_id=job.request_id;
  return jsonb_build_object('key',job.request_id,'channel',target.channel,'account',target.account,
    'peer',target.peer,'body',job.body,'attempt',job.attempts+1,
    'kind',job.kind,'media',case when job.media_path is null then null else jsonb_build_object('bucket','official-meta-outbound',
      'path',job.media_path,'mime',job.media_mime,'size',job.media_size,'name',job.media_name,'duration',job.media_duration) end,
    'location',job.location);
end $$;

-- 8. Staff history: outbound rows now report their kind and media/location details for the thread view.
drop function public.official_meta_staff_messages(text);
create function public.official_meta_staff_messages(p_agency text)
returns table (thread text, inquiry text, channel text, topic text, body text, attachment_type text, received_at timestamptz, id text, direction text, delivery_status text, meta jsonb)
language sql stable security definer set search_path='' as $$
  select t.id::text,t.inquiry::text,t.channel,c.topic,
    case when t.channel='whatsapp' then e.payload#>>'{text,body}' else e.payload#>>'{message,text}' end,
    case when t.channel='whatsapp' and e.payload->>'type' in ('image','video','audio','document','sticker')
      then e.payload->>'type'
      when t.channel='messenger' and e.payload#>>'{message,attachments,0,type}' in ('image','video','audio','file')
      then e.payload#>>'{message,attachments,0,type}' end,
    e.received_at,e.id::text,'inbound'::text,null::text,
    case when t.channel='whatsapp' and e.payload->>'type'='location' then jsonb_build_object('location',e.payload->'location')
         when t.channel='whatsapp' and e.payload->>'type' in ('image','video','audio','document') then jsonb_build_object('caption',e.payload#>>array[e.payload->>'type','caption'],'mime',e.payload#>>array[e.payload->>'type','mime_type'],'name',e.payload#>>array[e.payload->>'type','filename'])
         when t.channel='messenger' and e.payload#>>'{message,attachments,0,type}'='location' then jsonb_build_object('location',jsonb_build_object('latitude',e.payload#>'{message,attachments,0,payload,coordinates,lat}','longitude',e.payload#>'{message,attachments,0,payload,coordinates,long}'))
         else null end
  from lead_routing.official_meta_thread t
  join lead_routing.conversation c on c.id=t.inquiry and c.agency=p_agency
  join lead_routing.official_meta_event e on e.thread=t.id and e.kind='message'
  where exists(select from public.app_marketplace_staff_scope(p_agency,t.inquiry,null) s where s.id=t.inquiry::text)
  union all
  select t.id::text,t.inquiry::text,t.channel,c.topic,r.body,case when r.kind='text' then null else r.kind end,r.created_at,r.request_id::text,'outbound',coalesce(receipt.status,
    case when r.status='sending' and r.next_attempt<clock_timestamp()-interval '5 minutes' then 'uncertain' else r.status end),
    case when r.kind='location' then jsonb_build_object('location',r.location)
         when r.kind in ('image','document','audio') then jsonb_build_object('mime',r.media_mime,'size',r.media_size,'name',r.media_name,'duration',r.media_duration)
         else null end
  from lead_routing.official_meta_reply r
  join lead_routing.official_meta_thread t on t.id=r.thread
  join lead_routing.conversation c on c.id=t.inquiry and c.agency=p_agency
  left join lateral (
    select case when t.channel='whatsapp' then e.payload->>'status'
      when e.payload ? 'read' then 'read' else 'delivered' end as status
    from lead_routing.official_meta_event e
    where r.provider_id is not null and e.kind='receipt' and (e.channel,e.account,e.peer)=(t.channel,t.account,t.peer)
      and (case when t.channel='whatsapp' then e.payload->>'id'=r.provider_id
        else (e.payload#>'{delivery,mids}') ? r.provider_id
          or case when e.payload#>>'{read,watermark}' ~ '^[0-9]{1,15}$'
            then (e.payload#>>'{read,watermark}')::numeric>=extract(epoch from r.accepted_at)*1000
            else false end end)
    order by case coalesce(e.payload->>'status',case when e.payload ? 'read' then 'read' else 'delivered' end)
      when 'read' then 4 when 'delivered' then 3 when 'failed' then 2 else 1 end desc,e.id desc limit 1
  ) receipt on true
  where exists(select from public.app_marketplace_staff_scope(p_agency,t.inquiry,null) s where s.id=t.inquiry::text)
  order by 7 desc,8 desc limit 200
$$;
revoke all on function public.official_meta_staff_messages(text) from public, anon, authenticated, service_role;
grant execute on function public.official_meta_staff_messages(text) to authenticated;

-- 9. Scoped lookup so the web server can stream a Staff-sent file back to an authorized Staff viewer.
create function public.official_meta_staff_outbound_media(p_agency text,p_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('bucket','official-meta-outbound','path',r.media_path,'mime',r.media_mime,'size',r.media_size,'name',r.media_name)
  from lead_routing.official_meta_reply r
  join lead_routing.official_meta_thread t on t.id=r.thread
  join lead_routing.conversation c on c.id=t.inquiry and c.agency=p_agency
  where r.request_id=p_id and r.media_path is not null
    and exists(select from public.app_marketplace_staff_scope(p_agency,t.inquiry,null) s where s.id=t.inquiry::text)
$$;
revoke all on function public.official_meta_staff_outbound_media(text,uuid) from public, anon, authenticated, service_role;
grant execute on function public.official_meta_staff_outbound_media(text,uuid) to authenticated;

commit;
