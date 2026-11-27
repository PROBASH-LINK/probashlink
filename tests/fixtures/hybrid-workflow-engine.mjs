import {readFile} from 'node:fs/promises';
import {seedSprint19,signInWorkflow,setWorkflowGrant,masterId,agencyAdminId,opsId,leaderId,firstMemberId} from './sprint19-saudi-services.mjs';

export {signInWorkflow,setWorkflowGrant,masterId,agencyAdminId,opsId,leaderId,firstMemberId};
export const engineMigration='20261128120000_hybrid_workflow_engine.sql';
/** A synthetic AL ISLAH HR member who holds no Sprint 11 grant: reaches the engine only through the legacy membership path. */
export const legacyHrId='10000000-0000-4000-8000-000000000901';
const legacyHrSession='20000000-0000-4000-8000-000000000901';

/** Sprint 11–19 schema, a production-shaped central_services_private engine, the AL ISLAH passport_list columns the
 * bridge reads, then the Hybrid Workflow Engine migration. Everything runs in one disposable in-memory Postgres. */
export async function seedHybridEngine(db){
 await seedSprint19(db);
 await db.exec('reset role');
 await db.exec(await readFile(new URL('./central-services-engine.sql',import.meta.url),'utf8'));
 // Production lead_routing.agency carries the round-robin position (unique, not null) the fixture stub leaves out.
 await db.exec(`alter table lead_routing.agency add column if not exists position integer,
   add column if not exists connection_verified_until timestamptz, add column if not exists last_staff text;
  update lead_routing.agency a set position=n.rn from (select id,row_number() over(order by id) rn from lead_routing.agency) n where n.id=a.id and a.position is null;
  alter table lead_routing.agency alter column position set not null, add constraint agency_position_key unique(position)`);
 // The Sprint 13 fixture already owns public.passport_list; add the legacy stage columns the bridge maps and give
 // flight_date the text type it has in production.
 await db.exec(`alter table public.passport_list alter column flight_date type text using flight_date::text;
  alter table public.passport_list
   add column if not exists mofa_status text default 'Pending',
   add column if not exists tasheer_status text default 'Pending',
   add column if not exists police_status text default 'Pending',
   add column if not exists takamol_status text default 'Pending',
   add column if not exists takamol_progress text default 'Pending',
   add column if not exists medical_date date,
   add column if not exists visa_issued_date timestamptz,
   add column if not exists visa_submission_status text default 'SEND TO OFFICE',
   add column if not exists bmet_training_status text,
   add column if not exists bmet_progress text default 'Pending',
   add column if not exists country text default 'Saudi Arabia',
   add column if not exists staff text`);
 await db.query("insert into auth.users(id,email) values($1,'legacy.hr@example.invalid')",[legacyHrId]);
 await db.query('insert into auth.sessions values($1,$2,null)',[legacyHrSession,legacyHrId]);
 await db.query("insert into central_services_private.fixture_legacy_members values($1,'alislah','HR',77)",[legacyHrId]);
 await db.exec(await readFile(new URL('../../supabase/migrations/'+engineMigration,import.meta.url),'utf8'));
 await db.exec('reset role');
}

/** Signs in the synthetic legacy HR member (no Sprint 11 role, no platform master). */
export async function signInLegacyHr(db){
 await db.query('set role authenticated');
 await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:legacyHrId,role:'authenticated',aal:'aal2',session_id:legacyHrSession,iss:'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'})]);
}

/** Clears the signed-in person. */
export async function signOut(db){
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claims','',false)");
}

/** The Master's registry kill switch (production default: off). */
export async function setRegistryWrites(db,enabled){
 await db.exec('reset role');
 await db.query('update lead_routing.marketplace_control set registry_writes_enabled=$1 where singleton',[enabled]);
}

/** Rates for the three paid services of one agency, created as the master (no fee is ever assumed by the engine). */
export async function seedRates(db,company,amountMinor=100000){
 await db.exec('reset role');
 for(const service of ['medical','takamul','manpower'])
  await db.query('insert into central_services_private.rates(company,service,amount_minor,reason,created_by) values($1,$2,$3,$4,$5)',
   [company,service,amountMinor,'Fixture rate for the in-memory engine tests',masterId]);
}
