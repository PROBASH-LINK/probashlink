-- Disable official interaction ingress/actions before revoking these grants.
-- Preserve event and action evidence.
begin;
revoke execute on function public.official_meta_accept_interactions(jsonb),public.official_meta_interaction_triage(),
  public.official_meta_bind_interaction(text,text,bigint,bigint),public.official_meta_finish_interaction(uuid,boolean,text) from service_role;
revoke execute on function public.official_meta_staff_interactions(text),public.official_meta_reserve_interaction(text,text,text,text,uuid) from authenticated;
commit;
