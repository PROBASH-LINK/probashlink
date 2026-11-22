-- Central qxuxaymcsrjpzjserwzd only. Attachments (image/PDF/voice) and locations for MAHMUDA private 1:1 staff
-- messages. Files live in a private bucket read only through service_role; the same membership checks apply.
begin;

do $guard$
begin
 if to_regclass('mahmuda_private.staff_direct_messages') is null
    or to_regprocedure('public.mahmuda_company_staff_direct_write(uuid,text,uuid,uuid,text,uuid)') is null
    or to_regprocedure('mahmuda_private.staff_display_name(uuid)') is null then
  raise exception 'MAHMUDA_STAFF_DIRECT_DEPENDENCY_MISSING';
 end if;
end;
$guard$;

alter table mahmuda_private.staff_direct_messages
  add column kind text not null default 'text',
  add column media_path text,
  add column media_mime text,
  add column media_size integer,
  add column media_name text,
  add column media_duration integer,
  add column location jsonb;
alter table mahmuda_private.staff_direct_messages drop constraint staff_direct_messages_body_check;
alter table mahmuda_private.staff_direct_messages alter column body drop not null;
alter table mahmuda_private.staff_direct_messages add constraint staff_direct_messages_kind_check check (
  kind in ('text','image','document','audio','location')
  and (kind<>'text' or (body is not null and length(body) between 1 and 8000 and media_path is null and location is null))
  and (kind not in ('image','document','audio') or (
        media_path ~ '^mahmuda/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf|ogg|webm|m4a)$'
    and media_mime in ('image/jpeg','image/png','image/webp','application/pdf','audio/ogg','audio/webm','audio/mp4')
    and media_size between 1 and 4000000 and (body is null or length(body)<=1024) and location is null))
  and (kind<>'location' or ((location->>'latitude')::numeric between -90 and 90 and (location->>'longitude')::numeric between -180 and 180
    and length(coalesce(location->>'name',''))<=120 and media_path is null))
);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('staff-direct-files','staff-direct-files',false,4000000,
  array['image/jpeg','image/png','image/webp','application/pdf','audio/ogg','audio/webm','audio/mp4'])
on conflict (id) do nothing;

