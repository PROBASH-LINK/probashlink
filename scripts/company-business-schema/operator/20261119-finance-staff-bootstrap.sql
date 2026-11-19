-- Operator template used for the November 19 bootstrap. It has no default input and is outside automatic migrations.
-- Fill only from a current verified Central roster and original Master check for the named project.
-- Input is a fresh Central SQL Editor result limited to this agency. Keep personal values outside the repository.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $import$
DECLARE data jsonb:=@ROSTER@::jsonb; master_id uuid:=@MASTER@::uuid; org uuid:=@ORG@::uuid;
 r record; old company_binding_private.finance_staff; profile @C@.staff_list; local_staff bigint; normalized text[];
BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='@C@' AND project_ref='@R@')
 OR NOT EXISTS(SELECT FROM company_binding_private.primary_master_action WHERE company='@C@' AND project_ref='@R@'
   AND principal_sha256=encode(sha256(convert_to('@C@|'||master_id::text||'|'||org::text||'|7','UTF8')),'hex'))
 OR jsonb_array_length(data)<>@COUNT@ THEN RAISE EXCEPTION 'UNVERIFIED_FINANCE_ROSTER'; END IF;
 LOCK TABLE company_binding_private.finance_staff,@C@.staff_list IN SHARE ROW EXCLUSIVE MODE;
 IF EXISTS(SELECT FROM pg_trigger WHERE tgrelid='@C@.staff_list'::regclass AND NOT tgisinternal AND tgenabled<>'D') THEN RAISE EXCEPTION 'STAFF_TRIGGER_REVIEW_REQUIRED'; END IF;
 FOR r IN SELECT * FROM jsonb_to_recordset(data) AS t(subject uuid,staff_id bigint,access_role text,aliases text[],name text,username text,profile_role text,office text,department text,on_ad boolean) ORDER BY staff_id LOOP
  IF r.subject IS NULL OR r.subject=master_id OR r.staff_id IS NULL OR r.access_role NOT IN ('staff','admin','hr','operations','owner') OR nullif(trim(r.name),'') IS NULL OR nullif(trim(r.username),'') IS NULL
   OR (SELECT count(*) FROM jsonb_array_elements(data) x WHERE x->>'subject'=r.subject::text OR (x->>'staff_id')::bigint=r.staff_id)<>1
   THEN RAISE EXCEPTION 'AMBIGUOUS_FINANCE_STAFF'; END IF;
  SELECT array_agg(DISTINCT lower(trim(v)) ORDER BY lower(trim(v))) INTO normalized FROM unnest(r.aliases) v WHERE nullif(trim(v),'') IS NOT NULL;
  SELECT * INTO old FROM company_binding_private.finance_staff WHERE subject=r.subject;
  IF FOUND THEN
   SELECT * INTO STRICT profile FROM @C@.staff_list WHERE id=old.target_staff;
   IF ROW(old.central_staff,old.access_role,old.master_org,old.aliases,profile.name,profile.username,profile.role,profile.admin,profile.department,profile.on_ad)
    IS DISTINCT FROM ROW(r.staff_id,r.access_role,NULL::uuid,normalized,r.name,r.username,r.profile_role,r.office,r.department,r.on_ad)
   THEN RAISE EXCEPTION 'EXISTING_FINANCE_STAFF_DIFFERS'; END IF;
  ELSE
   IF EXISTS(SELECT FROM @C@.staff_list WHERE lower(trim(username))=lower(trim(r.username))) THEN RAISE EXCEPTION 'UNBOUND_EXISTING_STAFF'; END IF;
   INSERT INTO @C@.staff_list(name,username,role,admin,department,on_ad,password)
   VALUES(r.name,r.username,r.profile_role,r.office,r.department,r.on_ad,NULL) RETURNING id INTO local_staff;
   INSERT INTO company_binding_private.finance_staff(subject,central_staff,target_staff,access_role,aliases) VALUES(r.subject,r.staff_id,local_staff,r.access_role,normalized);
  END IF;
 END LOOP;
 SELECT * INTO old FROM company_binding_private.finance_staff WHERE subject=master_id;
 IF FOUND THEN
  IF ROW(old.central_staff,old.target_staff,old.access_role,old.master_org) IS DISTINCT FROM ROW(7::bigint,NULL::bigint,'owner'::text,org)
  THEN RAISE EXCEPTION 'EXISTING_FINANCE_MASTER_DIFFERS'; END IF;
 ELSE
  INSERT INTO company_binding_private.finance_staff(subject,central_staff,access_role,master_org) VALUES(master_id,7,'owner',org);
 END IF;
END $import$;
COMMIT;
