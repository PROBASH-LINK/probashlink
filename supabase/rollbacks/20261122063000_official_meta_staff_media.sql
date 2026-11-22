-- Central qxuxaymcsrjpzjserwzd only. Disable Staff media/location queueing; keep rows, files and the extended
-- history/claim shapes (both are backward compatible). Columns and bucket are left in place on purpose.
begin;
revoke execute on function public.official_meta_reserve_media(text,uuid,uuid,text,text,integer) from authenticated;
revoke execute on function public.official_meta_queue_media(text,uuid,uuid,text,text,text,integer,text,integer,text) from authenticated;
revoke execute on function public.official_meta_queue_location(text,uuid,uuid,numeric,numeric,text) from authenticated;
drop function public.official_meta_reserve_media(text,uuid,uuid,text,text,integer);
drop function public.official_meta_queue_media(text,uuid,uuid,text,text,text,integer,text,integer,text);
drop function public.official_meta_queue_location(text,uuid,uuid,numeric,numeric,text);
drop function public.official_meta_staff_outbound_media(text,uuid);
drop function lead_routing.official_meta_staff_thread_owner(text,uuid);
-- Any still-queued media/location rows must not be claimed by an older worker:
update lead_routing.official_meta_reply set status='failed' where status='queued' and kind<>'text';
commit;
