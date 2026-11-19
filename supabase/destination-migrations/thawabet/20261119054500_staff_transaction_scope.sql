BEGIN;
SET LOCAL lock_timeout='3s';
DO $migration$
DECLARE tx regclass:='thawabet.staff_transactions'::regclass; staff regclass:='thawabet.staff_list'::regclass; key smallint;
BEGIN
 IF NOT EXISTS(SELECT FROM lead_inbox.installation WHERE singleton AND agency='thawabet' AND project_ref='yuiwevtkskpnadgxshoz')
 OR NOT EXISTS(SELECT FROM pg_class WHERE oid=tx AND relkind='r' AND relrowsecurity)
 THEN RAISE EXCEPTION 'STAFF_TRANSACTION_SOURCE_UNVERIFIED'; END IF;
 -- Keep historical entries in their recorded state. New writers supply the verified country and local staff.
 IF NOT EXISTS(SELECT FROM pg_attribute WHERE attrelid=tx AND attname='country' AND NOT attisdropped) THEN
  ALTER TABLE thawabet.staff_transactions ADD COLUMN country text;
 END IF;
 IF NOT EXISTS(SELECT FROM pg_attribute WHERE attrelid=tx AND attname='staff_id' AND NOT attisdropped) THEN
  ALTER TABLE thawabet.staff_transactions ADD COLUMN staff_id bigint;
 END IF;
 IF (SELECT count(*) FROM pg_attribute WHERE attrelid=tx AND NOT attisdropped AND NOT attnotnull
       AND NOT atthasdef AND ((attname='country' AND atttypid='text'::regtype) OR (attname='staff_id' AND atttypid='bigint'::regtype)))<>2
 THEN RAISE EXCEPTION 'STAFF_TRANSACTION_COLUMN_DRIFT'; END IF;
 SELECT attnum INTO STRICT key FROM pg_attribute WHERE attrelid=tx AND attname='staff_id' AND NOT attisdropped;
 IF NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid=tx AND contype='f' AND key=ANY(conkey)) THEN
  ALTER TABLE thawabet.staff_transactions ADD CONSTRAINT staff_transactions_local_staff_fkey
   FOREIGN KEY(staff_id) REFERENCES thawabet.staff_list(id) ON UPDATE RESTRICT ON DELETE RESTRICT;
 END IF;
 IF (SELECT count(*) FROM pg_constraint WHERE conrelid=tx AND contype='f' AND key=ANY(conkey))<>1
 OR NOT EXISTS(SELECT FROM pg_constraint fk JOIN pg_attribute a ON a.attrelid=staff AND a.attname='id' AND NOT a.attisdropped
     WHERE fk.conrelid=tx AND fk.contype='f' AND fk.confrelid=staff AND fk.conkey=ARRAY[key] AND fk.confkey=ARRAY[a.attnum]
       AND fk.confupdtype='r' AND fk.confdeltype='r' AND fk.convalidated AND NOT fk.condeferrable)
 THEN RAISE EXCEPTION 'STAFF_TRANSACTION_REFERENCE_DRIFT'; END IF;
END $migration$;
NOTIFY pgrst,'reload schema';
COMMIT;
