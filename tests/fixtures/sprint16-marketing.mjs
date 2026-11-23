import {readFile} from 'node:fs/promises';
import {seedSprint15,signInStaff,orgId,masterId,opsId} from './sprint15-staff.mjs';
export {masterId,orgId,opsId};
export const marketingId='10000000-0000-4000-8000-000000000160';
export const marketingSession=marketingId.replace(/^1/,'2');
export const marketingKeys=['marketing.dashboard.view','lead.view','lead.edit','lead.assign','inquiry.view','inquiry.edit','inquiry.assign',
  'campaign.view','campaign.report.view','marketing.report.view','whatsapp.view','messenger.view','facebook.comment.view','staff.task.view','staff.task.edit','audit.view'];
export const migration16='20261123213500_sprint16_marketing_dashboard.sql';
export const seedLeadId='1601',seedInquiryId='1602',seedAdLeadId='1603';
const sql=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
export const applySprint16=async db=>db.exec(await sql('supabase/migrations/'+migration16));
export const rollbackSprint16=async db=>db.exec(await sql('supabase/rollbacks/'+migration16));
export async function signInMarketing(db,id=marketingId) {
 if(id!==marketingId)return signInStaff(db,id);
 await db.query('set role authenticated');
 await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:id,role:'authenticated',aal:'aal2',session_id:marketingSession,iss:'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1'})]);
}
export async function seedSprint16(db) {
 await seedSprint15(db); await db.exec('reset role');
 await db.query("insert into auth.users(id,email) values($1,'marketing@test.invalid')",[marketingId]);
 await db.query("insert into auth.sessions values($1,$2,null)",[marketingSession,marketingId]);
 await db.exec(`insert into public.staff_list(id,username,name,role) values(160,'s16-marketing','Synthetic Marketing','Staff');
  alter table public.leads add column assigned_to text,add column source text,add column next_followup_date date,add column mobile text,add column notes text;
  insert into public.leads(id,status,created_at,assigned_to,source,next_followup_date,mobile,notes) values
   (1601,'New',now(),'s16-marketing','web',null,'PRIVATE_PHONE','PRIVATE_LEAD_NOTE'),
   (1604,'New',now(),'s15-ops','web',null,'OTHER_PHONE','PRIVATE_OTHER_NOTE');
  create function public.app_can_access_record(p_table text,p_record_id text,p_permission text,p_organization_id uuid)
  returns boolean language sql stable set search_path='' as $fn$
   select app_private.session_is_active() and exists(select 1 from public.app_record_ownership r
   join public.app_memberships m on m.organization_id=r.organization_id join public.app_organizations o on o.id=m.organization_id
   where r.table_name=p_table and r.record_id=p_record_id and r.organization_id=p_organization_id and m.user_id=auth.uid() and m.active
   and o.active and p_permission=any(m.permissions) and (r.assigned_user_id=m.user_id or (p_permission||'.all')=any(m.permissions)))$fn$;
  create function app_private.workspace_aliases() returns text[] language sql stable security definer set search_path='' as $fn$
   select array[lower(btrim(s.name)),lower(btrim(s.username))] from public.app_memberships m join public.staff_list s on s.id::text=m.legacy_id
   where m.user_id=auth.uid() and m.active and m.legacy_table='staff_list' and m.verified_at is not null $fn$;
  create function app_private.workspace_role() returns text language sql stable security definer set search_path='' as $fn$
   select s.role from public.app_memberships m join public.staff_list s on s.id::text=m.legacy_id
   where m.user_id=auth.uid() and m.active and m.legacy_table='staff_list' and m.verified_at is not null $fn$;
  create function app_private.operations_record_matches(label text) returns boolean language sql stable as $fn$select false$fn$;
  grant select(id,status,next_followup_date,created_at,source,assigned_to),update(status,next_followup_date) on public.leads to authenticated;
  create policy assigned_leads_read on public.leads for select to authenticated using(
    ((select app_private.workspace_role())=any(array['Admin'::text,'HR'::text])) or
    (lower(trim(both from assigned_to))=any((select app_private.workspace_aliases())::text[])));
  create policy assigned_leads_update on public.leads for update to authenticated using(
    ((select app_private.workspace_role())=any(array['Admin'::text,'HR'::text])) or
    (lower(trim(both from assigned_to))=any((select app_private.workspace_aliases())::text[])));
  alter table lead_routing.staff add column staff_role text default 'Staff',add column lead_permission boolean default true;
  update lead_routing.agency set approved=true,connection_verified_until=now()+interval '1 year' where id='alislah';
  insert into lead_routing.conversation(id,agency,staff,version) values(1602,'alislah','160',1),(1603,'alislah','160',1);
  insert into lead_routing.marketplace_inquiry_work(conversation,version,agency,staff,status,note)
   values(1602,1,'alislah','160','new','Synthetic inquiry note'),(1603,1,'alislah','160','new','');
  create table lead_routing.marketplace_ad_lead(page_id text,form_id text,lead_id text,conversation bigint unique references lead_routing.conversation,
   submitted_at timestamptz,consent_snapshot jsonb,primary key(page_id,lead_id));
  alter table lead_routing.marketplace_ad_lead enable row level security;
  insert into lead_routing.marketplace_ad_lead values('11111','22222','33333',1603,now(),'{"terms":"PRIVATE_FORM_CONTENT"}');
  alter view lead_routing.marketplace_work_items rename to s16_fixture_work_base;
  create view lead_routing.marketplace_work_items as select w.*,case when w.id=1603 then 'lead_ads' else 'whatsapp' end as channel,
    (w.status='new') as awaiting_reply from lead_routing.s16_fixture_work_base w;
  create table lead_routing.phase4_inquiry_facts(id bigint primary key,agency text,staff text,assigned_at timestamptz,first_staff_reply_at timestamptz);
  insert into lead_routing.phase4_inquiry_facts values(1602,'alislah','160',now()-interval '15 minutes',now()-interval '10 minutes');
 `);
 await db.query("insert into lead_routing.staff(agency,id,position,active,suspended,on_leave,membership_verified_until,auth_user_id) values('alislah','160',160,true,false,false,now()+interval '1 year',$1)",[marketingId]);
 await db.query("insert into public.app_memberships values($1,$2,true,now(),$3,'management',array['portal.management','leads.update'],'staff_list','160')",[marketingId,orgId,masterId]);
 for(const [id,subject] of [['1601',marketingId],['1604',opsId]])await db.query("insert into public.app_record_ownership values('leads',$1,$2,now(),$3)",[id,orgId,subject]);
 await applySprint16(db);
 await signInStaff(db,masterId);
 const g=await db.query("select public.s11_set_agency_grant($1,'marketing_staff','alislah','active',$2,null,true) as value",[marketingId,marketingKeys]);
 if(g.rows[0].value.code!=='OK')throw new Error('Synthetic Marketing grant missing');
 await db.exec('reset role');
}
