import test from "node:test";
import assert from "node:assert/strict";
import { Worker } from "node:worker_threads";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  openAuthority,
  operate,
  snapshot,
  issueSession,
  identity,
} from "../../src/lib/lead-routing/store.mjs";

const master = "Master";
const inbound = (n, campaign = "Recruitment") => ({
  type: "inbound",
  customer: "sim-" + n,
  event: "evt-" + n,
  campaign,
});
const read = (db) => snapshot(db, master);
function fixture(t) {
  const db = openAuthority(":memory:");
  t.after(() => db.close());
  return db;
}
test("campaign and agency-specific cursors rotate once per new assignable conversation", (t) => {
  const db = fixture(t);
  for (let n = 1; n <= 10; n++) operate(db, master, inbound(n));
  assert.deepEqual(
    read(db)
      .leads.reverse()
      .map((l) => l.owner),
    ["A1", "S1", "T1", "A2", "S2", "T2", "A3", "S3", "T3", "A1"],
  );
  operate(db, master, inbound(11, "Travel"));
  assert.equal(read(db).leads[0].owner, "M1");
  assert.equal(read(db).notices.length, 11);
});
test("OFF agencies, ADS OFF, expired duty, exhausted pool and review retry", (t) => {
  const db = fixture(t),
    now = Date.now();
  operate(db, master, { type: "agency", agency: "alislah", on: false });
  operate(db, master, { type: "ads", staff: "S1", on: false });
  operate(db, master, inbound(1));
  assert.equal(read(db).leads[0].owner, "S2");
  operate(db, master, inbound(2), now + 9 * 3600000);
  assert.equal(read(db).leads[0].owner, null);
  assert.equal(read(db).activity[0].status, "Review");
  operate(db, "T3", { type: "duty", staff: "T3", on: true }, now + 9 * 3600000);
  operate(db, master, { type: "retry", lead: "PL-0002" }, now + 9 * 3600000);
  assert.equal(read(db).leads[0].owner, "T3");
});
test("message replay, conflict and repeat customer keep ownership", (t) => {
  const db = fixture(t);
  operate(db, master, inbound(1));
  operate(db, master, inbound(1));
  assert.throws(
    () => operate(db, master, { ...inbound(1), customer: "sim-other" }),
    /conflicts/,
  );
  operate(db, master, { ...inbound(1), event: "evt-second" });
  const s = read(db);
  assert.equal(s.leads.length, 1);
  assert.equal(s.leads[0].messages.length, 2);
  assert.equal(s.activity.length, 1);
  assert.equal(s.notices.length, 1);
});
test("isolated role sessions, exclusive replies and permanent ownership", (t) => {
  const db = fixture(t);
  operate(db, master, inbound(1));
  const token = issueSession(db, "A1");
  assert.equal(identity(db, token), "A1");
  assert.throws(() => identity(db, "Master"));
  assert.deepEqual(snapshot(db, "S1").leads, []);
  assert.deepEqual(snapshot(db, "A2").leads, []);
  const reply = {
    type: "reply",
    lead: "PL-0001",
    requestId: crypto.randomUUID(),
    text: "Synthetic reply",
  };
  assert.throws(() => operate(db, master, reply));
  assert.throws(() => operate(db, "S1", reply));
  operate(db, "A1", reply);
  const change = {
    type: "handover",
    lead: "PL-0001",
    previous: "A1",
    staff: "S1",
  };
  assert.throws(() => operate(db, "A1", change));
  assert.throws(() => operate(db, master, change), /permanent/);
  operate(db, "A1", reply);
  assert.deepEqual(snapshot(db, "S1").leads, []);
  assert.deepEqual(
    read(db).activity.map((e) => e.owner),
    ["A1"],
  );
});
test("unknown attribution, configurable mapping, timeout and working hours", (t) => {
  const db = fixture(t),
    a = inbound(1, "Unknown");
  operate(db, master, a);
  assert.equal(read(db).leads[0].owner, null);
  operate(db, master, {
    type: "settings",
    ...read(db).settings,
    unknown: "Travel",
  });
  operate(db, master, {
    type: "rules",
    campaign: "Travel",
    order: ["ayman", "mahmuda"],
  });
  operate(db, master, { type: "retry", lead: "PL-0001" });
  assert.equal(read(db).leads[0].owner, "Y1");
  assert.equal(read(db).leads[0].campaign, "Unknown");
  assert.equal(
    snapshot(db, master, Date.now() + 3600000).leads[0].overdue,
    true,
  );
  operate(db, master, {
    type: "settings",
    ...read(db).settings,
    hoursStart: 9,
    hoursEnd: 17,
  });
  operate(db, master, inbound(2), Date.UTC(2026, 10, 18, 14));
  assert.match(read(db).leads[0].reason, /hours/);
});
test("independent SQLite connections serialize simultaneous events and survive reopen", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pl-rotation-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "race.sqlite");
  openAuthority(path).close();
  const moduleUrl = new URL(
    "../../src/lib/lead-routing/store.mjs",
    import.meta.url,
  ).href;
  const run = (action) =>
    new Promise((resolve, reject) => {
      const source =
        "const {workerData}=require('node:worker_threads');import(workerData.moduleUrl).then(m=>{const db=m.openAuthority(workerData.path);m.operate(db,'Master',workerData.action);db.close()});";
      const w = new Worker(source, {
        eval: true,
        workerData: { action, path, moduleUrl },
      });
      w.once("error", reject);
      w.once("exit", (code) =>
        code ? reject(Error("Worker exit " + code)) : resolve(),
      );
    });
  await Promise.all([run(inbound(1)), run(inbound(2)), run(inbound(1))]);
  const db = openAuthority(path);
  try {
    assert.deepEqual(
      read(db)
        .activity.reverse()
        .map((e) => e.owner),
      ["A1", "S1"],
    );
    assert.equal(read(db).leads.length, 2);
    assert.equal(read(db).notices.length, 2);
  } finally {
    db.close();
  }
});
test("failed persistence rolls back cursor, notification, event and owner", (t) => {
  const db = fixture(t);
  db.exec(
    "CREATE TRIGGER disk_failure BEFORE UPDATE ON workspace BEGIN SELECT RAISE(ABORT,'store failure'); END",
  );
  assert.throws(() => operate(db, master, inbound(1)), /store failure/);
  assert.equal(read(db).leads.length, 0);
  db.exec("DROP TRIGGER disk_failure");
  operate(db, master, inbound(1));
  assert.equal(read(db).leads[0].owner, "A1");
});
test("membership, permission, connection, suspension, leave and capacity fail closed", (t) => {
  const db = fixture(t);
  const state = JSON.parse(db.prepare("SELECT body FROM workspace").get().body);
  const [al, srp, th] = state.teams;
  al.staff[0].membership = false;
  al.staff[1].agency = "srp";
  al.staff[2].permission = false;
  srp.staff[0].suspended = true;
  srp.staff[1].leave = true;
  srp.staff[2].capacity = 0;
  th.connected = false;
  db.prepare("UPDATE workspace SET body=?").run(JSON.stringify(state));
  operate(db, master, inbound(1));
  assert.equal(read(db).leads[0].owner, null);
  assert.match(read(db).activity[0].detail, /no eligible staff/);
  assert.throws(() => snapshot(db, "A1"));
});
test("signed central messages assign exactly one registry agency and staff; reconcile and replays are idempotent", async (t) => {
  const { deliver } = await import("../../scripts/lead-routing/acceptance.mjs");
  const db = fixture(t);
  for (const agency of ["mahmuda", "ayman"])
    operate(db, master, { type: "agency", agency, on: false });
  await assert.rejects(
    deliver(db, 1, "15550000001", true),
    /INVALID_SIGNATURE/,
  );
  assert.equal(read(db).errors[0].code, "INVALID_SIGNATURE");
  for (let i = 1; i <= 4; i++) await deliver(db, i, "1555000000" + i);
  await deliver(db, 1, "15550000001");
  await deliver(db, 5, "15550000001");
  assert.deepEqual(
    read(db)
      .leads.reverse()
      .map((l) => [l.agency, l.owner]),
    [
      ["alislah", "A1"],
      ["srp", "S1"],
      ["thawabet", "T1"],
      ["alislah", "A2"],
    ],
  );
  assert.equal(read(db).notices.length, 4);
  assert.equal(snapshot(db, "A1").leads[0].messages.length, 2);
  assert.equal(snapshot(db, "A3").leads.length, 0);
  const lead = read(db).leads.at(-1),
    change = {
      type: "handover",
      lead: lead.id,
      previous: "A1",
      version: 1,
      staff: "T3",
    };
  assert.throws(() => operate(db, master, change), /permanent/);
  const reply = {
    type: "reply",
    lead: lead.id,
    version: lead.version,
    requestId: crypto.randomUUID(),
    text: "local",
  };
  assert.throws(() => operate(db, "T3", reply));
  assert.throws(() =>
    operate(db, "A1", { ...reply, version: lead.version + 1 }),
  );
  operate(db, "A1", reply);
  operate(db, "A1", reply);
  assert.throws(
    () => operate(db, "A1", { ...reply, text: "different" }),
    /conflicts/,
  );
  assert.equal(
    snapshot(db, "A1").leads[0].messages.filter((m) => m.from === "A1").length,
    1,
  );
  assert.equal(snapshot(db, "A1").leads.length, 1);
  operate(db, master, { type: "reconcile" });
  operate(db, master, { type: "reconcile" });
  const s = JSON.parse(db.prepare("SELECT body FROM workspace").get().body);
  assert.equal(s.agencyInboxes.alislah[lead.id].owner, "A1");
  assert.equal(s.agencyInboxes.thawabet[lead.id], undefined);
  assert.equal(read(db).pendingSync, 0);
});
test("review migration allocates atomically with tenant-qualified staff keys and private defaults", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { readFile } = await import("node:fs/promises");
  const pg = new PGlite();
  try {
    await pg.exec(
      await readFile(
        new URL(
          "../../supabase/migrations/202611180002_lead_routing_authority.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await pg.exec(`insert into lead_routing.agency values ('x',1,true,true,now()+interval '1 hour',null),('y',2,true,true,now()+interval '1 hour',null);
      insert into lead_routing.staff values ('x','1',1,gen_random_uuid(),now()+interval '1 hour',true,true,now()+interval '1 hour'),('y','1',1,gen_random_uuid(),now()+interval '1 hour',true,true,now()+interval '1 hour');`);
    const ingest = (e, p) =>
      pg.query("select lead_routing.ingest('1316430438228100',$1,$2)", [e, p]);
    await ingest("first", "a");
    await ingest("second", "b");
    await ingest("first", "a");
    await ingest("third", "a");
    await assert.rejects(ingest("first", "b"), /Conflicting/);
    assert.deepEqual(
      (
        await pg.query(
          "select agency,staff from lead_routing.conversation order by id",
        )
      ).rows,
      [
        { agency: "x", staff: "1" },
        { agency: "y", staff: "1" },
      ],
    );
    assert.equal(
      (await pg.query("select * from lead_routing.outbox")).rows.length,
      2,
    );
    await pg.exec("create role local_staff; set role local_staff");
    await assert.rejects(
      pg.query("select * from lead_routing.conversation"),
      /permission denied/,
    );
  } finally {
    await pg.close();
  }
});
test("central intake uses fallback, explicit review and durable retry under duty and ADS changes", async (t) => {
  const { deliver } = await import("../../scripts/lead-routing/acceptance.mjs");
  const db = fixture(t);
  // Remove all receiving teams except one with three staff whose shifts have ended.
  for (const team of read(db).teams) {
    if (team.id !== "thawabet")
      operate(db, master, { type: "agency", agency: team.id, on: false });
    else
      for (const p of team.staff)
        operate(db, master, { type: "duty", staff: p.id, on: false });
  }
  await deliver(db, "review", "15550002999");
  const [lead] = read(db).leads;
  assert.equal(lead.owner, null);
  assert.equal(lead.agency, null);
  assert.equal(read(db).notices.length, 0);
  operate(db, master, { type: "duty", staff: "T1", on: true });
  operate(db, master, { type: "ads", staff: "T1", on: false });
  operate(db, master, { type: "duty", staff: "T2", on: true });
  operate(db, master, { type: "retry", lead: lead.id });
  assert.equal(read(db).leads[0].owner, "T2");
  assert.throws(() => operate(db, master, { type: "retry", lead: lead.id }));
  assert.equal(read(db).notices.length, 1);
});

test("inactive or ambiguous staff identity cannot receive or access an assignment", (t) => {
  const db = fixture(t);
  const state = JSON.parse(db.prepare("SELECT body FROM workspace").get().body);
  state.teams[0].staff[0].active = false;
  state.teams[1].staff[0].id = "A2";
  db.prepare("UPDATE workspace SET body=?").run(JSON.stringify(state));
  operate(db, master, inbound(1));
  assert.equal(read(db).leads[0].owner, "A3");
  for (const id of ["A1", "A2"])
    assert.throws(() => snapshot(db, id), /Access denied/);
});
