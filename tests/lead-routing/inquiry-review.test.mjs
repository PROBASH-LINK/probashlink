import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const account="1316430438228100";
const files = [
  "202611180002_lead_routing_authority.sql","202611180003_lead_delivery.sql","202611180004_wa_ingress.sql",
  "202611180006_controlled_reply.sql","202611180007_master_routing_overview.sql",
  "20261119090100_inquiry_routing.sql","20261119090400_inquiry_review.sql","20261119090600_inquiry_overview.sql",
];

test("privileged human review requires current authority and signed customer evidence from the same inquiry", async () => {
  const db=new PGlite(), actor=randomUUID(), org=randomUUID();
  const peer="15550001111", other="15550002222";
  let seconds=0;
  const rows=async(sql,params=[]) => (await db.query(sql,params)).rows;
  const send = async (id, body, replyTo=null, recipient=peer, type="text") => {
    const stamped=new Date(Date.UTC(2026,9,1,0,0,++seconds));
    const content={type,text:body,...(replyTo?{routing:{replyTo}}:{})};
    await db.query("select public.app_route_bound_whatsapp($1,$2,$3,$4,$5::jsonb)",
      [account,id,recipient,stamped.toISOString(),JSON.stringify(content)]);
    return (await rows("select conversation::text as id from lead_routing.event where account=$1 and provider_event=$2",[account,id]))[0].id;
  };
  const review=async(source,action,evidence=null,request=randomUUID()) => {
    await db.exec("set role authenticated");
    try {
      return (await rows("select public.app_master_review_inquiry($1,$2,$3,$4,$5) as v",
        [org,request,action,source,evidence]))[0].v;
    } finally {await db.exec("reset role");}
  };
  const links = () => rows("select provider_event,conversation::text as id from lead_routing.event order by provider_event");
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create schema app_private;
      create table auth.users(id uuid primary key); create table public.app_organizations(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select current_setting('fixture.uid')::uuid$$;
      create function auth.jwt() returns jsonb language sql stable as $$select '{"aal":"aal1"}'::jsonb$$;
      create function app_private.session_is_active() returns boolean language sql stable as $$select current_setting('fixture.active')='yes'$$;
      create function app_private.master_identity(uuid,uuid) returns boolean language sql stable as $$
        select $1=auth.uid() and $2=current_setting('fixture.org')::uuid$$;`);
    await db.query("select set_config('fixture.uid',$1,false),set_config('fixture.org',$2,false),set_config('fixture.active','yes',false)",[actor,org]);
    await db.query("insert into auth.users values($1)",[actor]);
    await db.query("insert into public.app_organizations values($1)",[org]);
    for(const file of files) await db.exec(await readFile(new URL("../../supabase/migrations/"+file,import.meta.url),"utf8"));
    await db.query("update lead_routing.master_read_control set organization_id=$1",[org]);
    await db.exec(`update lead_routing.ingress_control set new_peer_lane='central';
      insert into lead_routing.agency values ('srp',1,true,true,now()+interval '1 day',null),('ayman',2,true,true,now()+interval '1 day',null);
      insert into lead_routing.campaign_agency values('jobs','srp',true),('jobs','ayman',true);
      insert into lead_routing.intake_choice(campaign,topic,customer_text,preferred_agency,consent_only,enabled) values
       ('jobs','one','Question A','srp',false,true),('jobs','two','Question B','ayman',false,true),
       ('jobs','three','Question C','srp',false,true),('jobs','three','Question C with Ayman','ayman',false,true),
       ('jobs','three','I agree to change C to Ayman','ayman',true,true);
      insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,effective_ads,available,duty_until,
        staff_role,active,lead_permission,suspended,on_leave)
       select id,'1',1,gen_random_uuid(),now()+interval '1 day',true,true,now()+interval '1 day','Staff',true,true,false,false from lead_routing.agency;`);
    const a=await send("a","Question A");
    const held=await send("file","[document]",null,peer,"document");
    await send("proof","Question A","file");
    await db.exec("set role authenticated");
    const overview = async (view,agency=null) => (await rows(
      "select public.app_master_routing_overview($1,$2,$3,null) as result",[org,agency,view]))[0].result;
    const assignments=await overview("assignments");
    assert.deepEqual(assignments.counts,{total:1,assigned:1,unassigned:0,clarifications:2});
    assert.deepEqual(assignments.rows.map(row=>row.lead),[a]);
    assert.equal((await overview("unassigned")).rows.length,2);
    assert.deepEqual((await overview("assignments","srp")).counts,{total:1,assigned:1,unassigned:0});
    await db.exec("reset role");
    await db.exec("update lead_routing.staff set effective_ads=false where agency='srp'");
    await db.exec("set role authenticated");
    const offDuty=(await overview("assignments","srp")).rows[0];
    assert.deepEqual([offDuty.lead,offDuty.agency,offDuty.staff,offDuty.owner_needs_followup],[a,'srp','1',true]);
    await db.exec("reset role;update lead_routing.staff set effective_ads=true where agency='srp'");
    await assert.rejects(review(held,"resolve","proof"),/REVIEW_AUTHORITY_REQUIRED/);
    await db.query("insert into lead_routing.inquiry_reviewer values($1,$2,now()+interval '1 hour')",[org,actor]);
    await send("foreign","Question A","file",other);
    await assert.rejects(review(held,"resolve","foreign"),/SIGNED_SAME_INQUIRY_PROOF_REQUIRED/);
    await send("not-linked","I have a question");
    await assert.rejects(review(held,"resolve","not-linked"),/CUSTOMER_REPLY_PROOF_REQUIRED/);
    await db.exec("set role authenticated");
    const options=await rows("select public.app_master_inquiry_review_evidence($1,$2,null) as v",[org,held]);
    await db.exec("reset role");
    assert.equal(options[0].v.next,null);
    assert.deepEqual(options[0].v.evidence.map(({evidence,topic,action})=>({evidence,topic,action})),[{evidence:"proof",topic:"one",action:"resolve"}]);
    const request=randomUUID();
    const result=await review(held,"resolve","proof",request);
    assert.equal(result.lead,a);
    assert.deepEqual(await review(held,"resolve","proof",request),result);
    assert.equal((await links()).find(row=>row.provider_event==="file").id,a);
    const trace=(await rows("select source_id::text,target_id::text,source_event,evidence,actor::text from lead_routing.inquiry_review"))[0];
    assert.deepEqual(trace,{source_id:held,target_id:a,source_event:"file",evidence:"proof",actor});
    assert.equal((await rows("select count(*)::int as n from lead_routing.outbox where conversation=$1",[a]))[0].n,1);
    const held2=await send("note","Additional question");
    await send("confirmed-new","Question B","note");
    const newId=(await review(held2,"resolve","confirmed-new")).lead;
    assert.notEqual(newId,a);
    assert.deepEqual(await rows("select id::text,agency from lead_routing.conversation where id in($1,$2) order by id",[a,newId]),[{id:a,agency:"srp"},{id:newId,agency:"ayman"}]);
    await db.exec("update lead_routing.agency set receiving=false where id='srp'");
    const pending=await send("c","Question C");
    const pendingState=await review(pending,"retry");
    assert.equal(pendingState.state,"preferred_agency_unavailable_consent_required");
    await send("nonconsent","Question C with Ayman","c");
    await assert.rejects(review(pending,"consent","nonconsent"),/APPROVED_CHOICE_REQUIRED/);
    const heldConsent=await send("consent","I agree to change C to Ayman","c");
    assert.notEqual(heldConsent,pending);
    const change=await review(pending,"consent","consent");
    assert.equal(change.lead,pending);
    assert.equal(change.state,"assigned");
    assert.equal(await send("repeated-new-choice","Question C with Ayman"),pending);
    const oldPreference=await send("repeated-first-choice","Question C");
    assert.notEqual(oldPreference,pending);
    assert.deepEqual(await rows("select kind,agency from lead_routing.conversation where id=$1",[oldPreference]),[{kind:"clarification",agency:null}]);
    assert.deepEqual(await rows("select preferred_agency,agency,staff from lead_routing.conversation where id=$1",[pending]),
      [{preferred_agency:"ayman",agency:"ayman",staff:"1"}]);
    await assert.rejects(review(pending,"consent","consent"),/REVIEW_STATE_CHANGED/);
    await db.exec("select set_config('fixture.active','no',false)");
    await assert.rejects(review(held,"resolve","proof",request),/REVIEW_AUTHORITY_REQUIRED/);
    await db.exec("select set_config('fixture.active','yes',false); update lead_routing.inquiry_reviewer set valid_until=now()-interval '1 second'");
    await assert.rejects(review(held,"resolve","proof",request),/REVIEW_AUTHORITY_REQUIRED/);
    assert.deepEqual(await rows("select has_table_privilege('authenticated','lead_routing.inquiry_review','select') as read,has_function_privilege('anon','public.app_master_review_inquiry(uuid,uuid,text,bigint,text)','execute') as call"),[{read:false,call:false}]);
    const journalBefore=await rows("select source_id::text,target_id::text,result from lead_routing.inquiry_review order by request_id");
    await db.exec(await readFile(new URL("../../supabase/rollbacks/20261119090400_inquiry_review.sql",import.meta.url),"utf8"));
    assert.deepEqual(await rows("select source_id::text,target_id::text,result from lead_routing.inquiry_review order by request_id"),journalBefore);
    await assert.rejects(review(held,"resolve","proof",request),/permission denied/);
  } finally { await db.close(); }
});
