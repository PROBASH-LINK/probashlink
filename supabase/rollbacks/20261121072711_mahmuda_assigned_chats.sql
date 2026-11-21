-- Disable only the new API surface; preserve real personal read acknowledgements.
begin;
revoke execute on function public.app_mahmuda_assigned_chats(text,text,boolean,boolean,timestamptz,bigint,bigint),
  public.app_mahmuda_mark_chat_seen(text,bigint,bigint,timestamptz,text) from authenticated;
commit;
