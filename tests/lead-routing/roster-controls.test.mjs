import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { verifyRoster } from "../../scripts/lead-routing/prepare-roster.mjs";
import { projectRefs } from "../../src/lib/lead-routing/project-refs.mjs";

const migration = "20261119090300_routing_roster_controls.sql";
const sql = (file, dir = "migrations") =>
  readFile(new URL("../../supabase/" + dir + "/" + file, import.meta.url), "utf8");

test("reviewed roster intersects the current ADS, account and agency membership", async () => {
  const db = new PGlite();
  const id = randomUUID(), org = randomUUID();
  const count = async () => (await db.query("select agency from lead_routing.eligible_staff order by agency")).rows.map(row => row.agency);
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role;
      create schema auth; create schema app_private;
      create table auth.users(id uuid primary key, confirmed_at timestamptz, is_anonymous boolean, banned_until timestamptz, deleted_at timestamptz);
      create table app_private.employee_deletions(company text, staff_id bigint);
      create table app_private.employee_transfers(company text, staff_id bigint);
      create table public.staff_list(id bigint primary key, role text, on_ad boolean);
      create table public.app_organizations(id uuid primary key, active boolean);
      create table public.app_memberships(organization_id uuid, legacy_table text, legacy_id text, user_id uuid, active boolean, verified_at timestamptz, portal text, permissions text[]);
      create schema srp; create schema srp_private;
      create table srp.staff_list(like public.staff_list including all);
      create table srp_private.memberships(auth_user_id uuid, staff_id bigint, access_role text, active boolean, verified_at timestamptz, verified_by uuid);`);
    await db.exec(await sql("202611180002_lead_routing_authority.sql"));
    await db.exec(await sql("202611180003_lead_delivery.sql"));
    await db.exec(await sql(migration));
    await db.query("insert into auth.users values ($1,now(),false,null,null)", [id]);
    await db.query("insert into public.app_organizations values ($1,true)", [org]);
    await db.query("insert into public.app_memberships values ($1,'staff_list','1',$2,true,now(),'management',array['portal.management'])", [org,id]);
    await db.query("insert into srp_private.memberships values ($1,1,'staff',true,now(),$1)", [id]);
    await db.exec(`insert into public.staff_list values (1,'Staff',true);
      insert into srp.staff_list values (1,'Staff',true);
      insert into lead_routing.agency (id,position) values ('alislah',1),('srp',2);`);
    await db.query(`insert into lead_routing.staff (agency,id,position,auth_user_id,staff_role,active,lead_permission,
       suspended,on_leave,available,effective_ads,membership_verified_until,duty_until)
       select id,'1',1,$1,'Staff',true,true,false,false,true,true,now()+interval '1 hour',now()+interval '1 hour' from lead_routing.agency`, [id]);
    assert.deepEqual(await count(), ["alislah","srp"]);
    await db.exec("update lead_routing.agency set approved=true,receiving=true,connection_verified_until=now()+interval '1 hour'");
    const allocate = async marker => {
      const allocation = await db.query("select lead_routing.ingest('1316430438228100',$1,$1) as id", [marker]);
      return (await db.query("select agency,staff from lead_routing.conversation where id=$1", [allocation.rows[0].id])).rows[0];
    };
    assert.deepEqual(await allocate("fixture-1"), {agency:"alislah",staff:"1"});
    await db.exec("update public.staff_list set on_ad=false; update srp_private.memberships set active=false");
    assert.deepEqual(await count(), []);
    assert.deepEqual(await allocate("fixture-2"), {agency:null,staff:null});
    assert.deepEqual(await allocate("fixture-1"), {agency:"alislah",staff:"1"});
    await db.exec("update srp_private.memberships set active=true");
    assert.deepEqual(await count(), ["srp"]);
    await db.exec("update srp.staff_list set on_ad=false; update public.staff_list set on_ad=true");
    assert.deepEqual(await count(), ["alislah"]);
    await db.exec("update srp.staff_list set on_ad=true; insert into app_private.employee_transfers values ('alislah',1)");
    assert.deepEqual(await count(), ["srp"]);
    await db.query("insert into srp_private.memberships values ($1,1,'staff',true,now(),$1)", [randomUUID()]);
    assert.deepEqual(await count(), []);
    await db.exec("delete from app_private.employee_transfers; update auth.users set banned_until=now()+interval '1 hour'");
    assert.deepEqual(await count(), []);
    await db.exec("update auth.users set banned_until=null; update lead_routing.staff set allocation_policy_until=now()-interval '1 second'");
    assert.deepEqual(await count(), []);
    const grants = await db.query("select has_function_privilege('authenticated','lead_routing.current_staff_can_receive(text,text,uuid)','execute') as can_read");
    assert.equal(grants.rows[0].can_read,false);
    await assert.rejects(db.exec(await sql(migration, "rollbacks")), /Pause agency receiving/);
    await db.exec("rollback; update lead_routing.agency set receiving=false");
    await db.exec(await sql(migration, "rollbacks"));
    assert.deepEqual(await count(), ["alislah","srp"]);
    await db.exec(await sql(migration));
    assert.deepEqual(await count(), []);
  } finally { await db.close(); }
});

test("only a current, identity-bound staffing policy can replace a limit or shift", () => {
  const now = Date.now(), subject = randomUUID();
  const hash = value => createHash("sha256").update(value).digest("hex");
  const proof = {checkedAt:new Date(now - 1000).toISOString(),validUntil:new Date(now + 60000).toISOString(),evidenceSha256:hash("synthetic")};
  const row = {id:"1",company:"srp",subject,destinationSubject:subject,position:1,role:"Staff",active:true,leadPermission:true,
    suspended:false,deleted:false,transferred:false,onLeave:false,on_ad:true,available:true,
    membership:{...proof,verified:true},destinationMembership:{...proof,verified:true,projectRef:projectRefs.srp},
    readiness:{effective_ads_enabled:true,identity_verified:true,access_verified:true,assignment_ready:true},
    duty:{...proof,onDuty:true,subject,company:"srp",authority:"local fixture"}};
  const agencies = Object.entries(projectRefs).map(([company,projectRef],position) => ({
    company,projectRef,position,staff:company === "srp" ? [row]:[],approved:true,receiving:true,
    registryProof:proof,connection:{...proof,verified:true,projectRef}
  }));
  const run = () => {
    const raw=JSON.stringify({schema:1,complete:true,proof,agencies});
    return verifyRoster(raw,hash(raw),now).find(a => a.company === "srp").staff[0];
  };
  assert.equal(run().policy,null);
  row.allocationPolicy={...proof,subject,company:"srp",maxOpenInquiries:0,workingWindow:{from:proof.checkedAt,until:proof.validUntil}};
  assert.equal(run().policy.maxOpenInquiries,0);
  assert.equal(run().eligible,false);
  assert.equal(run().policy.workingWindow,`[${proof.checkedAt},${proof.validUntil})`);
  row.allocationPolicy.maxOpenInquiries=2;
  assert.equal(run().eligible,true);
  row.allocationPolicy.workingWindow.from=new Date(now + 10000).toISOString();
  assert.equal(run().eligible,false);
  row.allocationPolicy.subject=randomUUID();
  assert.throws(run,/POLICY_UNVERIFIED/);
  row.allocationPolicy.subject=subject;
  row.allocationPolicy.workingWindow={from:"2026-05-01",until:proof.validUntil};
  assert.throws(run,/INVALID_WORKING_WINDOW/);
});
