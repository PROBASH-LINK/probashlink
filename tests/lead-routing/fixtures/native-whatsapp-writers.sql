-- Structure-only native writer fixtures. The install pins each instantiated definition against the Central catalog.
CREATE OR REPLACE FUNCTION public.@rpc@claim(p_auth_user_id uuid, p_request_id uuid, p_conversation_id uuid, p_body text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c @tenant@.conversations%rowtype; d @tenant@.delivery_ledger%rowtype; mid uuid; hash text;
begin
 perform @tenant@.require_staff_record(p_auth_user_id,'conversation',p_conversation_id::text);
 if p_request_id is null or p_body is null or char_length(btrim(p_body)) not between 1 and 4096 then raise exception 'INVALID_INPUT' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 hash=md5(btrim(p_body));
 select * into d from @tenant@.delivery_ledger where request_id=p_request_id;
 if found then
  if d.actor_id<>p_auth_user_id or d.conversation_id<>p_conversation_id or d.payload_hash<>hash then raise exception 'REQUEST_CONFLICT' using errcode='22023'; end if;
  return jsonb_build_object('send',false,'state',d.state,'messageId',d.message_id);
 end if;
 select * into c from @tenant@.conversations where id=p_conversation_id for update;
 if not found or c.channel<>'whatsapp' or not exists(select 1 from @tenant@.channel_accounts where channel='whatsapp' and account_id=c.account_id and enabled) then raise exception 'CHANNEL_NOT_ENABLED' using errcode='42501'; end if;
 if c.last_customer_message_at is null or c.last_customer_message_at<now()-interval '24 hours' or c.last_customer_account_id<>c.account_id then raise exception 'RESPONSE_WINDOW_CLOSED' using errcode='22023'; end if;
 insert into @tenant@.messages(conversation_id,sender_type,sender_name,message_type,content,status) values(c.id,'staff',@tenant@.staff_name(p_auth_user_id),'text',btrim(p_body),'sending') returning id into mid;
 insert into @tenant@.delivery_ledger(request_id,actor_id,conversation_id,message_id,operation,payload_hash,state) values(p_request_id,p_auth_user_id,c.id,mid,'text',hash,'sending');
 return jsonb_build_object('send',true,'account',c.account_id,'to',c.phone_number,'messageId',mid);
end $function$;
CREATE OR REPLACE FUNCTION public.@rpc@complete(p_request_id uuid, p_state text, p_provider_id text DEFAULT NULL::text, p_error text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare d @tenant@.delivery_ledger%rowtype;
begin
 if p_state not in ('accepted','failed','uncertain') or (p_state='accepted' and nullif(p_provider_id,'') is null) then raise exception 'INVALID_INPUT' using errcode='22023'; end if;
 select * into d from @tenant@.delivery_ledger where request_id=p_request_id for update;
 if not found then raise exception 'REQUEST_NOT_FOUND'; end if;
 if d.state<>'sending' then return jsonb_build_object('state',d.state); end if;
 update @tenant@.delivery_ledger set state=p_state,provider_id=p_provider_id,updated_at=now() where request_id=p_request_id;
 update @tenant@.messages set status=p_state,meta_message_id=p_provider_id,delivery_error_code=p_error where id=d.message_id;
 if p_state='accepted' then update @tenant@.conversations set last_message=(select content from @tenant@.messages where id=d.message_id),last_message_at=now(),staff_reply_pause_until=case when exists(select 1 from @tenant@.messages where id=d.message_id and sender_type='staff') then greatest(coalesce(staff_reply_pause_until,now()),now()+interval '1 hour') else staff_reply_pause_until end,updated_at=now() where id=d.conversation_id; end if;
 return jsonb_build_object('state',p_state,'messageId',d.message_id);
end $function$;
CREATE OR REPLACE FUNCTION public.@rpc@inbound(p_account text, p_event jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cid uuid; mid uuid; inserted integer; v_event_key text; event_time timestamptz; current_status text;
begin
 if not exists(select 1 from @tenant@.channel_accounts where channel='whatsapp' and account_id=p_account and enabled) then raise exception 'CHANNEL_NOT_ENABLED' using errcode='42501'; end if;
@handoff@ if p_event->>'kind' not in ('message','status') or nullif(p_event->>'id','') is null then raise exception 'INVALID_EVENT' using errcode='22023'; end if;
 v_event_key=(p_event->>'kind')||':'||(p_event->>'id')||case when p_event->>'kind'='status' then ':'||(p_event->>'status') else '' end;
 event_time=(p_event->>'at')::timestamptz;
 insert into @tenant@.webhook_events(channel,account_id,event_key) values('whatsapp',p_account,v_event_key) on conflict do nothing;
 get diagnostics inserted=row_count;
 if inserted=0 then return jsonb_build_object('duplicate',true); end if;
 if p_event->>'kind'='message' then
  if (p_event->>'from')!~'^[0-9]{7,15}$' then raise exception 'INVALID_SENDER' using errcode='22023'; end if;
  insert into @tenant@.conversations(channel,account_id,phone_number,contact_name,last_message,last_message_at,last_customer_message_at,last_customer_account_id,unread_count)
   values('whatsapp',p_account,p_event->>'from',p_event->>'name',p_event->>'content',event_time,event_time,p_account,1)
   on conflict(channel,account_id,phone_number) do update set
    contact_name=coalesce(excluded.contact_name,@tenant@.conversations.contact_name),
    last_message=case when excluded.last_message_at>=coalesce(@tenant@.conversations.last_message_at,'-infinity') then excluded.last_message else @tenant@.conversations.last_message end,
    last_message_at=greatest(@tenant@.conversations.last_message_at,excluded.last_message_at),
    last_customer_message_at=greatest(@tenant@.conversations.last_customer_message_at,excluded.last_customer_message_at),
    last_customer_account_id=p_account,unread_count=@tenant@.conversations.unread_count+1,prospect_archived_at=null,updated_at=now()
   returning id into cid;
  insert into @tenant@.messages(conversation_id,sender_type,sender_name,message_type,content,media,status,meta_message_id,created_at)
   values(cid,'customer',p_event->>'name',coalesce(p_event->>'type','text'),p_event->>'content',p_event->'media','received',p_event->>'id',event_time) returning id into mid;
 else
  if exists(select 1 from @tenant@.delivery_ledger d join @tenant@.conversations c on c.id=d.conversation_id where d.operation='reaction' and d.provider_id=p_event->>'id' and c.account_id=p_account and c.channel='whatsapp') then
   update @tenant@.delivery_ledger set state=case when p_event->>'status' in ('delivered','read') then 'delivered' when p_event->>'status'='failed' and state<>'delivered' then 'failed' else state end,updated_at=now() where operation='reaction' and provider_id=p_event->>'id';
   return '{"saved":true}'::jsonb;
  end if;
  if p_event->>'status' in ('sent','delivered','read','failed') and exists(select 1 from ai_private.customer_chat_alerts where company='@company@' and provider_id=p_event->>'id') then perform public.app_customer_chat_alert('@company@','receipt',jsonb_build_object('provider_id',p_event->>'id','state',p_event->>'status'));return '{"saved":true}'::jsonb;end if;
  select m.id,m.status into mid,current_status from @tenant@.messages m join @tenant@.conversations c on c.id=m.conversation_id where c.channel='whatsapp' and c.account_id=p_account and m.meta_message_id=p_event->>'id' for update of m;
  if mid is null then raise exception 'STATUS_NOT_MATCHED' using errcode='@unmatched@'; end if;
  if p_event->>'status' not in ('sent','delivered','read','failed') then raise exception 'INVALID_STATUS' using errcode='22023'; end if;
  if (p_event->>'status'='failed' and current_status not in ('delivered','read')) or
     (p_event->>'status'='sent' and current_status in ('pending','sending','accepted','uncertain')) or
     (p_event->>'status'='delivered' and current_status<>'read') or p_event->>'status'='read' then
   update @tenant@.messages set status=p_event->>'status',provider_status_at=event_time,delivery_error_code=p_event->>'error' where id=mid;
   update @tenant@.delivery_ledger set state=case when p_event->>'status' in ('delivered','read') then 'delivered' when p_event->>'status'='failed' then 'failed' else 'accepted' end,updated_at=now() where message_id=mid and operation<>'reaction';
  end if;
 end if;
 update @tenant@.webhook_events set processed_at=now() where channel='whatsapp' and account_id=p_account and webhook_events.event_key=v_event_key;
 return jsonb_build_object('saved',true);
end $function$;
