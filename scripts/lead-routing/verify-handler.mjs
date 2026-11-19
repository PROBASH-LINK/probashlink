// Run in its own Node process. The hosted Edge transport and the network are disabled.
import assert from "node:assert/strict";
import { randomBytes, createHmac } from "node:crypto";
import { openAuthority, snapshot } from "../../src/lib/lead-routing/store.mjs";
import { binding, envelope } from "./acceptance.mjs";
import { persistWhatsApp } from "../../src/lib/lead-routing/intake.mjs";
let networkCalls = 0;
globalThis.fetch = async () => {
  networkCalls++;
  throw Error("Unexpected network access");
};
let hostedHandler;
globalThis.Deno = {
  env: { get: (name) => name === "SUPABASE_URL" ? "http://localhost:54321" : undefined },
  serve: (handler) => { hostedHandler = handler; },
};
const { createChannelHandler } = await import(
  "../../supabase/functions/ai-channel/index.ts"
);
const db = openAuthority(":memory:");
try {
  const secret = randomBytes(32).toString("hex");
  const handler = createChannelHandler({
    config: { wa_app_secret: secret },
    binding,
    persist: async (event) => persistWhatsApp(db, event),
  });
  const { raw } = envelope(1, "15550001001");
  const request = (signature) =>
    new Request("http://localhost/functions/v1/ai-channel/meta", {
      method: "POST",
      body: raw,
      headers: { "x-hub-signature-256": signature },
    });
  assert.equal(
    (await handler(request("sha256=" + "0".repeat(64)))).status,
    401,
  );
  assert.equal(snapshot(db, "Master").leads.length, 0);
  const sig =
    "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
  for (let n = 0; n < 2; n++)
    assert.equal((await handler(request(sig))).status, 200);
  assert.deepEqual(
    snapshot(db, "Master").leads.map((l) => [l.agency, l.owner]),
    [["alislah", "A1"]],
  );
  assert.equal(networkCalls, 0);
  // Exercise the ordinary hosted entry with an in-process RPC stub. No HTTP leaves the process.
  const operations = [], background = [], unexpected = [];
  globalThis.EdgeRuntime = {waitUntil: (promise) => background.push(promise)};
  globalThis.fetch = async (address, init) => {
    const url = new URL(address);
    assert.equal(url.origin, "http://localhost:54321");
    const resource = url.pathname.replace("/rest/v1/", "");
    const body = init.body ? JSON.parse(init.body) : {};
    let result;
    if (resource === "ai_settings") result = [{key:"wa_app_secret",value:secret},{key:"wa_freeform_only",value:"true"}];
    else if (resource === "rpc/app_ultramsg_config") result = {enabled:false};
    else if (resource === "rpc/ai_channel_delivery" && body.p_action === "status") result = {channels:[binding]};
    else if (resource === "rpc/ai_channel_delivery" && body.p_action === "ingest") {
      operations.push(body.p_data.event_id); result = {id:"fixture-job"};
    } else if (resource === "rpc/app_operations_inbound") {operations.push(body.p_job); result=true;}
    else if (resource === "rpc/app_operations_tick" || body.p_action === "pending") result=[];
    else {unexpected.push(resource); throw Error("Unexpected offline RPC");}
    return Response.json(result);
  };
  assert.equal((await hostedHandler(request(sig))).status,200);
  await Promise.all(background);
  assert.deepEqual(operations,["wamid.fixture-1","fixture-job"]);
  assert.deepEqual(unexpected,[]);
  console.log("Ordinary hosted handler with offline transport: legacy ingest, operations job and background queue preserved.");
  console.log(
    "Existing ai-channel/meta Request handler: signature rejection, signed assignment, duplicate retry, zero network calls passed.",
  );
} finally {
  db.close();
}
