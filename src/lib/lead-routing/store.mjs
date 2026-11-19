import { randomBytes, createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
const hour = 3600000;
import { companies } from "../companies/catalog.ts";
const agencies = Object.keys(companies);
// Fixture identifiers and ordering exist only in isolated test databases.
const fixtureOrder = ["alislah", "srp", "thawabet", "mahmuda", "ayman"];
const initials = ["A", "S", "T", "M", "Y"];
const campaigns = ["Recruitment", "Travel"];
export class RoutingError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function requireThat(ok, message, status) {
  if (!ok) throw new RoutingError(message, status);
}
function fixtures(now, isolated) {
  const order = isolated
    ? fixtureOrder.filter((id) => Object.hasOwn(companies, id))
    : agencies;
  const teams = order.map((id, i) => ({
    id,
    receiving: isolated,
    connected: isolated,
    authorized: isolated,
    lastStaff: null,
    staff: (isolated ? [1, 2, 3] : []).map((n) => ({
      id: initials[i] + n,
      agency: id,
      role: "Staff",
      active: true,
      membership: true,
      authenticated: true,
      permission: true,
      suspended: false,
      leave: false,
      ads: true,
      dutyUntil: now + 8 * hour,
      capacity: 25,
      lastAt: null,
    })),
  }));
  return {
    teams,
    rules: { Recruitment: order.slice(0, 3), Travel: order.slice(3) },
    cursors: {},
    settings: {
      timeout: 30,
      hoursStart: 0,
      hoursEnd: 24,
      unknown: "Review",
    },
    leads: [],
    events: {},
    activity: [],
    errors: [],
    notices: [],
  };
}
export function openAuthority(path, isolated = Boolean(path)) {
  if (!path) {
    const dir = join(
      homedir(),
      "Library",
      "Application Support",
      "ProbashLink",
      "lead-routing",
    );
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    path = join(
      dir,
      isolated ? "acceptance-v1.sqlite" : "local-authority-v1.sqlite",
    );
  }
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY CHECK(id=1), body TEXT NOT NULL); CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY, actor TEXT NOT NULL, expires INTEGER NOT NULL)",
  );
  db.prepare("INSERT OR IGNORE INTO workspace VALUES(1,?)").run(
    JSON.stringify(fixtures(Date.now(), isolated)),
  );
  return db;
}
const digest = (token) => createHash("sha256").update(token).digest("hex");
export function issueSession(db, actor, now = Date.now()) {
  const token = randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions VALUES(?,?,?)").run(
    digest(token),
    actor,
    now + 8 * hour,
  );
  return token;
}
export function identity(db, token) {
  const row = db
    .prepare("SELECT actor FROM sessions WHERE digest=? AND expires>?")
    .get(digest(token || ""), Date.now());
  requireThat(row, "An authorized inbox session is required.", 401);
  return row.actor;
}
function load(db) {
  return JSON.parse(
    db.prepare("SELECT body FROM workspace WHERE id=1").get().body,
  );
}
const members = (s) => s.teams.flatMap((t) => t.staff);
const ownerLoad = (s, id) =>
  s.leads.filter((l) => l.owner === id && !l.closed).length;
