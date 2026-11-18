import {readFileSync} from 'node:fs';
const root = new URL('../../supabase/destination-migrations/', import.meta.url);
export const read = path => readFileSync(new URL(path, root), 'utf8');
export const projects = JSON.parse(read('connection-install-manifest.json')).projects;
export const version = '20261119023500_native_operations.sql';
export const subject = '54a4c4e8-a11f-4bb1-b6b9-5e02f5a4d876';

export async function prepare(db, c, ref) {
  await db.exec(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
    CREATE SCHEMA auth; CREATE SCHEMA app_private; CREATE SCHEMA lead_inbox;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE TABLE lead_inbox.installation(singleton boolean, agency text, project_ref text);
    CREATE SCHEMA ${c}; CREATE SCHEMA ${c}_private;
    CREATE TABLE ${c}.staff_list(id bigint PRIMARY KEY, name text, username text, role text);
    CREATE TABLE ${c}_private.memberships(auth_user_id uuid, staff_id bigint, access_role text, active boolean, verified_at timestamptz, verified_by uuid);
    CREATE TABLE ${c}.passport_list(id bigint PRIMARY KEY, name text, staff text, passport_no text, unique_id text, status text, date text, country text, age int, mobile text, police_status text, passport_scan text, person_photo text);
    CREATE TABLE ${c}.work_categories(id bigint,trade text,type text,rate text);
    CREATE TABLE ${c}_private.finance_settings(singleton boolean,enabled boolean);
    CREATE TABLE ${c}_private.finance_policy_versions(id bigint,terms jsonb);
    CREATE FUNCTION ${c}_private.finance_current_policy() RETURNS TABLE(id bigint) LANGUAGE sql AS $$SELECT 1::bigint$$;
    CREATE TABLE app_private.employee_name_aliases(company text,staff_id bigint,alias text);
    CREATE TABLE app_private.employee_deletions(company text,staff_id bigint);
    CREATE TABLE app_private.employee_transfers(company text,staff_id bigint);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT current_setting('fixture.subject')::uuid$$;
    CREATE FUNCTION app_private.session_is_active() RETURNS boolean LANGUAGE sql AS $$SELECT current_setting('fixture.active')::boolean$$;
    CREATE FUNCTION app_private.employee_account_ready(uuid) RETURNS boolean LANGUAGE sql AS $$SELECT current_setting('fixture.ready')::boolean$$;
    CREATE FUNCTION ${c}_private.staff_role(uuid) RETURNS text LANGUAGE sql AS $$SELECT current_setting('fixture.role')$$;
    CREATE FUNCTION public.company_business_binding(text) RETURNS jsonb LANGUAGE sql AS $$
      SELECT jsonb_build_object('subject',auth.uid(),'company',$1,'project_ref','${ref}',
        'identity_scope','company','company_role',current_setting('fixture.role'),'target_staff',current_setting('fixture.staff'))
    $$;
    INSERT INTO lead_inbox.installation VALUES(true,'${c}','${ref}');
    INSERT INTO auth.users VALUES('${subject}');
    INSERT INTO ${c}.staff_list VALUES(7,'Office Operator','ops','Operations'),(8,'Assigned Agent','agent','Staff'),(9,'Former Agent','old','Staff');
    INSERT INTO ${c}_private.memberships VALUES('${subject}',7,'operations',true,now(),'${subject}');
    INSERT INTO app_private.employee_name_aliases VALUES('${c}',7,'ops-alias');
    INSERT INTO app_private.employee_deletions VALUES('${c}',9);
    INSERT INTO ${c}.work_categories VALUES(1,'Welder','Normal','22,000');
    INSERT INTO ${c}.passport_list VALUES
      (1,'Sample One','ops-alias','TEST111','101','Active','2026-11-18','Saudi Arabia',24,'sample','NO','legacy-document','legacy-photo'),
      (2,'Sample Two','agent','TEST222','102','Active','2026-11-19','Saudi Arabia',25,'sample','YES',NULL,NULL),
      (3,'Other market','agent','TEST333','103','Active','2026-11-19','Other',25,'sample','YES',NULL,NULL);
    SET fixture.subject='${subject}'; SET fixture.staff='7'; SET fixture.active='true'; SET fixture.ready='true'; SET fixture.role='operations';
  `);
}
