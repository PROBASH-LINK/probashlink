// Six independent local PostgreSQL-WASM stores, including a separate AL ISLAH
// projection. The deployment topology can co-locate its private schemas centrally.
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import {
  persistInbound,
  projectNext,
  readAssigned,
  requestAssignedReply,
} from "../../src/lib/lead-routing/database.mjs";

import { runQueue, projectRefs as refs } from "./project-queue.mjs";

const number = "1316430438228100";
const companies = Object.keys(refs),
  targets = new Map();
const temp = await mkdtemp(join(tmpdir(), "lead-routing-rehearsal-"));
const path = join(temp, "central"),
  subject = {},
  binding = {
    channel: "whatsapp",
    account_id: number,
    enabled: true,
    verified_at: "fixture",
    webhook_verified_at: "fixture",
  };
const signingKey = randomUUID();
let central = new PGlite(path),
  restored;
const blockNetwork = () => {
  throw Error("Outbound network disabled in rehearsal");
};
globalThis.fetch = blockNetwork;
globalThis.Deno = { env: { get: () => undefined }, serve: () => {} };
const { createChannelHandler } = await import(
  "../../supabase/functions/ai-channel/index.ts"
);
const receipt = async (id, peer, ts = 1735689600, msg = id) => {
  const handler = createChannelHandler({
    config: { wa_app_secret: signingKey },
    binding,
    persist: (e) => persistInbound(central, e),
  });
  const body = JSON.stringify({
    object: "whatsapp_business_account",
    entry: [
      {
        changes: [
          {
            field: "messages",
            value: {
              metadata: { phone_number_id: number },
              messages: [
                {
                  id,
                  from: peer,
                  timestamp: String(ts),
                  type: "text",
                  text: { body: msg },
                },
              ],
            },
          },
        ],
      },
    ],
  });
  const signature =
    "sha256=" + createHmac("sha256", signingKey).update(body).digest("hex");
  return handler(
    new Request("http://localhost/functions/v1/ai-channel/meta", {
      method: "POST",
      headers: { "x-hub-signature-256": signature },
      body,
    }),
  );
};
const dest = (agency) => {
  const target = targets.get(agency);
  if (!target) throw Error("Unbound destination");
  return target;
};
const rows = async (db, sql, args = []) => (await db.query(sql, args)).rows;
const one = async (db, sql, args = []) => (await rows(db, sql, args))[0];
const state = async (id) =>
  (
    await one(
      central,
      "select state from lead_routing.delivery_status where id=$1",
      [id],
    )
  ).state;
async function apply(db, file) {
  const sql = await readFile(new URL("../../" + file, import.meta.url), "utf8");
  const digest = createHash("sha256").update(sql).digest("hex");
  // Journal and schema commit together. Compare the immutable SQL digest on retry.
  return db.transaction(async (tx) => {
    await tx.exec(
      "create table if not exists public.fixture_migration_ledger(name text primary key,digest text not null)",
    );
    const prior = await one(
      tx,
      "select digest from public.fixture_migration_ledger where name=$1",
      [file],
    );
    if (prior) {
      assert.equal(prior.digest, digest);
      return "unchanged";
    }
    assert.match(sql, /\bbegin;[\s\S]+commit;\s*$/i);
    await tx.exec(sql.replace(/\bbegin;/i, "").replace(/commit;\s*$/i, ""));
    await tx.query(
      "insert into public.fixture_migration_ledger values($1,$2)",
      [file, digest],
    );
    return "applied";
  });
}
const centralFiles = [
  "supabase/migrations/202611180002_lead_routing_authority.sql",
  "supabase/migrations/202611180003_lead_delivery.sql",
  "supabase/migrations/202611180004_wa_ingress.sql",
  "supabase/migrations/202611180005_lead_projection_worker.sql",
];
const projectionFile =
  "supabase/destination-migrations/202611180001_lead_inbox.sql";
const bump = async () =>
  central.exec(
    "update lead_routing.message set next_attempt=now() where status='pending'",
  );
