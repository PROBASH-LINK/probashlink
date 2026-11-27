import {readFile} from 'node:fs/promises';
import {seedSprint17,signInAudit,auditSessions,masterId,auditCentralId,agencyAdminId,financeId,opsId,leaderId,marketingId} from './sprint17-audit.mjs';
import {orgId,remoteMemberId,otherMemberId} from './sprint15-staff.mjs';

export {masterId,auditCentralId,agencyAdminId,financeId,opsId,leaderId,marketingId,otherMemberId};
export const firstMemberId=remoteMemberId;
export const secondMemberId='10000000-0000-4000-8000-000000000181';
export const workflowMigrations=['20261124020000_sprint18_source_bindings.sql','20261124020100_sprint18_workflows.sql',
  '20261124020150_sprint18_receipt_execution.sql','20261124020200_sprint18_reminders_audit.sql'];
export const workflowSessions=new Map(auditSessions);
for(const id of [firstMemberId,otherMemberId,secondMemberId])workflowSessions.set(id,id.replace(/^1/,'2'));
export async function signInWorkflow(db,id){
 if(auditSessions.has(id))return signInAudit(db,id);
 await db.query('set role authenticated');
 await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,role:'authenticated',aal:'aal2',session_id:workflowSessions.get(id),iss:'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'})]);
}
export async function seedSprint18(db) {
 await seedSprint17(db);await db.exec('reset role');
 for(const f of workflowMigrations)await db.exec(await readFile(new URL('../../supabase/migrations/'+f,import.meta.url),'utf8'));
 await db.query("insert into auth.users(id,email) values($1,'second.operative@example.invalid')",[secondMemberId]);
 await db.query('insert into auth.sessions values($1,$2,null)',[workflowSessions.get(secondMemberId),secondMemberId]);
 await db.query("insert into public.remote_staff_list values(253,'Synthetic Remote Two','Approved','S15 Team Leader')");
 await db.query("insert into public.app_memberships values($1,$2,true,now(),$3,'remote',array['portal.remote'],'remote_staff_list','253')",[secondMemberId,orgId,masterId]);
 await db.query("insert into public.app_record_ownership values('remote_staff_list','253',$1,now(),$2)",[orgId,secondMemberId]);
 const rows=(await db.query("select user_id,role::text,permissions from app_private.s11_agency_grants where agency_id='alislah' and state='active'")).rows;
 await signInWorkflow(db,masterId);
 const extra={
  central_admin:['staff.task.view','staff.task.edit','staff.task.assign','workflow.approve'],
  agency_admin:['staff.task.view','staff.task.edit','staff.task.assign','workflow.approve'],
  finance_staff:['staff.task.view','staff.task.edit','workflow.approve','finance.receipt.create','finance.payment.approve','finance.payment.reject','finance.payment.verify'],
 };
 for(const {user_id:id,role,permissions} of rows){
  const added=extra[role];if(added)await setWorkflowGrant(db,id,role,[...new Set([...permissions,...added])]);
 }
 for(const id of [firstMemberId,otherMemberId,secondMemberId])await setWorkflowGrant(db,id,'operations_staff',['staff.task.view','staff.task.edit','audit.view']);
 await db.exec('reset role');
}
export async function setWorkflowGrant(db,id,role,keys,state='active',agency='alislah'){
 const {rows:[{result}]}=await db.query('select public.s11_set_agency_grant($1,$2,$3,$4,$5,null,true) result',[id,role,agency,state,keys]);
 if(!result.ok)throw Error('Synthetic workflow grant failed '+result.code);
}
