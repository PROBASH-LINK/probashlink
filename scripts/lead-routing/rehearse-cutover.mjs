// Current PostgreSQL migrations and real /meta handler, with no external HTTP.
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { sendRoutedReply } from "../../supabase/functions/ai-channel/routed-reply.ts";
const central = new PGlite(),
  target = new PGlite(),
  key = randomBytes(32).toString("hex");
const account = "1316430438228100",
  ref = "qxuxaymcsrjpzjserwzd",
  subject = randomUUID();
const oldPeer = "15550120001",
  newPeer = "15550120002",
  rollbackPeer = "15550120003";
const roles =
  "create role anon;create role authenticated;create role service_role;";
const install = async (db, file) =>
  db.exec(
    await readFile(new URL("../../supabase/" + file, import.meta.url), "utf8"),
  );
const q = async (db, sql, args = []) => (await db.query(sql, args)).rows;
const first = async (db, sql, args = []) =>
  Object.values((await q(db, sql, args))[0])[0];
let providerCalls = 0;
const binding = {
  channel: "whatsapp",
  account_id: account,
  enabled: true,
  verified_at: "local",
  webhook_verified_at: "local",
};
let stubLegacy = 0,
  storageFail = false;
const env = {
  SUPABASE_URL: "http://localhost:54321",
  PROBASHLINK_WA_ROUTING_BRIDGE: "broker-v1",
};
globalThis.Deno = { env: { get: (k) => env[k] }, serve: () => {} };
globalThis.EdgeRuntime = { waitUntil: (p) => p.catch(() => {}) };
globalThis.fetch = async (address, init) => {
  const u = new URL(address);
  // No fetch delegates to the network. Each target must match a known origin and route.
  if (u.origin === "https://graph.facebook.com") {
    assert.equal(u.pathname, "/v22.0/"+account+"/messages");
    assert.equal(JSON.parse(init.body).to, newPeer);
    assert.match(JSON.parse(init.body).text.body,/^PROBASH LINK · ALISLAH · Inquiry #\d+ · Staff #1\nfixture reply$/);
    providerCalls++;
    return Response.json({messages:[{id:"wamid.offline.second"}]});
  }
  if (u.origin === "https://"+ref+".supabase.co") {
    assert.equal(u.pathname,"/rest/v1/rpc/routing_verified_reply");
    assert.equal(init.headers.apikey, env.LEAD_ROUTING_ALISLAH_WORKER_KEY);
    const v=await first(target,"select public.routing_verified_reply($1,$2,$3,$4,$5,$6)",Object.values(JSON.parse(init.body)));
    return Response.json(v);
  }
  assert.equal(u.origin, "http://localhost:54321");
  const method = u.pathname.split("/").at(-1);
  const args = init.body ? JSON.parse(init.body) : {};
  let value;
  switch (method) {
    case "ai_settings":
      value = [
        { key: "wa_app_secret", value: key },
        { key: "wa_phone_id", value: account },
        { key: "wa_token", value: "fixture_channel_credential" },
        { key: "wa_freeform_only", value: "true" },
      ];
      break;
    case "app_ultramsg_config":
      value = { enabled: false };
      break;
    case "app_route_bound_whatsapp":
      if (storageFail) return Response.json({}, { status: 503 });
      value = await first(
        central,
        "select public.app_route_bound_whatsapp($1,$2,$3,$4,$5)",
        Object.values(args),
      );
      break;
    case "ai_channel_delivery":
      if (args.p_action === "status") value = { channels: [binding] };
      else if (args.p_action === "ingest") {
        stubLegacy++;
        value = {};
      } else value = [];
      break;
    case "app_routing_reply_identity":
    case "routing_my_scope":
      if (init.headers.Authorization !== "Bearer fixture-staff") return Response.json({}, {status:401});
      if (method === "routing_my_scope") value=await q(central,"select * from public.routing_my_scope($1,$2,$3)",Object.values(args));
      else value=await first(central,"select public.app_routing_reply_identity($1)",Object.values(args));
      break;
    case "app_routing_reply_receipt":
    case "app_routing_begin_reply":
    case "app_routing_finish_reply":
      value=await first(central,"select public."+method+"("+Object.keys(args).map((_,i)=>"$"+(i+1)).join(",")+")",Object.values(args));
      break;
    case "alislah_ksa_notice_delivery":
      value=false;
      break;
    case "app_operations_tick":
    case "ai_comment_delivery":
      value = [];
      break;
    default:
      throw Error("Unexpected offline transport operation");
  }
  return Response.json(value);
};
const { createChannelHandler } = await import(
  "../../supabase/functions/ai-channel/index.ts"
);
const handler = createChannelHandler(),
  second = String(Math.floor(Date.now() / 1000));
async function inbound(id, peer) {
  const raw = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        id: "1388377416316756",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { phone_number_id: account },
              messages: [
                {
                  id,
                  from: peer,
                  type: "text",
                  timestamp: second,
                  text: { body: "fixture message" },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  const sig = "sha256=" + createHmac("sha256", key).update(raw).digest("hex");
  return (
    await handler(
      new Request("http://localhost/functions/v1/ai-channel/meta", {
        method: "POST",
        headers: { "x-hub-signature-256": sig },
        body: raw,
      }),
    )
  ).status;
}
try {
  await central.exec(roles);
  await central.exec(`create schema auth;create schema app_private;
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('fixture.subject',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql as $$ select '{"aal":"aal1"}'::jsonb $$;
    create function app_private.session_is_active() returns boolean language sql as $$ select current_setting('fixture.active',true)='yes' $$;
    create table public.app_organizations(id uuid primary key,active boolean);
    create function app_private.master_identity(uuid,uuid) returns boolean language sql as $$select false$$;
    create table auth.users(id uuid primary key,confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz,deleted_at timestamptz);
    create table public.staff_list(id bigint primary key,role text,on_ad boolean);
    create table public.app_memberships(user_id uuid, organization_id uuid,active boolean,verified_at timestamptz,portal text,legacy_table text,legacy_id text,permissions text[]);
    create table app_private.employee_deletions(company text,staff_id bigint);
    create table app_private.employee_transfers(company text,staff_id bigint);
  `);
  for (const company of ["srp","thawabet","mahmuda","ayman"]) {
    await central.exec(`create function public.app_my_${company}_access() returns jsonb language sql as
    $$ select jsonb_build_object('company','${company}','role',current_setting('fixture.company_role',true)) $$`);
  }
  await target.exec(roles);
  const org=randomUUID();
  await q(central,"insert into public.app_organizations values($1,true)",[org]);
  await central.exec("insert into public.staff_list values(1,'Staff',true)");
  await q(central,"insert into auth.users values($1,now(),false,null,null)",[subject]);
  await q(central,"insert into public.app_memberships values($1,$2,true,now(),'management','staff_list','1',array['portal.management'])",[subject,org]);
  for (const f of [
    "202611180002_lead_routing_authority",
    "202611180003_lead_delivery",
    "202611180004_wa_ingress",
    "202611180005_lead_projection_worker",
    "202611180006_controlled_reply",
    "202611180007_master_routing_overview",
    "202611180008_staff_lead_scope",
    "20261119090100_inquiry_routing",
    "20261119090200_routing_inquiry_media",
    "20261119090300_routing_roster_controls",
    "20261119090400_inquiry_review",
    "20261119090500_peer_claim_conflict",
    "20261119090600_inquiry_overview",
  ])
    await install(central, "migrations/" + f + ".sql");
  for (const f of ["202611180001_lead_inbox", "202611180002_lead_projection_worker","202611180003_staff_lead_inbox","202611180004_verified_reply","20261119090200_routing_inquiry_media"])
    await install(target, "destination-migrations/" + f + ".sql");
  await central.exec(
    "insert into lead_routing.agency values('alislah',1,true,true,now()+interval '1 day',null)",
  );
  await q(
    central,
    `insert into lead_routing.staff values('alislah','1',1,$1,now()+interval '1 day',true,true,now()+interval '1 day','Staff',true,true,false,false)`,
    [subject],
  );
  await q(
    target,
    "insert into lead_inbox.installation values(true,'alislah',$1)",
    [ref],
  );
  await q(
    target,
    "insert into lead_inbox.staff values('alislah','1',$1,now()+interval '1 day',true)",
    [subject],
  );
  await central.exec(`insert into lead_routing.campaign_agency values('fixture','alislah',true);
    insert into lead_routing.intake_choice(campaign,topic,customer_text,enabled) values('fixture','first','fixture message',true);`);
  assert.equal(await inbound("legacy-before", oldPeer), 200);
  await central.exec(
    "update lead_routing.ingress_control set new_peer_lane='central'",
  );
  assert.equal(await inbound("legacy-after", oldPeer), 200);
  storageFail = true;
  assert.equal(await inbound("new", newPeer), 502);
  assert.equal(stubLegacy, 2);
  storageFail = false;
  assert.equal(await inbound("new", newPeer), 200);
  assert.equal(await inbound("new", newPeer), 200);
  await central.exec(
    "update lead_routing.ingress_control set new_peer_lane='legacy'",
  );
  assert.equal(await inbound("central-after-rollback", newPeer), 200);
  assert.equal(await inbound("rollback-new", rollbackPeer), 200);
  assert.equal(stubLegacy, 3);
  assert.equal(
    (await q(central, "select * from lead_routing.message")).length,
    2,
  );
  console.log(
    "PASS local signed intake, lane pin, storage failure without legacy fallback, replay, drain-back and sticky ownership",
  );
  assert.equal(
    await first(central, "select public.app_routing_legacy_send_allowed($1)", [
      newPeer,
    ]),
    false,
  );
  assert.equal(
    await first(central, "select public.app_routing_legacy_send_allowed($1)", [
      oldPeer,
    ]),
    true,
  );
  const id = await first(central, "select id from lead_routing.conversation");
  await q(
    target,
    "select lead_inbox.receive($1,'alislah',$2,$3,'1',1,'new',now(),'fixture message','text')",
    [ref, account, id],
  );
  const requestId = randomUUID();
  await q(
    target,
    "select lead_inbox.request_reply($1,'alislah',$2,1,$3,'fixture reply')",
    [subject, id, requestId],
  );
  const ctx = {
    env: (k) =>
      ({
        PROBASHLINK_ROUTED_REPLY_MODE: "smoke",
        PROBASHLINK_ROUTING_SMOKE_SUBJECT: subject,
        PROBASHLINK_ROUTING_SMOKE_RECIPIENT: newPeer,
      })[k] || "fixture-" + k,
    identity: (id) =>
      first(central, "select public.app_routing_reply_identity($1)", [id]),
    readIntent: (r, k, b) =>
      first(
        target,
        "select public.routing_verified_reply($1,$2,$3,$4,$5,$6)",
        Object.values(b),
      ),
    rpc: (name, b) =>
      first(
        central,
        "select public." +
          name +
          "(" +
          Object.keys(b)
            .map((_, i) => "$" + (i + 1))
            .join(",") +
          ")",
        Object.values(b),
      ),
    send: async () => {
      throw Error("Should never send");
    },
  };
  const body = { id: Number(id), request_id: requestId };
  await assert.rejects(sendRoutedReply(body, ctx));
  await q(
    central,
    "select set_config('fixture.active','yes',false),set_config('fixture.subject',$1,false)",
    [subject],
  );
  let sends = 0;
  ctx.send = async (recipient, text, k) => {
    sends++;
    assert.equal(recipient, newPeer);
    assert.equal(text, "fixture reply");
    assert.equal(k, requestId);
    throw Error("Ambiguous offline provider timeout");
  };
  await target.exec("update lead_inbox.staff set enabled=false");
  await assert.rejects(sendRoutedReply(body, ctx));
  assert.equal(sends, 0);
  await target.exec("update lead_inbox.staff set enabled=true");
  const [a, b] = await Promise.all([
    sendRoutedReply(body, ctx),
    sendRoutedReply(body, ctx),
  ]);
  assert.equal(a.state, "review");
  assert.equal(b.state, "review");
  assert.equal(sends, 1);
  const nextKey = randomUUID();
  await q(target, "select lead_inbox.request_reply($1,'alislah',$2,1,$3,'fixture reply')", [subject, id, nextKey]);
  assert.equal((await sendRoutedReply({id:Number(id), request_id:nextKey}, ctx)).state, "review");
  assert.equal(sends, 1);
  assert.equal(
    await first(
      central,
      "select public.app_routing_reply_receipt($1,$2,'wamid.offline',$3,'delivered',now())",
      [account, newPeer, requestId],
    ),
    true,
  );
  assert.equal((await sendRoutedReply(body, ctx)).state, "accepted");
  assert.equal(sends, 1);
  assert.equal(
    await first(central, "select delivery from lead_routing.send_attempt"),
    "delivered",
  );
  const webRequest = () => new Request("http://localhost/functions/v1/ai-channel/routed-reply", {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
  });
  assert.equal((await handler(webRequest())).status, 403);
  env.PROBASHLINK_ROUTED_REPLY_MODE = "smoke";
  assert.equal((await handler(webRequest())).status, 401);
  env.PROBASHLINK_ROUTING_SMOKE_SUBJECT = subject;
  env.PROBASHLINK_ROUTING_SMOKE_RECIPIENT = newPeer;
  for (const company of ["ALISLAH","SRP","THAWABET","MAHMUDA","AYMAN"]) env["LEAD_ROUTING_"+company+"_WORKER_KEY"] = "fixture_key_"+company;
  const sendViaHandler = () => handler(new Request("http://localhost/functions/v1/ai-channel/routed-reply", {
     method:"POST",headers:{Authorization:"Bearer fixture-staff","Content-Type":"application/json"},body:JSON.stringify({...body,request_id:nextKey})
  }));
  const dispatched=await sendViaHandler();
  assert.equal(dispatched.status,200);
  assert.equal((await dispatched.json()).state,"accepted");
  assert.equal((await sendViaHandler()).status,200);
  assert.equal(providerCalls,1);
  const receipt=JSON.stringify({object:"whatsapp_business_account",entry:[{id:"1388377416316756",changes:[{field:"messages",value:{
    messaging_product:"whatsapp",metadata:{phone_number_id:account},statuses:[{id:"wamid.offline.second",recipient_id:newPeer,status:"read",timestamp:second,biz_opaque_callback_data:nextKey}]
  }}]}]});
  const signedCallback = async raw => handler(new Request("http://localhost/functions/v1/ai-channel/meta",{method:"POST",headers:{
    "x-hub-signature-256":"sha256="+createHmac("sha256",key).update(raw).digest("hex")
  },body:raw}));
  assert.equal((await signedCallback(receipt.replace("1388377416316756","1000000000000000"))).status,503);
  assert.equal((await signedCallback(receipt)).status,200);
  assert.equal(await first(central,"select delivery from lead_routing.send_attempt where request_id=$1",[nextKey]),"read");
  console.log("PASS local routed-reply identity+intent RPCs, same-key replay, signed account-bound callback and rejection of wrong WABA; provider emulator called exactly once");
  await central.exec("set role authenticated");
  await assert.rejects(
    first(
      central,
      "select public.app_route_bound_whatsapp('','','',now(),'{}')",
    ),
  );
  console.log(
    "PASS returned subject/session, independent target permission, staff intent, duplicate/timeout hold and account-bound receipt recovery; provider transport OFFLINE",
  );
} finally {
  await central.close();
  await target.close();
}
