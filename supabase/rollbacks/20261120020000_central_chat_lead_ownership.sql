-- Central only. Restore the four observed predecessor bodies without changing any record or grant.
BEGIN;
DO $rollback$
DECLARE
  agency text;
  observed text;
  original text;
  applied_hashes constant jsonb := '{"ayman": "e644b91147cbbb81fa51d66e5f223013", "mahmuda": "670a6c1a74f202c926faf0b21cb18c19", "srp": "01c65474812ac73aba165650e4ecb89b", "thawabet": "259940daf42a3e1ac3cbdffedf67be68"}'::jsonb;
BEGIN
  FOREACH agency IN ARRAY ARRAY['ayman','mahmuda','srp','thawabet'] LOOP
    SELECT md5(prosrc) INTO STRICT observed FROM pg_catalog.pg_proc
    WHERE oid = format('%I.assign_conversation(uuid)', agency || '_private')::regprocedure;
    original := format($body$
declare c %1$I.conversations%%rowtype;sid bigint;v_username text;uid uuid;last_id bigint;
begin
 select * into c from %1$I.conversations where id=p_id for update;
 if not found or c.assigned_staff is not null then return;end if;
 -- Existing linked lead ownership takes precedence over round robin.
 if c.lead_id is not null then
 select l.assigned_to into v_username from %2$I.leads l where l.id=c.lead_id;
 if nullif(v_username,'') is not null and exists(select 1 from %1$I.memberships m join %2$I.staff_list s on s.id=m.staff_id where m.active and m.verified_at is not null and s.username=v_username) then
 if not exists(select 1 from %1$I.memberships m join %2$I.staff_list s on s.id=m.staff_id where m.active and m.verified_at is not null and m.verified_by is not null and s.username=v_username and app_private.employee_account_ready(m.auth_user_id)) then update %1$I.conversations set assignment_issue='STAFF_SETUP_REQUIRED' where id=c.id;return;end if;
 update %1$I.conversations set assigned_staff=v_username,assigned_at=now(),assignment_source='existing_lead' where id=c.id;return;end if;
 end if;
 select last_staff_id into last_id from %1$I.assignment_cursor where singleton for update;
 select s.id,s.username,m.auth_user_id into sid,v_username,uid from %1$I.memberships m join %2$I.staff_list s on s.id=m.staff_id where m.active and m.verified_at is not null and m.verified_by is not null and app_private.employee_account_ready(m.auth_user_id) and app_private.staff_assignment_eligible(%3$L,s.id) and s.on_ad is true and nullif(s.username,'') is not null order by case when s.id>coalesce(last_id,0) then 0 else 1 end,s.id limit 1;
 if sid is null then update %1$I.conversations set assignment_issue='NO_ACTIVE_COMPANY_STAFF' where id=c.id;return;end if;
 update %1$I.assignment_cursor set last_staff_id=sid where singleton;
 update %1$I.conversations set assigned_staff=v_username,assigned_at=now(),assignment_source='round_robin',assignment_issue=null where id=c.id;
 if c.lead_id is not null then update %2$I.leads set assigned_to=v_username where id=c.lead_id and nullif(assigned_to,'') is null;end if;
 insert into %1$I.staff_notifications(user_id,conversation_id,kind) values(uid,c.id,'assigned') on conflict do nothing;
end $body$, agency || '_private', agency, agency);
    IF observed = md5(original) THEN CONTINUE; END IF;
    IF observed IS DISTINCT FROM applied_hashes->>agency THEN
      RAISE EXCEPTION 'Review changed current assignment routine for %', agency;
    END IF;
    EXECUTE format('CREATE OR REPLACE FUNCTION %I.assign_conversation(p_id uuid) RETURNS void
      LANGUAGE plpgsql SECURITY DEFINER SET search_path TO %L AS %L', agency || '_private', '', original);
  END LOOP;
END
$rollback$;
COMMIT;
