-- Disable the scoped application switch and drain in-flight requests before this transaction.
-- Keep receipts and principal rows for replay, recovery and a later roll-forward.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $guard$ BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz') THEN RAISE EXCEPTION 'WRONG_DESTINATION'; END IF;
END $guard$;

LOCK TABLE thawabet_private.debt_account IN SHARE ROW EXCLUSIVE MODE;
DO $restore$ BEGIN
 IF EXISTS(SELECT FROM thawabet_private.debt_account d LEFT JOIN thawabet_private.memberships m ON m.auth_user_id=d.verified_by WHERE m.auth_user_id IS NULL) THEN
  RAISE EXCEPTION 'RETAIN_POST_CUTOVER_ACTORS_AND_ROLL_FORWARD'; END IF;
 IF EXISTS(SELECT FROM pg_constraint WHERE conrelid='thawabet_private.debt_account'::regclass AND conname='debt_account_verified_by_business_actor' AND pg_get_constraintdef(oid)='FOREIGN KEY (verified_by) REFERENCES finance_workspace_private.debt_principals(subject)') THEN
  ALTER TABLE thawabet_private.debt_account ADD CONSTRAINT debt_account_verified_by_fkey FOREIGN KEY(verified_by) REFERENCES thawabet_private.memberships(auth_user_id);
  ALTER TABLE thawabet_private.debt_account DROP CONSTRAINT debt_account_verified_by_business_actor;
  DROP TRIGGER bind_debt_author ON thawabet_private.debt_account;
 END IF;
END $restore$;

LOCK TABLE thawabet_private.debt_repayments IN SHARE ROW EXCLUSIVE MODE;
DO $restore$ BEGIN
 IF EXISTS(SELECT FROM thawabet_private.debt_repayments d LEFT JOIN thawabet_private.memberships m ON m.auth_user_id=d.actor_id WHERE m.auth_user_id IS NULL) THEN
  RAISE EXCEPTION 'RETAIN_POST_CUTOVER_ACTORS_AND_ROLL_FORWARD'; END IF;
 IF EXISTS(SELECT FROM pg_constraint WHERE conrelid='thawabet_private.debt_repayments'::regclass AND conname='debt_repayments_actor_id_business_actor' AND pg_get_constraintdef(oid)='FOREIGN KEY (actor_id) REFERENCES finance_workspace_private.debt_principals(subject)') THEN
  ALTER TABLE thawabet_private.debt_repayments ADD CONSTRAINT debt_repayments_actor_id_fkey FOREIGN KEY(actor_id) REFERENCES thawabet_private.memberships(auth_user_id);
  ALTER TABLE thawabet_private.debt_repayments DROP CONSTRAINT debt_repayments_actor_id_business_actor;
  DROP TRIGGER bind_debt_author ON thawabet_private.debt_repayments;
 END IF;
END $restore$;
REVOKE EXECUTE ON FUNCTION public.company_master_finance_save(jsonb,text,uuid,text,text,jsonb,bigint,jsonb),
 public.company_master_finance_read(jsonb,text,text,text),public.company_master_fit_card(jsonb,text,text) FROM service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
