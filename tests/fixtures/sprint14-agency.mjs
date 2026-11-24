import { readFile } from 'node:fs/promises';
import { centralActorId, outsiderId, masterId, seedSprint13, signInCentral } from './sprint13-central.mjs';
export const agencyAdminId = centralActorId;
export const agencyStaffId = outsiderId;
export { masterId, signInCentral as signInAgency };
export const agencyAdminKeys = ['agency.view','staff.view','staff.access.assign','staff.access.revoke','staff.task.view','staff.task.edit',
  'lead.view','inquiry.view','passport.view','visa.view','medical.view','bmet.view','flight.view','iqama.view','document.view',
  'finance.report.view','finance.receipt.view','whatsapp.view','audit.view','report.view'];
const file = path => readFile(new URL('../../'+path,import.meta.url),'utf8');
export const sprint14Migration = '20261123205412_sprint14_agency_dashboard.sql';
export async function seedSprint14(db) {
  await seedSprint13(db);
  await db.exec(`alter table lead_routing.agency add column connection_verified_until timestamptz;
    update lead_routing.marketplace_profile set registration='RL-TEST',kind='recruiting' where agency='alislah';
    alter table lead_routing.conversation add column topic text;
    create table lead_routing.official_meta_thread(id uuid primary key,inquiry bigint,channel text,account text,peer text);
    create table lead_routing.official_meta_event(id bigint primary key,thread uuid,kind text,payload jsonb,channel text,account text,peer text,received_at timestamptz);
    create table lead_routing.official_meta_reply(request_id uuid primary key,thread uuid,body text,kind text,created_at timestamptz,status text,
      next_attempt timestamptz,provider_id text,accepted_at timestamptz,location jsonb,media_mime text,media_size bigint,media_name text,media_duration int);
    insert into lead_routing.official_meta_thread select ('14000000-0000-4000-8000-00000000'||id)::uuid,id,'whatsapp','test','peer' from lead_routing.conversation;
    insert into lead_routing.official_meta_event select inquiry,id,'message','{"text":{"body":"SYNTHETIC_PRIVATE_MESSAGE"}}','whatsapp','test','peer',now() from lead_routing.official_meta_thread;
    insert into lead_routing.official_meta_reply(request_id,thread,body,kind,created_at,status,provider_id,accepted_at)
      select ('15000000-0000-4000-8000-00000000'||inquiry)::uuid,id,'SYNTHETIC_PRIVATE_REPLY','text',now(),'accepted','synthetic-provider-'||inquiry,now()
      from lead_routing.official_meta_thread;
    insert into lead_routing.official_meta_event select inquiry+3000,id,'receipt',jsonb_build_object('id','synthetic-provider-'||inquiry,'status','delivered'),
      'whatsapp','test','peer',now() from lead_routing.official_meta_thread where inquiry=1301;`);
  const official = await file('supabase/migrations/20261122063000_official_meta_staff_media.sql');
  const read = official.match(/create function public\.official_meta_staff_messages\(p_agency text\)[\s\S]*?\$\$;/i);
  if (!read) throw new Error('Missing reviewed official inbox source');
  await db.exec(read[0]);
  await db.exec(await file('supabase/migrations/'+sprint14Migration));
  await signInCentral(db,masterId);
  const { rows } = await db.query("select public.s11_set_agency_grant($1,'agency_admin','alislah','active',$2,null,true) result",[agencyAdminId,agencyAdminKeys]);
  if (!rows[0].result.ok) throw new Error('Synthetic agency assignment failed: '+rows[0].result.code);
  await db.exec('reset role');
}

// Optional source installation. Default seed retains the missing-source path.
export async function seedScheduledInterviews(db) {
  await db.exec(`create table public.interview_list(id bigint primary key,appointment_date text,result text,
      name text default 'S14_PRIVATE_INTERVIEW_NAME',mobile text default 'S14_PRIVATE_INTERVIEW_MOBILE',
      passport text default 'S14_PRIVATE_INTERVIEW_PASSPORT',staff_ref text default 'S14_PRIVATE_INTERVIEW_STAFF',
      payment_proof_url text default 'https://private.invalid/S14_PRIVATE_INTERVIEW_PROOF');
    alter table public.interview_list enable row level security;
    insert into public.interview_list(id,appointment_date,result) values
      (1401,'2026-11-26','SELECTED'),(1402,'2026-11-27',null),(1403,'2026-11-28','S14_PRIVATE_INTERVIEW_NOTE'),
      (1404,null,'Selected'),(1405,'2026-02-31','Pending'),(1406,'2026-11-26','Sent to HQ'),
      (1407,'2026-11-26','PASSED'),(1408,'2026-11-26','Withdraw Requested'),(1409,'2026-11-26','Commission Cleared');`);
}
