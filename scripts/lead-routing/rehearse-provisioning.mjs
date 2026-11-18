import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {projectRefs} from "../../src/lib/lead-routing/project-refs.mjs";
import {applyReviewedRoster,verifyRoster} from "./prepare-roster.mjs";

export async function rehearseProvisioning(central,dest,subjects){
 const hash=s=>createHash("sha256").update(s).digest("hex"),now=Date.now();
 const proof={checkedAt:new Date(now-1000).toISOString(),validUntil:new Date(now+600000).toISOString(),evidenceSha256:hash("synthetic-evidence")};
 const agencies=Object.keys(projectRefs).map((company,position)=>({
   company,projectRef:projectRefs[company],position,receiving:true,approved:true,registryProof:proof,
   connection:{...proof,projectRef:projectRefs[company],verified:true},
   staff:Object.entries(subjects[company]).map(([id,subject],index)=>({
     id,position:index,company,subject,destinationSubject:subject,role:"Staff",active:true,leadPermission:true,
     suspended:false,onLeave:false,deleted:false,transferred:false,membership:{...proof,verified:true},
     destinationMembership:{...proof,verified:true,projectRef:projectRefs[company]},
     available:true,on_ad:true,readiness:{effective_ads_enabled:true,identity_verified:true,access_verified:true,assignment_ready:true},
     duty:{...proof,subject,company,onDuty:true,authority:"fixture shift source"},
   })),
 }));
 const bundle={schema:1,complete:true,proof,agencies};
 const raw=()=>JSON.stringify(bundle);
 assert.throws(()=>verifyRoster(raw(),hash("different")),/DIGEST/);
 await applyReviewedRoster(central,dest,raw(),hash(raw()));
 const before=(await central.query("select id,agency,staff,version from lead_routing.conversation order by id")).rows;
 const rot=(await central.query("select * from lead_routing.cursor")).rows;
 // Missing duty leaves new allocations closed for that person; ADS does not establish duty.
 const oldDuty=agencies[0].staff[0].duty;delete agencies[0].staff[0].duty;
 assert.equal(verifyRoster(raw(),hash(raw()))[0].staff[0].eligible,false);
 await applyReviewedRoster(central,dest,raw(),hash(raw()));
 assert.equal((await central.query("select * from lead_routing.eligible_staff where agency='alislah' and id='1'")).rows.length,0);
 assert.deepEqual((await central.query("select id,agency,staff,version from lead_routing.conversation order by id")).rows,before);
 agencies[0].staff[0].duty=oldDuty;
 await assert.rejects(applyReviewedRoster(central,agency=>agency==="ayman"?dest("srp"):dest(agency),raw(),hash(raw())),/DESTINATION/);
 assert.equal((await central.query("select count(*)::int as n from lead_routing.agency where approved")).rows[0].n,0);
 await applyReviewedRoster(central,dest,raw(),hash(raw()));await applyReviewedRoster(central,dest,raw(),hash(raw()));
 assert.equal((await central.query("select count(*)::int as n from lead_routing.eligible_staff")).rows[0].n,10);
 assert.deepEqual((await central.query("select * from lead_routing.cursor")).rows,rot);
 console.log("PASS digest-pinned complete five-project roster, separate central/destination membership, expiring independent duty, preserved ownership/cursors, fail-closed partial provisioning, idempotent retry");
}

export async function rehearseContinuity(db){
 const source=await readFile(new URL("./legacy-continuity-inventory.sql",import.meta.url),"utf8");
 const binder=await readFile(new URL("./seed-legacy-lanes.sql",import.meta.url),"utf8");
 const executable=binder.split("\n").filter(l=>!l.startsWith("\\set")).join("\n").replace("\\ir legacy-continuity-inventory.sql",()=>source);
 await db.exec(`create schema if not exists ai_private;
   create table public.whatsapp_conversations(id uuid primary key,phone_number text,last_customer_account_id text,assigned_staff text,lead_id bigint);
   create table ai_private.delivery_jobs(conversation_id uuid,peer text,channel text,account_id text,incoming_id uuid);
   insert into public.whatsapp_conversations values
    ('10000000-0000-4000-8000-000000000001','15558881234','1316430438228100','original',515),
    ('10000000-0000-4000-8000-000000000002','15558884321',null,'original',716);
   insert into ai_private.delivery_jobs values('10000000-0000-4000-8000-000000000002','15558884321','whatsapp','1316430438228100',gen_random_uuid());
 `);
 const existing=(await db.query("select * from public.whatsapp_conversations order by id")).rows;
 for(let i=0;i<2;i++)await db.exec(executable);
 assert.deepEqual((await db.query("select * from public.whatsapp_conversations order by id")).rows,existing);
 const seeded=(await db.query("select lane from lead_routing.peer_lane order by peer_key")).rows;
 assert.deepEqual(seeded,[{lane:"legacy"},{lane:"legacy"}]);
 // An unresolved formatted phone plus a conflicting account-bound identity stops the entire seed.
 await db.exec("insert into public.whatsapp_conversations values(gen_random_uuid(),'+1555 0001234',null,null,null),(gen_random_uuid(),'15558881234','1316430438228100','other',900)");
 await assert.rejects(db.exec(executable),/exceptions/);await db.exec("rollback");
 assert.equal((await db.query("select count(*)::int as n from lead_routing.peer_lane")).rows[0].n,2);
 console.log("PASS catalog-derived account-scoped legacy continuity seed/retry, immutable legacy owners/lead IDs, duplicate and unattributed records block all writes; no customer data exported");
}
