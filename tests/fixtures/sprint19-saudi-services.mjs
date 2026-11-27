import {readFile} from 'node:fs/promises';
import {seedSprint18,signInWorkflow,setWorkflowGrant,masterId,agencyAdminId,opsId,leaderId,firstMemberId} from './sprint18-workflows.mjs';

export {signInWorkflow,setWorkflowGrant,masterId,agencyAdminId,opsId,leaderId,firstMemberId};
export const saudiServicesMigration='20261127120000_sprint19_saudi_hub_services.sql';
export const passportKeys=['staff.task.view','staff.task.edit','audit.view','passport.view','passport.edit'];
export const viewOnlyKeys=['staff.task.view','staff.task.edit','audit.view','passport.view'];

/** Sprint 11–18 schema plus the Sprint 19 Saudi Hub services migration; one operations member may edit passports,
 * another may only view them. */
export async function seedSprint19(db){
 await seedSprint18(db);
 await db.exec(await readFile(new URL('../../supabase/migrations/'+saudiServicesMigration,import.meta.url),'utf8'));
 // The Sprint 14 fixture admin holds passport.view only; the owner's delegable list includes passport.edit.
 const {rows:[adminGrant]}=await db.query("select permissions from app_private.s11_agency_grants where user_id=$1 and role='agency_admin' and agency_id='alislah' and state='active'",[agencyAdminId]);
 await signInWorkflow(db,masterId);
 await setWorkflowGrant(db,agencyAdminId,'agency_admin',[...new Set([...(adminGrant?.permissions??[]),'passport.view','passport.edit'])]);
 await setWorkflowGrant(db,opsId,'operations_staff',passportKeys);
 await setWorkflowGrant(db,firstMemberId,'operations_staff',viewOnlyKeys);
 await db.exec('reset role');
}