-- Read: rows now carry kind + media/location details.
create or replace function public.mahmuda_company_staff_direct_read(p_auth_user_id uuid, p_peer_user_id uuid, p_before bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare peer_name text;
begin
 perform mahmuda_private.require_staff(p_auth_user_id);
 if p_peer_user_id is null or p_peer_user_id=p_auth_user_id then raise exception 'INVALID_PEER' using errcode='22023'; end if;
 peer_name:=mahmuda_private.staff_display_name(p_peer_user_id);
 if peer_name is null then raise exception 'PEER_NOT_MEMBER' using errcode='42501'; end if;
 return jsonb_build_object('company','mahmuda','user_id',p_auth_user_id,
  'peer',jsonb_build_object('user_id',p_peer_user_id,'name',peer_name,'role',mahmuda_private.staff_role(p_peer_user_id)),
  'rows',coalesce((select jsonb_agg(row_to_json(page) order by page.sequence_id) from (
     select d.sequence_id,d.id,d.sender_user_id,d.sender_name,d.body,d.created_at,d.kind,
       case when d.media_path is null then null else jsonb_build_object('mime',d.media_mime,'size',d.media_size,'name',d.media_name,'duration',d.media_duration) end as media,
       d.location
     from mahmuda_private.staff_direct_messages d
     where (d.sender_user_id,d.recipient_user_id) in ((p_auth_user_id,p_peer_user_id),(p_peer_user_id,p_auth_user_id))
       and (p_before is null or d.sequence_id<p_before)
     order by d.sequence_id desc limit 50) page),'[]'::jsonb),
  'unread',(select count(*) from mahmuda_private.staff_direct_messages d
            where d.sender_user_id=p_peer_user_id and d.recipient_user_id=p_auth_user_id
              and d.sequence_id>coalesce((select r.last_sequence_id from mahmuda_private.staff_direct_reads r
                                          where r.user_id=p_auth_user_id and r.peer_user_id=p_peer_user_id),0)));
end $$;

-- Write: text (unchanged), location, and media after the gateway stored the object.
create or replace function public.mahmuda_company_staff_direct_write(p_auth_user_id uuid, p_action text, p_peer_user_id uuid,
  p_request_id uuid default null, p_body text default null, p_message_id uuid default null, p_payload jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sender text; saved mahmuda_private.staff_direct_messages; cursor_seq bigint; stored_size bigint; kind text; path text; point jsonb;
begin
 perform mahmuda_private.require_staff(p_auth_user_id);
 if p_peer_user_id is null or p_peer_user_id=p_auth_user_id then raise exception 'INVALID_PEER' using errcode='22023'; end if;
 if mahmuda_private.staff_display_name(p_peer_user_id) is null then raise exception 'PEER_NOT_MEMBER' using errcode='42501'; end if;
 sender:=coalesce(mahmuda_private.staff_display_name(p_auth_user_id),'Staff');
 if p_action in ('send','send_media','send_location') then
  if p_request_id is null then raise exception 'INVALID_INPUT' using errcode='22023'; end if;
  if p_action='send' then
   if p_body is null or length(btrim(p_body)) not between 1 and 4000 then raise exception 'INVALID_INPUT' using errcode='22023'; end if;
   insert into mahmuda_private.staff_direct_messages (sender_user_id,recipient_user_id,sender_name,body,request_id)
    values (p_auth_user_id,p_peer_user_id,sender,btrim(p_body),p_request_id) on conflict (sender_user_id,request_id) do nothing;
  elsif p_action='send_location' then
   if p_payload is null or (p_payload->>'latitude')::numeric not between -90 and 90 or (p_payload->>'longitude')::numeric not between -180 and 180 then
    raise exception 'INVALID_LOCATION' using errcode='22023'; end if;
   point:=jsonb_build_object('latitude',round((p_payload->>'latitude')::numeric,6),'longitude',round((p_payload->>'longitude')::numeric,6))
     || case when nullif(btrim(coalesce(p_payload->>'name','')),'') is null then '{}'::jsonb else jsonb_build_object('name',left(btrim(p_payload->>'name'),120)) end;
   insert into mahmuda_private.staff_direct_messages (sender_user_id,recipient_user_id,sender_name,body,request_id,kind,location)
    values (p_auth_user_id,p_peer_user_id,sender,null,p_request_id,'location',point) on conflict (sender_user_id,request_id) do nothing;
  else
   kind:=p_payload->>'kind'; path:=p_payload->>'path';
   if kind not in ('image','document','audio') or path<>'mahmuda/'||p_auth_user_id::text||'/'||p_request_id::text||'.'||split_part(path,'.',array_length(string_to_array(path,'.'),1)) then
    raise exception 'INVALID_MEDIA' using errcode='22023'; end if;
   select nullif(o.metadata->>'size','')::bigint into stored_size from storage.objects o where o.bucket_id='staff-direct-files' and o.name=path;
   if stored_size is null or stored_size<>(p_payload->>'size')::bigint then raise exception 'MEDIA_NOT_UPLOADED' using errcode='22023'; end if;
   insert into mahmuda_private.staff_direct_messages (sender_user_id,recipient_user_id,sender_name,body,request_id,kind,media_path,media_mime,media_size,media_name,media_duration)
    values (p_auth_user_id,p_peer_user_id,sender,nullif(btrim(coalesce(p_body,'')),''),p_request_id,kind,path,p_payload->>'mime',(p_payload->>'size')::integer,
      left(p_payload->>'name',200),nullif(p_payload->>'duration','')::integer)
    on conflict (sender_user_id,request_id) do nothing;
  end if;
  select * into saved from mahmuda_private.staff_direct_messages where sender_user_id=p_auth_user_id and request_id=p_request_id;
  if saved.recipient_user_id<>p_peer_user_id then raise exception 'REQUEST_REUSED' using errcode='22023'; end if;
  return jsonb_build_object('company','mahmuda','message',jsonb_build_object('sequence_id',saved.sequence_id,'id',saved.id,
    'sender_user_id',saved.sender_user_id,'sender_name',saved.sender_name,'body',saved.body,'created_at',saved.created_at,'kind',saved.kind,
    'media',case when saved.media_path is null then null else jsonb_build_object('mime',saved.media_mime,'size',saved.media_size,'name',saved.media_name,'duration',saved.media_duration) end,
    'location',saved.location));
 elsif p_action='read' then
  if p_message_id is null then raise exception 'INVALID_INPUT' using errcode='22023'; end if;
  select d.sequence_id into cursor_seq from mahmuda_private.staff_direct_messages d
   where d.id=p_message_id and d.sender_user_id=p_peer_user_id and d.recipient_user_id=p_auth_user_id;
  if cursor_seq is null then raise exception 'MESSAGE_NOT_FOUND' using errcode='22023'; end if;
  insert into mahmuda_private.staff_direct_reads (user_id,peer_user_id,last_sequence_id)
   values (p_auth_user_id,p_peer_user_id,cursor_seq)
   on conflict (user_id,peer_user_id) do update set last_sequence_id=greatest(mahmuda_private.staff_direct_reads.last_sequence_id,excluded.last_sequence_id),updated_at=now();
  return jsonb_build_object('company','mahmuda','read',true,'last_sequence_id',cursor_seq);
 end if;
 raise exception 'INVALID_ACTION' using errcode='22023';
end $$;
-- The old 6-argument signature is replaced by the 7-argument one; drop it so callers cannot bypass the new checks.
drop function if exists public.mahmuda_company_staff_direct_write(uuid,text,uuid,uuid,text,uuid);
revoke all on function public.mahmuda_company_staff_direct_write(uuid,text,uuid,uuid,text,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.mahmuda_company_staff_direct_write(uuid,text,uuid,uuid,text,uuid,jsonb) to service_role;

-- File lookup for the gateway: either party of the message may fetch it.
create function public.mahmuda_company_staff_direct_file(p_auth_user_id uuid, p_message_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare row_ mahmuda_private.staff_direct_messages;
begin
 perform mahmuda_private.require_staff(p_auth_user_id);
 select * into row_ from mahmuda_private.staff_direct_messages d where d.id=p_message_id and d.media_path is not null
   and p_auth_user_id in (d.sender_user_id,d.recipient_user_id);
 if not found then raise exception 'MESSAGE_NOT_FOUND' using errcode='42501'; end if;
 return jsonb_build_object('company','mahmuda','bucket','staff-direct-files','path',row_.media_path,'mime',row_.media_mime,'size',row_.media_size,'name',row_.media_name);
end $$;
revoke all on function public.mahmuda_company_staff_direct_file(uuid,uuid) from public, anon, authenticated;
grant execute on function public.mahmuda_company_staff_direct_file(uuid,uuid) to service_role;

commit;
