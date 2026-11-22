import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source=name=>readFile(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8');
export async function fixtureBaseline(){
  const files=[];
  files.push(`create role anon; create role authenticated; create role service_role;
    create schema auth;create schema app_private;create schema ai_private;
    create table ai_private.test_chat_eligible(agency text,staff text,primary key(agency,staff));
    create function ai_private.customer_chat_eligible(p_agency text) returns setof jsonb language sql stable as $$
      select jsonb_build_object('id',staff) from ai_private.test_chat_eligible where agency=p_agency$$;
    create table auth.users(id uuid primary key,confirmed_at timestamptz,is_anonymous boolean,deleted_at timestamptz,banned_until timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.subject',true),'')::uuid$$;
    create function auth.jwt() returns jsonb language sql stable as $$select '{"aal":"aal2"}'::jsonb$$;
    create function app_private.session_is_active() returns boolean language sql stable as $$select true$$;
    create function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$select false$$;
    create table public.app_organizations(id uuid primary key,active boolean);
    create table public.staff_list(id bigint primary key,role text,on_ad boolean);
    create table public.app_memberships(organization_id uuid,legacy_table text,legacy_id text,user_id uuid,active boolean,verified_at timestamptz,portal text,permissions text[]);
    create table app_private.employee_transfers(company text,staff_id bigint);
    create table app_private.employee_deletions(company text,staff_id bigint);`);
  for(const agency of ['ayman','srp','thawabet','mahmuda']){
    files.push(`create function public.app_my_${agency}_access() returns jsonb language sql as $$select null::jsonb$$;`);
  }
  for(const name of ['202611180002_lead_routing_authority','202611180003_lead_delivery','202611180004_wa_ingress','202611180005_lead_projection_worker',
    '202611180006_controlled_reply','202611180007_master_routing_overview','202611180008_staff_lead_scope',
    '20261119090100_inquiry_routing','20261119090200_routing_inquiry_media','20261119090300_routing_roster_controls','20261119090400_inquiry_review',
    '20261119090500_peer_claim_conflict','20261119090600_inquiry_overview','20261119232000_central_marketplace_catalog','20261119233000_central_marketplace_inquiry_intake',
    '20261120030000_marketplace_customer_identity']){
    files.push(await source(name));
  }
  return files;
}

export const setup=async(db)=>{
  for(const sql of await fixtureBaseline())await db.exec(sql);
  const users={};
  for(const [seq,agency] of ['agency-six','agency-seven'].entries()){
    await db.query("insert into lead_routing.agency values($1,$2,true,true,now()+interval '1 day',null)",[agency,seq+10]);
    await db.query("insert into lead_routing.marketplace_profile values($1,$1,'','recruiting',true)",[agency]);
    for(const id of ['one','two']){
      const user=randomUUID();users[agency+id]=user;
      await db.query('insert into auth.users values($1,now(),false,null,null)',[user]);
      await db.query(`insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,effective_ads,available,duty_until,staff_role,active,lead_permission,suspended,on_leave)
        values($1,$2,$3,$4,now()+interval '1 day',true,true,now()+interval '1 day','Staff',true,true,false,false)`,[agency,id,id==='one'?1:2,user]);
      await db.query("insert into lead_routing.marketplace_member values($1,$2,$3,'staff',true,now()+interval '1 day')",[agency,id,user]);
    }
    await db.query("insert into lead_routing.campaign_agency values('work',$1,true)",[agency]);
  }
  for(const [service,country] of [['driver','saudi'],['driver-uae','uae']])
    await db.query("insert into lead_routing.marketplace_service values($1,'work',$2,'drive','চালক','Driver','fixture',now(),now()+interval '1 day')",[service,country]);
  await db.exec("update lead_routing.ingress_control set new_peer_lane='central'");
  // The actual migration installs intake paused. Verify that boundary, then open
  // intake on this disposable database so allocation and concurrency are exercised.
  await assert.rejects(db.query(
    "select public.app_marketplace_web_inquiry($1,$2,'saudi','drive','driver',null,'Fixture')",
    ['0'.repeat(64), randomUUID()]
  ), error => error.code === '55000' && error.message === 'Central intake writes paused');
  await assert.rejects(db.query("select public.app_marketplace_staff_reply('agency-six',1,$1,'Fixture')",[randomUUID()]),
    error => error.code === '55000' && error.message === 'Central intake writes paused');
  const paused = await db.query(`select (select count(*) from lead_routing.marketplace_inquiry)::int as inquiries,
    (select count(*) from lead_routing.marketplace_staff_reply)::int as replies`);
  assert.deepEqual(paused.rows,[{inquiries:0,replies:0}]);
  await db.exec('update lead_routing.marketplace_write_control set enabled=true where singleton');
  return users;
};
