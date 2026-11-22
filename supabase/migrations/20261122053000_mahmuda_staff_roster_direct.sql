-- Central qxuxaymcsrjpzjserwzd only. MAHMUDA Staff roster and private 1:1 staff messages for the
-- Staff Customer Chat "স্টাফ গ্রুপ" channel. Same authorization path as the staff group chat:
-- SECURITY DEFINER RPCs callable by service_role only, caller bound by mahmuda_private.require_staff.
-- No tenant chats, leads, provider receipts or send jobs are touched.
begin;

do $guard$
begin
 if md5(pg_get_functiondef(to_regprocedure('mahmuda_private.require_staff(uuid,boolean)'))) is distinct from '069f90c731d8f7510b1e45d8b31611e0'
    or md5(pg_get_functiondef(to_regprocedure('mahmuda_private.staff_role(uuid)'))) is distinct from '5cb9e633b444106e454121efa2388ada'
    or to_regclass('mahmuda_private.memberships') is null
    or to_regclass('mahmuda.staff_list') is null
 then raise exception 'MAHMUDA_STAFF_DIRECT_DEPENDENCY_CHANGED';
 end if;
end;
$guard$;

-- 1:1 messages between two verified members of the same company. Idempotent per sender request.
create table mahmuda_private.staff_direct_messages (
  id uuid default extensions.gen_random_uuid() not null primary key,
  sequence_id bigint generated always as identity unique,
  sender_user_id uuid not null references mahmuda_private.memberships(auth_user_id),
  recipient_user_id uuid not null references mahmuda_private.memberships(auth_user_id),
  sender_name text not null,
  body text not null check (length(body) between 1 and 8000),
  request_id uuid not null,
  created_at timestamptz default now() not null,
  constraint staff_direct_messages_distinct_peers check (sender_user_id <> recipient_user_id),
  constraint staff_direct_messages_sender_request unique (sender_user_id, request_id)
);
create index staff_direct_messages_pair_idx
  on mahmuda_private.staff_direct_messages (least(sender_user_id,recipient_user_id), greatest(sender_user_id,recipient_user_id), sequence_id);
create index staff_direct_messages_recipient_idx
  on mahmuda_private.staff_direct_messages (recipient_user_id, sequence_id);
alter table mahmuda_private.staff_direct_messages enable row level security;
revoke all on mahmuda_private.staff_direct_messages from public, anon, authenticated, service_role;

-- Per-reader read cursor per peer, mirrors mahmuda_private.staff_group_reads.
create table mahmuda_private.staff_direct_reads (
  user_id uuid not null references mahmuda_private.memberships(auth_user_id),
  peer_user_id uuid not null references mahmuda_private.memberships(auth_user_id),
  last_sequence_id bigint default 0 not null,
  updated_at timestamptz default now() not null,
  primary key (user_id, peer_user_id)
);
alter table mahmuda_private.staff_direct_reads enable row level security;
revoke all on mahmuda_private.staff_direct_reads from public, anon, authenticated, service_role;

-- Display name of a verified member. Owner rows may have no staff_list entry.
create function mahmuda_private.staff_display_name(p_actor uuid)
returns text language sql stable security definer set search_path='' as $$
  select coalesce(nullif(s.name,''), nullif(s.username,''), initcap(m.access_role))
  from mahmuda_private.memberships m
  left join mahmuda.staff_list s on s.id=m.staff_id
  where m.auth_user_id=p_actor and m.active and m.verified_at is not null
$$;
revoke all on function mahmuda_private.staff_display_name(uuid) from public, anon, authenticated, service_role;

