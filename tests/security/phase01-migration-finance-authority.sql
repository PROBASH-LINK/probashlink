-- Definition-only synthetic rehearsal fixture. The Phase 01 operator never applies this file.
CREATE FUNCTION finance_workspace_private.actor(p_company text) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_company NOT IN('alislah','thawabet','srp','mahmuda','ayman') OR p_company IS NULL THEN RAISE EXCEPTION 'INVALID_COMPANY' USING ERRCODE='22023';END IF;
 IF NOT(ai_private.is_owner() AND app_private.session_is_active()) OR auth.uid() IS NULL THEN RAISE EXCEPTION 'MASTER_ACCESS_DENIED' USING ERRCODE='42501';END IF;
 IF p_company<>'alislah' THEN EXECUTE format('select %I.require_owner($1)',p_company||'_private') USING auth.uid();END IF;
 RETURN auth.uid();
END $$;
