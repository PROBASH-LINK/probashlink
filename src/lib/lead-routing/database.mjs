// Server-side SQL port. Callers bind SQL connections to a verified project and
// provide an authenticated subject. Do not expose this port as a public RPC.
import { createHash } from "node:crypto";

export async function persistInbound(database, event) {
  if (event.channel !== "whatsapp" || event.account_id !== "1316430438228100")
    throw Error("INVALID_CHANNEL");
  const peer = createHash("sha256").update(event.peer).digest("hex");
  const content = { text: event.text, type: event.message_type || "text" };
  if (event.media) content.media = event.media;
  if (event.routing) content.routing = event.routing;
  await database.query(
    "select lead_routing.persist_message($1,$2,$3,$4,$5::jsonb)",
    [
      event.account_id,
      event.event_id,
      peer,
      event.event_time,
      JSON.stringify(content),
    ],
  );
}

export async function projectNext(central, destinationFor) {
  const {
    rows: [job],
  } = await central.query("select * from lead_routing.claim_message()");
  if (!job) return "idle";
  let failure = null;
  try {
    const target = destinationFor(job.agency_id);
    await target.database.query(
      "select lead_inbox.receive($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
      [
        target.ref,
        job.agency_id,
        job.account_id,
        job.conversation_id,
        job.staff_id,
        job.owner_version,
        job.event_id,
        job.occurred_at,
        job.content.text,
        job.content.type,
      ],
    );
  } catch (error) {
    failure =
      error.code === "P0001"
        ? "destination_rejected"
        : "destination_unavailable";
  }
  const {
    rows: [result],
  } = await central.query(
    "select lead_routing.finish_message($1,$2,$3,$4) as current",
    [job.account_id, job.event_id, job.lease_token, failure],
  );
  if (!result.current) return "lease_expired";
  return failure || "applied";
}

async function resolveOwner(central, destinationFor, verifiedSubject, id) {
  const {
    rows: [owner],
  } = await central.query("select * from lead_routing.owner_scope($1,$2)", [
    id,
    verifiedSubject,
  ]);
  if (!owner) throw Error("ASSIGNED_STAFF_REQUIRED");
  return {
    target: destinationFor(owner.agency_id).database,
    agency: owner.agency_id,
    version: owner.owner_version,
  };
}
export async function readAssigned(
  central,
  destinationFor,
  verifiedSubject,
  id,
) {
  const { target, agency, version } = await resolveOwner(
    central,
    destinationFor,
    verifiedSubject,
    id,
  );
  return (
    await target.query("select * from lead_inbox.read_owned($1,$2,$3,$4)", [
      verifiedSubject,
      agency,
      id,
      version,
    ])
  ).rows;
}
export async function requestAssignedReply(
  central,
  destinationFor,
  verifiedSubject,
  id,
  requestId,
  text,
) {
  const { target, agency, version } = await resolveOwner(
    central,
    destinationFor,
    verifiedSubject,
    id,
  );
  await target.query("select lead_inbox.request_reply($1,$2,$3,$4,$5,$6)", [
    verifiedSubject,
    agency,
    id,
    version,
    requestId,
    text,
  ]);
}
