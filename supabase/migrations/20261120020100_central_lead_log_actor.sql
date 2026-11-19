-- Central only. Preserve role checks, request idempotency, SQLSTATEs and project-specific function settings.
BEGIN;
DO $change$
DECLARE
  agency text; action text; name text; ddl text; current_hash text;
  old_text text; new_text text;
  require_identity constant text := $verify$IF nullif(btrim(staff),'') IS NULL THEN RAISE EXCEPTION 'STAFF_IDENTITY_NOT_VERIFIED' USING ERRCODE='42501'; END IF;$verify$;
  prior constant jsonb := '{"ayman_company_followup_save":"87539389a9d4fa6181822ac1dce919d1","ayman_company_lead_call_outcome":"7304ced9b813e960d7e040052fdc2528","company_followup_save":"491d6e56b5c58d1240e55082382b4cd5","company_lead_call_outcome":"a701e546da511ce3773012a523396ed7","mahmuda_company_followup_save":"8419927c647206480f739330afa4b84a","mahmuda_company_lead_call_outcome":"5835bb94d29005053e07f66bf0fce56e","srp_company_followup_save":"ad8f0bbbb6eee59b2bd8d23099e07b2b","srp_company_lead_call_outcome":"33645df1f8ecf207cf78bae73d6efcd4"}';
  patched constant jsonb := '{"ayman_company_followup_save":"8b9cd9e2640f7dd3305e9f469507a232","ayman_company_lead_call_outcome":"a2e25cb4d9800e8f86ed152f1acd160e","mahmuda_company_followup_save":"1ea62d2f40a89856abd3f35d0795bd5e","mahmuda_company_lead_call_outcome":"cb48987ceda4166003445f124bc983e9","srp_company_followup_save":"b686d6ae4ec43877a172fc4176a5b930","srp_company_lead_call_outcome":"a14c1eddbfdaa603277dc2ee9fdcf349","company_followup_save":"0827015d8a5f95649ca9d6e78b4372f5","company_lead_call_outcome":"ca9830d33c65ae4355ac6d5c8cb6a438"}';
BEGIN
  FOREACH agency IN ARRAY ARRAY['ayman','mahmuda','srp','thawabet'] LOOP
    FOREACH action IN ARRAY ARRAY['followup_save','lead_call_outcome'] LOOP
      name := CASE WHEN agency='thawabet' THEN '' ELSE agency || '_' END || 'company_' || action;
      SELECT pg_get_functiondef(oid), md5(prosrc) INTO STRICT ddl, current_hash FROM pg_proc
        WHERE oid=format('public.%I(uuid,uuid,jsonb)', name)::regprocedure;

      IF action='followup_save' THEN
        old_text := '   insert into ' || agency || '_private.lead_call_logs(';
        new_text := '   ' || require_identity || E'\n' || old_text;
      ELSE
        old_text := format('staff:=coalesce(%I.staff_username(p_auth_user_id),%L);',agency||'_private','Miraj');
        new_text := format('staff:=%I.staff_username(p_auth_user_id); ',agency||'_private') || require_identity;
      END IF;
      IF current_hash = patched->>name THEN CONTINUE; END IF;
      IF current_hash IS DISTINCT FROM prior->>name THEN RAISE EXCEPTION 'Review changed current function %',name; END IF;
      ddl := replace(ddl, old_text, new_text);
      IF action='followup_save' THEN
        ddl := replace(ddl, $before$values(l.id,coalesce(staff,'Miraj'),p_auth_user_id$before$, 'values(l.id,staff,p_auth_user_id');
      END IF;
      EXECUTE ddl;
      IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=format('public.%I(uuid,uuid,jsonb)',name)::regprocedure)
        IS DISTINCT FROM patched->>name THEN RAISE EXCEPTION 'Unexpected function after change %',name; END IF;
    END LOOP;
  END LOOP;
END
$change$;
COMMIT;
