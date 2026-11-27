import { readFile } from 'node:fs/promises';

const uuid = (n, prefix = 1) => `${prefix}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const masterId = uuid(1);
export const centralId = uuid(2);
export const outsiderId = uuid(3);
export const delegateId = uuid(4);
export const agencyId = 'alislah';
export const sessions = new Map([masterId, centralId, outsiderId, delegateId].map((id, i) => [id, uuid(i + 1, 2)]));
const source = file => readFile(new URL('../../' + file, import.meta.url), 'utf8');

/** An empty disposable Postgres instance. No real accounts, network, or credentials. */
export async function seedSprint12(db) {
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth; create schema app_private; create schema lead_routing;
    grant usage on schema auth,app_private to anon,authenticated,service_role;
    create table auth.users(id uuid primary key,email text,phone text,phone_confirmed_at timestamptz,email_confirmed_at timestamptz default now(),
      confirmed_at timestamptz default now(),banned_until timestamptz,deleted_at timestamptz,is_anonymous boolean default false);
    create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
    create function app_private.employee_account_ready(subject uuid) returns boolean language sql stable as $$select subject is not null$$;
    create function public.app_employee_onboarding_status() returns text language sql stable as $$select 'ready'::text$$;
    create table public.app_organizations(id uuid primary key,active boolean);
    create table public.staff_list(id bigint primary key,role text,username text);
    create table public.app_memberships(user_id uuid,organization_id uuid,active boolean,verified_at timestamptz,
      verified_by uuid,portal text,permissions text[],legacy_table text,legacy_id text);
    create table app_private.employee_deletions(company text,staff_id bigint);
    create table app_private.employee_transfers(company text,staff_id bigint);
    create table app_private.master_grants(user_id uuid,organization_id uuid,staff_id bigint,
      active boolean,revoked_at timestamptz,expires_at timestamptz,capability text);
    create table lead_routing.master_read_control(organization_id uuid primary key);
    create table lead_routing.agency(id text primary key,approved boolean default false,receiving boolean default false);
    create table lead_routing.marketplace_profile(agency text primary key references lead_routing.agency,
      display_name text,registration text,kind text,published boolean default false);
    insert into lead_routing.agency(id) values ('alislah'),('mahmuda'),('ayman'),('srp'),('thawabet');
    insert into lead_routing.marketplace_profile(agency,display_name) select id,'Fixture '||upper(id) from lead_routing.agency;
    insert into public.staff_list values(7,'Admin','fixture-master');
  `);
  const names = ['owner', 'central', 'ordinary', 'delegate'];
  for (const [i, [user, session]] of Array.from(sessions).entries()) {
    await db.query('insert into auth.users(id,email) values($1,$2)', [user, names[i] + '@example.invalid']);
    await db.query('insert into auth.sessions values ($1,$2,null)', [session, user]);
  }
  const org = uuid(1, 3);
  await db.query('insert into public.app_organizations values($1,true)', [org]);
  await db.query('insert into lead_routing.master_read_control values($1)', [org]);
  await db.query(`insert into public.app_memberships values($1,$2,true,now(),null,
    'management',array['portal.management'],'staff_list','7')`, [masterId, org]);
  const identitySQL = await source('supabase/migrations/202611180001_master_delegation.sql');
  const identity = identitySQL.match(/CREATE FUNCTION app_private\.master_identity\([\s\S]*?\$master_identity\$;/);
  if (!identity) throw new Error('MISSING_VERIFIED_MASTER_IDENTITY_FIXTURE');
  await db.exec(identity[0]);
  await db.exec(await source('supabase/reviewed-auth/official-meta-inbox/staging/session-fixture.sql'));
  await db.exec(await source('supabase/migrations/20261123190837_sprint11_access_control.sql'));
  await db.exec(await source('supabase/migrations/20261123193546_sprint12_master_dashboard.sql'));
}
export async function signIn(db, userId) {
  const claims = { sub: userId, role: 'authenticated', session_id: sessions.get(userId), aal: 'aal2' };
  await db.query('set role authenticated');
  await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify(claims)]);
}
