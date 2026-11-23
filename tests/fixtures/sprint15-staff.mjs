import { readFile } from 'node:fs/promises';
import { seedSprint14, agencyAdminId, agencyStaffId, masterId, signInAgency } from './sprint14-agency.mjs';
import { delegateId } from './sprint12-master.mjs';

export const financeId=delegateId, opsId=agencyStaffId, leaderId='10000000-0000-4000-8000-000000000015';
export const remoteMemberId='10000000-0000-4000-8000-000000000016', otherMemberId='10000000-0000-4000-8000-000000000017';
export const orgId='30000000-0000-4000-8000-000000000001';
export { agencyAdminId,masterId };
export const financeKeys=['finance.view','finance.receipt.view','finance.receipt.create','finance.payment.view','finance.report.view','staff.task.view','audit.view'];
export const opsKeys=['passport.view','visa.view','medical.view','bmet.view','flight.view','iqama.view','document.view','staff.task.view','staff.task.edit','audit.view','report.view'];
export const teamKeys=['staff.view','staff.task.view','staff.task.assign','staff.task.edit','passport.view','report.view','audit.view'];
export const sprint15Migration='20261123211408_sprint15_staff_dashboard.sql';
const file=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
export async function signInStaff(db,id) {
  if (![leaderId,remoteMemberId,otherMemberId].includes(id)) return signInAgency(db,id);
  await db.query('set role authenticated');
  const claims={sub:id,role:'authenticated',aal:'aal2',session_id:id.replace(/^1/,'2'),iss:'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'};
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(claims)]);
}
export async function applySprint15(db){await db.exec(await file('supabase/migrations/'+sprint15Migration));}
export async function seedSprint15(db) {
 await seedSprint14(db);
 for(const id of [leaderId,remoteMemberId,otherMemberId]){
   await db.query('insert into auth.users(id,email) values($1,$2)',[id,'employee-'+id.slice(-3)+'@test.invalid']);
   await db.query('insert into auth.sessions values($1,$2,null)',[id.replace(/^1/,'2'),id]);
 }
 await db.exec(`alter table public.staff_list add column name text;
  alter table public.staff_list enable row level security;
  update public.staff_list set name='Fixture Owner' where id=7;
  insert into public.staff_list(id,role,username,name) values (23,'Staff','s15-ops','S15 Operations'),(24,'HR','s15-finance','S15 Finance'),
    (25,'Staff','s15-team','S15 Team Leader'),(26,'Staff','different-leader','Another Leader');
  create table public.app_record_ownership(table_name text,record_id text,organization_id uuid,verified_at timestamptz,assigned_user_id uuid);
  alter table public.app_record_ownership enable row level security;
  create index s15_test_ownership on public.app_record_ownership(table_name,record_id);
  create table public.remote_staff_list(id bigint primary key,full_name text,status text,team_leader text);
  alter table public.remote_staff_list enable row level security;
  insert into public.remote_staff_list values(251,'Remote One','Approved','S15 Team Leader'),(252,'Other Team','Approved','Another Leader');
  create table public.interview_list(id bigint primary key,staff_ref text,result text);
  alter table public.interview_list enable row level security;
  insert into public.interview_list values(1505,'Remote One','Sent to HQ'),(1506,'Other Team','PASSED'),(1507,'Remote One','Commission Cleared');
  alter table public.passport_list add column staff text,add column country text,add column referred_by bigint;
  insert into public.passport_list(id,status,visa_status,medical_status,bmet_status,ticket_status,flight_date,ksa_status,in_room_date,
    passport_scan,name,passport_no,amount,paid,due,staff,country) values
    (1501,'Active','Issued','FIT','Processing','Ready','2026-12-01','In Room','2026-12-04',
    'https://qxuxaymcsrjpzjserwzd.supabase.co/storage/v1/object/public/tickets/s15-ops-scan.pdf','S15_PRIVATE_PASSPORT','S15_PRIVATE_NUMBER',1100,100,1000,'s15-ops','Test'),
    (1502,'Active','Issued','FIT','Processing','Ready',null,null,null,null,'Finance assigned','S15_FINANCE_PRIVATE',1200,200,1000,'S15 Finance','Test'),
    (1503,'Active','Pending','Pending','Pending','Pending',null,null,null,null,'Other applicant','S15_HIDDEN',500,0,500,'Another Leader','Test');
  alter table public.money_receipts add column passport_id bigint;
  insert into public.money_receipts(id,status,amount,created_at,passport_id) values (1511,'Approved',200,now(),1502),(1512,'Pending',50,now(),1502),
    (1513,'Approved',999,now(),1503);
  insert into lead_routing.conversation values(1515,'alislah','remote-exact',1,null),(1516,'alislah','other-remote',1,null);
  insert into lead_routing.marketplace_inquiry_work(conversation,version,agency,staff,status,note) select id,version,agency,staff,'in_progress','S15_PRIVATE_NOTE'
    from lead_routing.conversation where id in (1515,1516);
  insert into lead_routing.marketplace_followup(conversation,agency,staff,due_at) select id,agency,staff,now()-interval '1 day'
    from lead_routing.conversation where id in (1515,1516);
  create function public.app_legacy_document_access(p_bucket text,p_name text) returns jsonb language plpgsql as $$begin
    if auth.uid()='10000000-0000-4000-8000-000000000003' and p_bucket='tickets' and p_name='s15-ops-scan.pdf' then
      return jsonb_build_object('bucket',p_bucket,'name',p_name);end if;raise insufficient_privilege;end$$;`);
 for(const [id,table,position] of [[opsId,'staff_list',23],[financeId,'staff_list',24],[leaderId,'staff_list',25],[remoteMemberId,'remote_staff_list',251],[otherMemberId,'remote_staff_list',252]]){
   const portal=table==='staff_list'?'management':'remote';
   await db.query("insert into public.app_memberships values($1,$2,true,now(),$3,$4,$5,$6,$7)",[id,orgId,masterId,portal,['portal.'+portal],table,String(position)]);
 }
 for(const [table, ids, actor] of [['passport_list',[1501],opsId],['passport_list',[1502],financeId],['passport_list',[1503],agencyAdminId],
   ['money_receipts',[1511,1512],financeId],['money_receipts',[1513],agencyAdminId],['remote_staff_list',[251],remoteMemberId],
   ['remote_staff_list',[252],otherMemberId],['interview_list',[1505,1507],remoteMemberId],['interview_list',[1506],otherMemberId]]){
   for(const id of ids)await db.query('insert into public.app_record_ownership values($1,$2,$3,now(),$4)',[table,String(id),orgId,actor]);
 }
 for(const [id,position,actor] of [['remote-exact',31,remoteMemberId],['other-remote',32,otherMemberId],['finance',33,financeId],['leader',34,leaderId]]){
   await db.query("insert into lead_routing.staff values('alislah',$1,$2,true,false,false,now()+interval '1 year',$3)",[id,position,actor]);
 }
 await applySprint15(db);await signInAgency(db,masterId);
 for(const [user,role,keys] of [[opsId,'operations_staff',opsKeys],[financeId,'finance_staff',financeKeys],[leaderId,'team_leader',teamKeys]]){
   const res=await db.query("select public.s11_set_agency_grant($1,$2,'alislah','active',$3,null,true) g",[user,role,keys]);
   if(!res.rows[0].g.ok)throw Error('Synthetic staff grant failed: '+res.rows[0].g.code);
 }
 await db.exec('reset role');
}
