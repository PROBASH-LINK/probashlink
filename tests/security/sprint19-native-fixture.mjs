import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {centralDefaultDatabase} from '../lead-routing/central-default-fixture.mjs';
import {routine} from '../../scripts/lead-routing/build-recorded-staff-inbox.mjs';

const read = file => readFile(new URL('../../' + file, import.meta.url), 'utf8');
export async function nativeWorkFixture() {
  const {db, subjects, close} = await centralDefaultDatabase();
  const value = async (sql, args = []) => Object.values((await db.query(sql, args)).rows[0])[0];
  await db.exec(`create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
    create or replace function auth.jwt() returns jsonb language sql stable as $$
      select jsonb_build_object('aal','aal2','session_id',current_setting('test.session',true))$$`);
  const sessions={};
  for (const subject of Object.values(subjects)) {
    sessions[subject]=randomUUID();
    await db.query('insert into auth.sessions values($1,$2,null)',[sessions[subject],subject]);
  }
  const actor = async (subject = '', role = 'postgres') => {
    await db.exec('reset role');
    await db.query("select set_config('test.subject',$1,false)", [subject]);
    await db.query("select set_config('test.session',$1,false)", [sessions[subject]??'']);
    assert.ok(['postgres','authenticated','anon','service_role'].includes(role));
    await db.exec('set role ' + role);
  };
  const phase3 = await read('supabase/migrations/20261121005000_phase3_assigned_inquiry_work.sql');
  // This object exists on Central, but the historical fixture stops just before its introduction.
  await db.exec(routine(phase3, 'lead_routing.marketplace_work_visible').ddl);
  await db.exec('revoke all on function lead_routing.marketplace_work_visible(text,text,bigint) from public,anon,authenticated,service_role');
  const account = '1316430438228100';
  const assign = async (agency, event, peer) => {
    await db.query("update lead_routing.agency set approved=true,connection_verified_until=now()+interval '1 day' where id=$1", [agency]);
    await db.query(`insert into lead_routing.staff(agency,id,position,auth_user_id,staff_role,active,lead_permission,suspended,membership_verified_until)
      values($1,'107',1,$2,'Staff',true,true,false,now()+interval '1 day')
      on conflict(agency,id) do update set auth_user_id=excluded.auth_user_id,active=true,lead_permission=true,
        suspended=false,membership_verified_until=excluded.membership_verified_until`, [agency,subjects[agency]]);
    await db.query('select public.app_marketplace_wa_dispatch($1,$2,$3,now(),$4,null)',[account,event,peer,{type:'text',text:'Fixture question'}]);
    const id = await value('select conversation from lead_routing.event where provider_event=$1',[event]);
    await db.query(`update lead_routing.conversation set agency=$1,staff='107',kind='inquiry',inquiry_key='native-test-'||id,
      campaign='fixture',topic='fixture',pending_reason=null where id=$2`,[agency,id]);
    await db.query("insert into lead_routing.marketplace_inquiry(conversation,channel) values($1,'whatsapp') on conflict do nothing",[id]);
    return id;
  };
  return {db,subjects,close,value,actor,assign,sessions};
}