async function drain() {
  let steps = 0;
  while ((await projectNext(central, dest)) !== "idle")
    assert.ok(++steps < 500);
}
async function denied(promise) {
  await assert.rejects(promise);
}
try {
  const rolesSql =
    "create role anon;create role authenticated;create role service_role";
  await central.exec(rolesSql);
  // Minimal central identity/registry contract for the isolated SQL rehearsal.
  // Claims below are supplied by the harness. Live Supabase JWT/session validation needs a separate check.
  await central.exec(`create schema auth;create schema app_private;
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('fixture.subject',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql as $$ select '{"aal":"aal1"}'::jsonb $$;
    create function app_private.session_is_active() returns boolean language sql as $$ select current_setting('fixture.active',true)='yes' $$;
    create table public.app_organizations(id uuid primary key,active boolean);
    create table public.staff_list(id bigint primary key,role text);
    create table public.app_memberships(user_id uuid, organization_id uuid,active boolean,verified_at timestamptz,portal text,legacy_table text,legacy_id text,permissions text[]);
    create table app_private.employee_deletions(company text,staff_id bigint);
    create table app_private.employee_transfers(company text,staff_id bigint);
  `);
  for (const company of companies.filter((id) => id !== "alislah")) {
    await central.exec(`create function public.app_my_${company}_access() returns jsonb language sql as
    $$ select jsonb_build_object('company','${company}','role',current_setting('fixture.company_role',true)) $$`);
  }
  centralFiles.push("supabase/migrations/202611180008_staff_lead_scope.sql");
  for (const file of centralFiles) {
    assert.equal(await apply(central, file), "applied");
    assert.equal(await apply(central, file), "unchanged");
  }
  for (const [position, agency] of companies.entries()) {
    const database = new PGlite(join(temp, agency));
    targets.set(agency, { database, ref: refs[agency] });
    await database.exec(rolesSql);
    assert.equal(await apply(database, projectionFile), "applied");
    assert.equal(await apply(database, projectionFile), "unchanged");
    assert.equal(
      await apply(
        database,
        "supabase/destination-migrations/202611180002_lead_projection_worker.sql",
      ),
      "applied",
    );
    for (const file of [
      "supabase/destination-migrations/202611180002_lead_projection_worker.sql",
      "supabase/destination-migrations/202611180003_staff_lead_inbox.sql",
    ]) {
      await apply(database, file);
      assert.equal(await apply(database, file), "unchanged");
    }
    await database.query(
      "insert into lead_inbox.installation(agency,project_ref) values($1,$2)",
      [agency, refs[agency]],
    );
    await central.query(
      "insert into lead_routing.agency(id,position,approved,receiving,connection_verified_until) values($1,$2,true,true,now()+interval '1 day')",
      [agency, position],
    );
    subject[agency] = {};
    for (const [index, staff] of ["1", "2"].entries()) {
      const user = randomUUID();
      subject[agency][staff] = user;
      await central.query(
        `insert into lead_routing.staff(agency,id,position,auth_user_id,membership_verified_until,effective_ads,available,duty_until,staff_role,active,lead_permission,suspended,on_leave)
        values($1,$2,$3,$4,now()+interval '1 day',true,true,now()+interval '1 day','Staff',true,true,false,false)`,
        [agency, staff, index, user],
      );
      await database.query(
        "insert into lead_inbox.staff values($1,$2,$3,now()+interval '1 day',true)",
        [agency, staff, user],
      );
    }
  }
  console.log(
    "PASS checksum-checked migration apply/retry on central + five independent private tenant stores",
  );
  assert.equal((await receipt("e0", "15550000000", 1735689601)).status, 200);
  const lead0 = (
    await one(
      central,
      "select conversation from lead_routing.event where provider_event='e0'",
    )
  ).conversation;
  const own = subject.alislah["1"],
    other = subject.alislah["2"];
  assert.equal(await state(lead0), "delivery_pending");
  assert.equal((await receipt("e0", "15550000000", 1735689601)).status, 200);
  assert.equal(
    (await receipt("e0", "15550000000", 1735689601, "conflict")).status,
    503,
  );
  assert.equal((await receipt("e0", "15550009999", 1735689601)).status, 503);
  await central.exec(
    "update lead_routing.staff set duty_until=now(),effective_ads=false where agency='alislah' and id='1'",
  );
  assert.equal((await receipt("late", "15550000000", 1735689600)).status, 200);
  // Simulate an actual destination transaction commit followed by lost acknowledgment.
  const lost = await projectNext(central, (agency) => {
    const t = dest(agency);
    return {
      ref: t.ref,
      database: {
        query: async (sql, args) => {
          await t.database.query(sql, args);
          throw Error("timeout after commit");
        },
      },
    };
  });
  assert.equal(lost, "destination_unavailable");
  assert.equal(await state(lead0), "delivery_pending");
  await central.close();
  central = new PGlite(path);
  await bump();
  await drain();
  const initial = await readAssigned(central, dest, own, lead0);
  assert.deepEqual(
    initial.map((m) => m.provider_event),
    ["late", "e0"],
  );
  assert.equal(
    (await rows(dest("alislah").database, "select * from lead_inbox.notice"))
      .length,
    1,
  );
  assert.equal(await state(lead0), "assigned");
  await denied(readAssigned(central, dest, other, lead0));
  await denied(readAssigned(central, dest, subject.srp["1"], lead0));
  const replyKey = randomUUID();
  await requestAssignedReply(
    central,
    dest,
    own,
    lead0,
    replyKey,
    "fixture reply",
  );
  await requestAssignedReply(
    central,
    dest,
    own,
    lead0,
    replyKey,
    "fixture reply",
  );
  await denied(
    requestAssignedReply(central, dest, own, lead0, replyKey, "different text"),
  );
  await denied(
    requestAssignedReply(
      central,
      dest,
      other,
      lead0,
      randomUUID(),
      "not my assignment",
    ),
  );
  assert.equal(
    (
      await rows(
        dest("alislah").database,
        "select * from lead_inbox.reply_intent",
      )
    ).length,
    1,
  );
  await denied(
    central.query(
      "update lead_routing.conversation set agency='srp',staff='2' where id=$1",
      [lead0],
    ),
  );
  await dest("alislah").database.exec(
    "update lead_inbox.staff set enabled=false where id='1'",
  );
  assert.deepEqual(await readAssigned(central, dest, own, lead0), []);
  await denied(
    requestAssignedReply(central, dest, own, lead0, randomUUID(), "revoked"),
  );
  await dest("alislah").database.exec(
    "update lead_inbox.staff set enabled=true",
  );
  console.log(
    "PASS actual signed /meta Request → PostgreSQL intake → versioned destination inbox → scoped reply intent; duplicate/conflict, out-of-order, duty expiry, target commit/ack loss, restart, identity and revocation",
  );
  await central.exec("update lead_routing.agency set receiving=false");
  assert.equal((await receipt("queued", "15550009999")).status, 200);
  const queued = (
    await one(
      central,
      "select conversation from lead_routing.event where provider_event='queued'",
    )
  ).conversation;
  assert.equal(await state(queued), "unassigned");
  await central.exec(
    "update lead_routing.agency set receiving=true where id='thawabet'",
  );
  await central.query("select lead_routing.assign_pending($1,$2)", [
    queued,
    number,
  ]);
  assert.equal(await state(queued), "delivery_pending");
  for (let attempt = 0; attempt < 5; attempt++) {
    // Exercise the target's independent binding check by deliberately supplying a different target.
    assert.equal(
      await projectNext(central, () => dest("srp")),
      "destination_rejected",
    );
    await bump();
  }
  assert.equal(await state(queued), "delivery_failed");
  assert.equal(
    (
      await one(
        central,
        "select lead_routing.retry_failed_message($1,'queued') as ok",
        [number],
      )
    ).ok,
    true,
  );
  await drain();
  assert.equal(await state(queued), "assigned");
  assert.equal(
    (await rows(dest("srp").database, "select * from lead_inbox.message"))
      .length,
    0,
  );
  console.log(
    "PASS unassigned fallback/retry, bounded retry exhaustion, wrong-target denial and audited replay to original agency",
  );
  await central.exec("update lead_routing.agency set receiving=true");
  const results = await Promise.all(
    Array.from({ length: 60 }, (_, i) =>
      receipt("load-" + i, "1555001" + String(i % 30).padStart(4, "0")),
    ),
  );
  assert.ok(results.every((r) => r.status === 200));
  await drain();
  assert.equal(
    Number(
      (await one(central, "select count(*) from lead_routing.conversation"))
        .count,
    ),
    32,
  );
  assert.equal(
    Number(
      (
        await one(
          central,
          "select count(*) from lead_routing.message where status='applied'",
        )
      ).count,
    ),
    63,
  );
  let projected = 0;
  for (const { database } of targets.values())
    projected += Number(
      (await one(database, "select count(*) from lead_inbox.message")).count,
    );
  assert.equal(projected, 63);
  assert.equal(
    Number(
      (
        await one(
          central,
          "select count(*) from lead_routing.audit where decision='assign'",
        )
      ).count,
    ),
    32,
  );
  console.log(
    "PASS 60 overlapping requests across 30 new conversations, 63 total source and destination messages, exactly 32 committed ownership decisions; PGlite serializes each database connection",
  );
  // PostgREST transport contract. Each request becomes a real SQL function invocation
  // as service_role against its own local DB. No network or deployed PostgREST is involved.
  const settings = { LEAD_ROUTING_WORKER_ENABLED: "true" };
  for (const agency of companies)
    settings["LEAD_ROUTING_" + agency.toUpperCase() + "_WORKER_KEY"] =
      randomUUID();
  settings.LEAD_ROUTING_ALISLAH_WORKER_KEY = "sb_secret_" + randomUUID();
  const rpcMirror = async (address, init) => {
    const url = new URL(address),
      agency = companies.find((k) => url.hostname === refs[k] + ".supabase.co");
    assert.ok(agency && url.protocol === "https:" && init.redirect === "error");
    const key =
      settings["LEAD_ROUTING_" + agency.toUpperCase() + "_WORKER_KEY"];
    assert.equal(init.headers.apikey, key);
    assert.equal(
      init.headers.Authorization,
      key.startsWith("sb_secret_") ? undefined : "Bearer " + key,
    );
    const action = url.pathname.split("/").at(-1),
      params = JSON.parse(init.body);
    const db =
      action === "routing_worker_receive" ? dest(agency).database : central;
    const call = async (tx) => {
      if (action === "routing_worker_claim")
        return rows(tx, "select * from public.routing_worker_claim()");
      if (action === "routing_worker_finish")
        return (
          await one(
            tx,
            "select public.routing_worker_finish($1,$2,$3,$4) as v",
            [params.p_account, params.p_event, params.p_lease, params.p_error],
          )
        ).v;
      assert.equal(action, "routing_worker_receive");
      return (
        await one(
          tx,
          "select public.routing_worker_receive($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) as v",
          [
            params.p_project,
            params.p_agency,
            params.p_account,
            params.p_id,
            params.p_staff,
            params.p_version,
            params.p_event,
            params.p_at,
            params.p_text,
            params.p_type,
          ],
        )
      ).v;
    };
    const value = await db.transaction(async (tx) => {
      await tx.exec("set local role service_role");
      return call(tx);
    });
    return Response.json(value);
  };
  assert.equal((await receipt("rpc-transport", "15550000000")).status, 200);
  await denied(runQueue({}, blockNetwork));
  await denied(
    runQueue(
      {
        ...settings,
        LEAD_ROUTING_SRP_WORKER_KEY: settings.LEAD_ROUTING_ALISLAH_WORKER_KEY,
      },
      blockNetwork,
    ),
  );
  assert.deepEqual(await runQueue(settings, rpcMirror), {
    applied: 1,
    failedAttempts: 0,
    expired: 0,
  });
  for (const role of ["anon", "authenticated"]) {
    await denied(
      central.transaction(async (tx) => {
        await tx.exec("set local role " + role);
        return tx.query("select * from public.routing_worker_claim()");
      }),
    );
    await denied(
      dest("srp").database.transaction(async (tx) => {
        await tx.exec("set local role " + role);
        return tx.query(
          "select public.routing_worker_receive(null,null,null,null,null,null,null,null,null,null)",
        );
      }),
    );
    await denied(
      dest("alislah").database.transaction(async (tx) => {
        await tx.exec("set local role " + role);
        return tx.query("select * from lead_inbox.message");
      }),
    );
  }
  console.log(
    "PASS default-off worker config, five distinct server credentials, pinned origins, service_role SQL transport, anon/authenticated worker and private inbox denial",
  );
  const org = randomUUID();
  await central.query("insert into public.app_organizations values($1,true)", [
    org,
  ]);
  await central.exec(
    "insert into public.staff_list values(1,'Staff'),(2,'Staff')",
  );
  for (const key of ["1", "2"])
    await central.query(
      "insert into public.app_memberships values($1,$2,true,now(),'management','staff_list',$3,array['portal.management'])",
      [subject.alislah[key], org, key],
    );
  const getScope = (actor, active, agency, id) =>
    central.transaction(async (tx) => {
      await tx.exec("set local role authenticated");
      await tx.query(
        "select set_config('fixture.subject',$1,true),set_config('fixture.active',$2,true)",
        [actor, active ? "yes" : "no"],
      );
      return rows(tx, "select * from public.routing_my_scope($1,$2,null)", [
        agency,
        id,
      ]);
    });
  assert.equal((await getScope(own, true, "alislah", lead0)).length, 1);
  assert.deepEqual(await getScope(own, false, "alislah", lead0), []);
  assert.deepEqual(await getScope(other, true, "alislah", lead0), []);
  assert.deepEqual(await getScope(own, true, "srp", lead0), []);
  await central.exec("update public.staff_list set role='Admin' where id=1");
  assert.deepEqual(await getScope(own, true, "alislah", lead0), []);
  await central.exec("update public.staff_list set role='Staff' where id=1");
  const staffView = (user) =>
    dest("alislah").database.transaction(async (tx) => {
      await tx.exec("set local role service_role");
      return rows(
        tx,
        "select * from public.routing_staff_visible($1,'alislah',$2::bigint[])",
        [user, [lead0]],
      );
    });
  assert.equal((await staffView(own)).length, 1);
  assert.deepEqual(await staffView(other), []);
  for (const role of ["anon", "authenticated"]) {
    await denied(
      dest("alislah").database.transaction(async (tx) => {
        await tx.exec("set local role " + role);
        return tx.query(
          "select public.routing_staff_request_reply($1,'alislah',$2,1,$3,'test')",
          [own, lead0, randomUUID()],
        );
      }),
    );
  }
  console.log(
    "PASS staff broker SQL contracts: authenticated UID, active-session and actual AL role checks, agency parameter tampering, private records, destination service-only membership recheck",
  );
  const { verifyStaffRoute } = await import("./rehearse-staff-route.mjs");
  await verifyStaffRoute(central, dest, own, other, lead0);
  await denied(central.query("update lead_routing.staff set auth_user_id=$1 where agency='alislah' and id='1'", [randomUUID()]));
  const {rehearseProvisioning,rehearseContinuity}=await import("./rehearse-provisioning.mjs");
  await rehearseProvisioning(central,dest,subject);
  await rehearseContinuity(central);
  const dump = await central.dumpDataDir("gzip");
  restored = new PGlite({ loadDataDir: dump });
  for (const sql of [
    "select * from lead_routing.conversation order by id",
    "select * from lead_routing.message order by provider_event",
    "select * from lead_routing.audit order by id",
    "select * from lead_routing.cursor order by account",
  ])
    assert.deepEqual(await rows(restored, sql), await rows(central, sql));
  console.log(
    "PASS synthetic central backup restore matched assignments, normalized messages, queue state, audit and routing cursor",
  );
} finally {
  await restored?.close();
  for (const { database } of targets.values()) await database.close();
  await central.close();
  await rm(temp, { recursive: true, force: true });
}