function employeeAccess(p) {
  return (
    p?.active === true &&
    p.authenticated === true &&
    p.membership === true &&
    p.permission === true &&
    p.suspended === false
  );
}
function identifiedStaff(s, id) {
  if (id === "Master") return null;
  const matches = members(s).filter((p) => p.id === id);
  if (matches.length !== 1) return null;
  const person = matches[0];
  return s.teams.some((t) => t.id === person.agency && t.staff.includes(person))
    ? person
    : null;
}
function available(s, p, now) {
  return (
    identifiedStaff(s, p.id) === p &&
    employeeAccess(p) &&
    p.role === "Staff" &&
    p.ads &&
    !p.leave &&
    p.dutyUntil > now &&
    ownerLoad(s, p.id) < p.capacity
  );
}
function rotation(items, last, key) {
  const index = items.findIndex((x) => key(x) === last) + 1;
  return items.slice(index).concat(items.slice(0, index));
}
function record(s, lead, now, method, status, actor, detail = "") {
  s.activity.push({
    lead: lead.id,
    agency: lead.agency,
    owner: lead.owner,
    at: now,
    method,
    status,
    actor,
    detail,
  });
}
function assign(s, lead, team, person, now, method, actor, detail) {
  requireThat(
    !lead.agency && !lead.owner,
    "Existing ownership is permanent",
    409,
  );
  lead.version = (lead.version || 0) + 1;
  s.outbox ??= [];
  s.outbox.push({
    lead: lead.id,
    version: lead.version,
    agency: team.id,
    owner: person.id,
    state: "pending",
  });
  lead.agency = team.id;
  lead.owner = person.id;
  lead.assigned = now;
  lead.reason = "";
  person.lastAt = now;
  s.notices.push({
    lead: lead.id,
    owner: person.id,
    at: now,
    kind: "Assignment",
  });
  record(s, lead, now, method, "Assigned", actor, detail);
}
function route(s, lead, now, actor) {
  const pool = lead.phoneNumberId
    ? "WhatsApp"
    : campaigns.includes(lead.campaign)
      ? lead.campaign
      : s.settings.unknown;
  const order = lead.phoneNumberId
    ? s.teams.map((team) => team.id)
    : s.rules[pool] || [];
  const localHour = (new Date(now).getUTCHours() + 6) % 24;
  const skips = [];
  if (localHour < s.settings.hoursStart || localHour >= s.settings.hoursEnd)
    skips.push("Outside working hours");
  else
    for (const id of rotation(order, s.cursors[pool], (x) => x)) {
      const team = s.teams.find((t) => t.id === id);
      if (!team.receiving || !team.connected || !team.authorized) {
        skips.push(id + " unavailable");
        continue;
      }
      const candidates = rotation(team.staff, team.lastStaff, (p) => p.id);
      const person = candidates.find(
        (p) => p.agency === team.id && available(s, p, now),
      );
      if (!person) {
        skips.push(id + " has no eligible staff");
        continue;
      }
      for (const skipped of candidates.slice(0, candidates.indexOf(person)))
        skips.push(skipped.id + " ineligible");
      s.cursors[pool] = id;
      team.lastStaff = person.id;
      assign(
        s,
        lead,
        team,
        person,
        now,
        "Two-level rotation",
        actor,
        skips.join(" · "),
      );
      return;
    }
  lead.reason = skips.join(" · ") || "Campaign has no eligible agency mapping";
  record(s, lead, now, "Two-level rotation", "Review", actor, lead.reason);
}
const centralNumberId = "1316430438228100";
function demoValue(value, pattern) {
  return typeof value === "string" && pattern.test(value);
}
function apply(s, actor, a, now) {
  const master = actor === "Master";
  const employee = identifiedStaff(s, actor);
  requireThat(master || employeeAccess(employee), "Access denied", 403);
  const lead = s.leads.find((l) => l.id === a.lead);
  if (a.type === "duty") {
    const p = members(s).find((p) => p.id === a.staff);
    requireThat(p && (master || p.id === actor), "Access denied", 403);
    requireThat(typeof a.on === "boolean", "Invalid duty state");
    p.dutyUntil = a.on ? now + 8 * hour : 0;
    return;
  }
  if (a.type === "reply" || a.type === "followup") {
    requireThat(
      lead &&
        lead.owner === actor &&
        (!lead.phoneNumberId || a.version === lead.version) &&
        employeeAccess(employee) &&
        employee.role === "Staff" &&
        s.teams.some(
          (t) => t.id === employee.agency && t.authorized && t.connected,
        ) &&
        lead.agency === employee.agency,
      "Assigned staff required",
      403,
    );
    if (a.type === "followup") {
      lead.followup = !lead.followup;
      return;
    }
    requireThat(
      typeof a.text === "string" && a.text.trim() && a.text.length <= 500,
      "Enter a simulated reply (1–500 characters)",
    );
    requireThat(
      typeof a.requestId === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          a.requestId,
        ),
      "Valid reply request ID required",
    );
    const previous = lead.messages.find(
      (message) => message.from === actor && message.requestId === a.requestId,
    );
    if (previous) {
      requireThat(
        previous.text === a.text.trim(),
        "Reply conflicts with previous request",
        409,
      );
      return;
    }
    lead.messages.push({
      at: now,
      from: actor,
      text: a.text.trim(),
      requestId: a.requestId,
    });
    lead.firstReply ??= now;
    return;
  }
  requireThat(master, "Master required", 403);
  if (a.type === "intake-error") {
    requireThat(
      [
        "INVALID_SIGNATURE",
        "CHANNEL_NOT_READY",
        "INVALID_ENVELOPE",
        "INGEST_FAILED",
      ].includes(a.code),
      "Invalid error",
    );
    s.errors.push({ code: a.code, at: now });
    return;
  }
  if (a.type === "reconcile") {
    // Local agency projection. A remote projector must apply the same version fence.
    s.agencyInboxes ??= {};
    for (const entry of s.outbox || []) {
      if (entry.state !== "pending") continue;
      if (
        !s.teams.some(
          (t) => t.id === entry.agency && t.connected && t.authorized,
        )
      )
        continue;
      const inbox = (s.agencyInboxes[entry.agency] ??= {});
      if ((inbox[entry.lead]?.version || 0) < entry.version)
        inbox[entry.lead] = { owner: entry.owner, version: entry.version };
      entry.state = "applied";
    }
    return;
  }
  if (a.type === "inbound") {
    requireThat(
      demoValue(a.event, /^evt-[a-zA-Z0-9-]{1,64}$/) &&
        demoValue(a.customer, /^sim-[a-zA-Z0-9-]{1,64}$/),
      "Invalid synthetic event",
    );
    requireThat(
      [...campaigns, "Unknown"].includes(a.campaign),
      "Invalid campaign",
    );
    const phoneNumberId = a.phoneNumberId ?? null;
    requireThat(
      phoneNumberId === null || phoneNumberId === centralNumberId,
      "Unknown WhatsApp number",
    );
    if (s.events[a.event]) {
      requireThat(
        (s.events[a.event].phoneNumberId ?? null) === phoneNumberId &&
          s.events[a.event].customer === a.customer &&
          s.events[a.event].campaign === a.campaign,
        "Event conflicts with original input",
        409,
      );
      return;
    }
    const existing = s.leads.find(
      (l) =>
        l.customer === a.customer &&
        (l.phoneNumberId ?? null) === phoneNumberId &&
        !l.closed,
    );
    const item = existing || {
      id: "PL-" + String(s.leads.length + 1).padStart(4, "0"),
      phoneNumberId,
      customer: a.customer,
      campaign: a.campaign,
      created: now,
      agency: null,
      owner: null,
      assigned: null,
      firstReply: null,
      followup: false,
      messages: [],
    };
    item.messages.push({
      at: now,
      from: "Customer",
      text:
        a.message ??
        (existing
          ? "I have a follow-up question."
          : "I would like to know more about this opportunity."),
    });
    if (!existing) {
      s.leads.push(item);
      route(s, item, now, actor);
    }
    s.events[a.event] = {
      phoneNumberId,
      customer: a.customer,
      campaign: a.campaign,
      lead: item.id,
    };
    return;
  }
  if (a.type === "retry") {
    requireThat(lead && !lead.owner, "Only review leads can be retried");
    route(s, lead, now, actor);
    return;
  }
  if (a.type === "handover")
    throw new RoutingError("Existing ownership is permanent", 403);
  if (a.type === "agency" || a.type === "ads") {
    const target =
      a.type === "agency"
        ? s.teams.find((t) => t.id === a.agency)
        : members(s).find((p) => p.id === a.staff);
    requireThat(
      target && typeof a.on === "boolean",
      "Invalid receiving control",
    );
    target[a.type === "agency" ? "receiving" : "ads"] = a.on;
    return;
  }
  if (a.type === "move-staff") {
    const team = s.teams.find((t) => t.id === a.agency);
    const position = team?.staff.findIndex((p) => p.id === a.staff);
    requireThat(team && position > 0, "Staff position has changed", 409);
    const person = team.staff.splice(position, 1)[0];
    team.staff.splice(position - 1, 0, person);
    return;
  }
  if (a.type === "rules") {
    requireThat(
      campaigns.includes(a.campaign) &&
        Array.isArray(a.order) &&
        a.order.every((x) => agencies.includes(x)) &&
        new Set(a.order).size === a.order.length,
      "Invalid agency order",
    );
    s.rules[a.campaign] = a.order;
    return;
  }
  if (a.type === "settings") {
    const { timeout, hoursStart, hoursEnd, unknown } = a;
    requireThat(
      Number.isInteger(timeout) &&
        timeout >= 1 &&
        timeout <= 1440 &&
        Number.isInteger(hoursStart) &&
        Number.isInteger(hoursEnd) &&
        hoursStart >= 0 &&
        hoursStart < hoursEnd &&
        hoursEnd <= 24 &&
        ["Review", ...campaigns].includes(unknown),
      "Invalid settings",
    );
    s.settings = { timeout, hoursStart, hoursEnd, unknown };
    return;
  }
  throw new RoutingError("Unknown action");
}
export function operate(db, actor, action, now = Date.now()) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const s = load(db);
    apply(s, actor, action, now);
    db.prepare("UPDATE workspace SET body=? WHERE id=1").run(JSON.stringify(s));
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
export function snapshot(db, actor, now = Date.now()) {
  const s = load(db),
    master = actor === "Master";
  const p = identifiedStaff(s, actor);
  requireThat(master || employeeAccess(p), "Access denied", 403);
  const team = s.teams.find((t) => t.id === p?.agency);
  const leads = s.leads
    .filter(
      (l) =>
        master ||
        (l.owner === actor &&
          l.agency === p.agency &&
          p.role === "Staff" &&
          team?.authorized &&
          team.connected),
    )
    .map((l) => ({
      ...l,
      syncPending: Boolean(
        l.owner &&
          (s.outbox || []).some(
            (e) =>
              e.lead === l.id &&
              e.version === l.version &&
              e.state === "pending",
          ),
      ),
      overdue:
        !l.firstReply &&
        l.assigned !== null &&
        now - l.assigned >= s.settings.timeout * 60000,
    }))
    .reverse();
  const teams = s.teams
    .filter((t) => master || t.id === p.agency)
    .map((t) => ({
      ...t,
      staff: t.staff
        .filter((m) => master || m.id === actor)
        .map((m) => ({
          ...m,
          eligible: m.agency === t.id && available(s, m, now),
          load: ownerLoad(s, m.id),
          onDuty: m.dutyUntil > now,
        })),
    }));
  const activity = s.activity
    .filter(
      (e) =>
        master || (e.owner === actor && leads.some((l) => l.id === e.lead)),
    )
    .map((e) => (master ? e : { ...e, detail: "" }))
    .reverse();
  return {
    actor,
    observedAt: now,
    teams,
    leads,
    activity,
    errors: master ? s.errors || [] : [],
    pendingSync: master
      ? (s.outbox || []).filter((e) => e.state === "pending").length
      : undefined,
    notices: s.notices.filter(
      (n) =>
        master || (n.owner === actor && leads.some((l) => l.id === n.lead)),
    ),
    rules: master ? s.rules : {},
    cursors: master ? s.cursors : {},
    settings: master ? s.settings : null,
  };
}