-- Roster: every other active, verified member of MAHMUDA with the last private message and unread count.
create function public.mahmuda_company_staff_roster(p_auth_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform mahmuda_private.require_staff(p_auth_user_id);
 return jsonb_build_object('company','mahmuda','user_id',p_auth_user_id,'rows',coalesce((
  select jsonb_agg(jsonb_build_object(
    'user_id',m.auth_user_id,
    'name',coalesce(nullif(s.name,''),nullif(s.username,''),initcap(m.access_role)),
    'username',s.username,
    'role',m.access_role,
    'last_message',(select jsonb_build_object('sequence_id',d.sequence_id,'body',d.body,'created_at',d.created_at,'mine',d.sender_user_id=p_auth_user_id)
                    from mahmuda_private.staff_direct_messages d
                    where (d.sender_user_id,d.recipient_user_id) in ((p_auth_user_id,m.auth_user_id),(m.auth_user_id,p_auth_user_id))
                    order by d.sequence_id desc limit 1),
    'unread',(select count(*) from mahmuda_private.staff_direct_messages d
              where d.sender_user_id=m.auth_user_id and d.recipient_user_id=p_auth_user_id
                and d.sequence_id>coalesce((select r.last_sequence_id from mahmuda_private.staff_direct_reads r
                                            where r.user_id=p_auth_user_id and r.peer_user_id=m.auth_user_id),0))
  ) order by coalesce((select max(d.sequence_id) from mahmuda_private.staff_direct_messages d
                       where (d.sender_user_id,d.recipient_user_id) in ((p_auth_user_id,m.auth_user_id),(m.auth_user_id,p_auth_user_id))),0) desc,
             coalesce(nullif(s.name,''),s.username) asc)
  from mahmuda_private.memberships m
  left join mahmuda.staff_list s on s.id=m.staff_id
  where m.active and m.verified_at is not null and m.auth_user_id<>p_auth_user_id
 ),'[]'::jsonb));
end $$;
revoke all on function public.mahmuda_company_staff_roster(uuid) from public, anon, authenticated;
grant execute on function public.mahmuda_company_staff_roster(uuid) to service_role;

-- One private thread, newest 50 before an optional sequence cursor, returned oldest-first like the group read.
create function public.mahmuda_company_staff_direct_read(p_auth_user_id uuid, p_peer_user_id uuid, p_before bigint default null)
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
     select d.sequence_id,d.id,d.sender_user_id,d.sender_name,d.body,d.created_at
     from mahmuda_private.staff_direct_messages d
     where (d.sender_user_id,d.recipient_user_id) in ((p_auth_user_id,p_peer_user_id),(p_peer_user_id,p_auth_user_id))
       and (p_before is null or d.sequence_id<p_before)
     order by d.sequence_id desc limit 50) page),'[]'::jsonb),
  'unread',(select count(*) from mahmuda_private.staff_direct_messages d
            where d.sender_user_id=p_peer_user_id and d.recipient_user_id=p_auth_user_id
              and d.sequence_id>coalesce((select r.last_sequence_id from mahmuda_private.staff_direct_reads r
                                          where r.user_id=p_auth_user_id and r.peer_user_id=p_peer_user_id),0)));
end $$;
revoke all on function public.mahmuda_company_staff_direct_read(uuid,uuid,bigint) from public, anon, authenticated;
grant execute on function public.mahmuda_company_staff_direct_read(uuid,uuid,bigint) to service_role;

-- send: idempotent by (sender, request_id). read: advance the reader's cursor up to a message in this thread.
create function public.mahmuda_company_staff_direct_write(p_auth_user_id uuid, p_action text, p_peer_user_id uuid,
  p_request_id uuid default null, p_body text default null, p_message_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare sender text; saved mahmuda_private.staff_direct_messages; cursor_seq bigint;
begin
 perform mahmuda_private.require_staff(p_auth_user_id);
 if p_peer_user_id is null or p_peer_user_id=p_auth_user_id then raise exception 'INVALID_PEER' using errcode='22023'; end if;
 if mahmuda_private.staff_display_name(p_peer_user_id) is null then raise exception 'PEER_NOT_MEMBER' using errcode='42501'; end if;
 if p_action='send' then
  if p_request_id is null or p_body is null or length(btrim(p_body)) not between 1 and 4000 then raise exception 'INVALID_INPUT' using errcode='22023'; end if;
  sender:=mahmuda_private.staff_display_name(p_auth_user_id);
  insert into mahmuda_private.staff_direct_messages (sender_user_id,recipient_user_id,sender_name,body,request_id)
   values (p_auth_user_id,p_peer_user_id,coalesce(sender,'Staff'),btrim(p_body),p_request_id)
   on conflict (sender_user_id,request_id) do nothing;
  select * into saved from mahmuda_private.staff_direct_messages where sender_user_id=p_auth_user_id and request_id=p_request_id;
  if saved.recipient_user_id<>p_peer_user_id then raise exception 'REQUEST_REUSED' using errcode='22023'; end if;
  return jsonb_build_object('company','mahmuda','message',jsonb_build_object('sequence_id',saved.sequence_id,'id',saved.id,
    'sender_user_id',saved.sender_user_id,'sender_name',saved.sender_name,'body',saved.body,'created_at',saved.created_at));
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
revoke all on function public.mahmuda_company_staff_direct_write(uuid,text,uuid,uuid,text,uuid) from public, anon, authenticated;
grant execute on function public.mahmuda_company_staff_direct_write(uuid,text,uuid,uuid,text,uuid) to service_role;

commit;
