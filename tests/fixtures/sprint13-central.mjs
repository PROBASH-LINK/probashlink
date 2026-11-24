import { readFile } from 'node:fs/promises';
import { centralId, masterId, outsiderId, seedSprint12, signIn, sessions } from './sprint12-master.mjs';
export const centralActorId = centralId;
export { masterId, outsiderId };
export const selectedAgencyId = 'alislah';
export const taskId = '1301';
const src = file => readFile(new URL('../../' + file, import.meta.url), 'utf8');
const issuer = 'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1';
export async function signInCentral(db,userId) {
  await signIn(db,userId);
  const claims = { sub:userId,session_id:sessions.get(userId),aal:'aal2',role:'authenticated',iss:issuer };
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify(claims)]);
}

// Synthetic data and independently scoped marketplace identity only. Load the reviewed mutation
// bodies so the fixture exercises the existing note-preserving, versioned and audited work contract.
export async function seedSprint13(db) {
  await seedSprint12(db);
  await db.exec(`
    insert into lead_routing.agency(id) select 'test-'||n from generate_series(1,101)n;
    create table lead_routing.staff(agency text,id text,position int,active boolean,suspended boolean,on_leave boolean,
      membership_verified_until timestamptz,auth_user_id uuid,primary key(agency,id));
    create table lead_routing.conversation(id bigint primary key,agency text,staff text,version bigint,closed_at timestamptz);
    create table lead_routing.marketplace_inquiry_work(conversation bigint,version bigint,agency text,staff text,status text,
      note text not null default '',revision uuid default gen_random_uuid(),changed_by uuid,primary key(conversation,version));
    create table lead_routing.marketplace_followup(conversation bigint primary key,agency text,staff text,due_at timestamptz,subject uuid,changed_at timestamptz default now());
    create table lead_routing.audit(id bigint generated always as identity,conversation bigint,version bigint,agency text,staff text,decision text,actor text,created_at timestamptz default now());
    create table lead_routing.marketplace_write_control(singleton boolean primary key,enabled boolean);
    insert into lead_routing.marketplace_write_control values(true,true);
    create function lead_routing.require_marketplace_writes() returns void language plpgsql as $$begin
      if not exists(select from lead_routing.marketplace_write_control where singleton and enabled) then raise insufficient_privilege; end if; end$$;
    create function public.app_marketplace_staff_scope(a text,i bigint,b bigint) returns table(id text,staff text,version bigint)
      language sql stable as $$select c.id::text,c.staff,c.version from lead_routing.conversation c join lead_routing.staff s on(s.agency,s.id)=(c.agency,c.staff)
        where c.agency=a and c.id=i and s.auth_user_id=auth.uid() and s.active and not s.suspended and c.closed_at is null and s.membership_verified_until>now()$$;
    create function lead_routing.marketplace_work_visible(a text,scope text,i bigint) returns boolean language sql stable as $$
      select scope='staff' and exists(select from public.app_marketplace_staff_scope(a,i,null))$$;
    create view lead_routing.marketplace_work_items as select c.id,c.agency,c.staff,c.version,c.closed_at is null as open,
      coalesce(w.status,'new') status,coalesce(w.note,'') note,case when w.status<>'completed' then f.due_at end followup,coalesce(w.status='completed',false) staff_completed,
      encode(sha256(convert_to(jsonb_build_array(w.revision,extract(epoch from f.due_at))::text,'UTF8')),'hex') revision from lead_routing.conversation c
      left join lead_routing.marketplace_inquiry_work w on (w.conversation,w.version,w.agency,w.staff)=(c.id,c.version,c.agency,c.staff)
      left join lead_routing.marketplace_followup f on (f.conversation,f.agency,f.staff)=(c.id,c.agency,c.staff);
    create table public.passport_list(id bigint primary key,status text,visa_status text,medical_status text,bmet_status text,ticket_status text,flight_date timestamptz,
      ksa_status text,passport_scan text,passport_no text,name text,amount numeric,paid numeric,due numeric);
    alter table public.passport_list enable row level security;
    insert into public.passport_list values(201,'Pending','DONE','FIT','Pending',null,null,'In Room','https://private.invalid/never-return',
      'SYNTHETIC-PASSPORT-SECRET','Synthetic applicant name',1200,200,1000);
    alter table public.passport_list add column iqama_no text,add column in_room_date timestamptz,add column in_work_date timestamptz;
    create table lead_routing.phase4_staff_roster(agency text,staff text,staff_name text);
    insert into lead_routing.phase4_staff_roster values('alislah','1','Fixture Staff One');
    create table public.leads(id bigint primary key,status text,created_at timestamptz);
    alter table public.leads enable row level security; insert into public.leads values(101,'Contacted',now());
    create table public.money_receipts(id bigint primary key,status text,amount numeric,created_at timestamptz);
    alter table public.money_receipts enable row level security;
    insert into public.money_receipts values(301,'Approved',1200,now()),(302,'Pending',30,now());
    create schema mahmuda; create table mahmuda.money_receipts(like public.money_receipts including all);
    alter table mahmuda.money_receipts enable row level security; insert into mahmuda.money_receipts values(301,'Approved',987654,now());
  `);
  await db.query(`insert into lead_routing.staff values('alislah','1',1,true,false,false,now()+interval '1 year',$1),
    ('alislah','2',2,true,false,false,now()+interval '1 year',$2),('mahmuda','1',1,true,false,false,now()+interval '1 year',$2)`,[centralId,outsiderId]);
  await db.exec(`insert into lead_routing.conversation values(1301,'alislah','1',1,null),(1302,'alislah','2',1,null),(1303,'mahmuda','1',1,null);
    insert into lead_routing.marketplace_inquiry_work(conversation,version,agency,staff,status,note)
      select id,version,agency,staff,'in_progress','UNPUBLISHED_INTERNAL_NOTE' from lead_routing.conversation;
    insert into lead_routing.marketplace_followup(conversation,agency,staff,due_at) select id,agency,staff,now()-interval '1 day' from lead_routing.conversation;
  `);
  const upstream=await src('supabase/migrations/20261121005000_phase3_assigned_inquiry_work.sql');
  const older=await src('supabase/migrations/20261120235900_marketplace_communication_monitoring.sql');
  for(const [sql,name] of [[older,'app_marketplace_set_followup'],[upstream,'app_marketplace_work_detail'],[upstream,'app_marketplace_save_work']]) {
    const definition=sql.match(new RegExp('create function public\\.'+name+'\\([\\s\\S]*?end \\$\\$;','i'));
    if (!definition) throw new Error('Missing original function '+name);
    await db.exec(definition[0]);
  }
  await db.exec(await src('supabase/migrations/20261123202357_sprint13_central_dashboard.sql'));
}
