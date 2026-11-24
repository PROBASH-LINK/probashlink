// Run on a trusted server. This worker moves committed inbound messages only.
// All origins are pinned. Neither customer data nor queue tokens appear in logs.

import {
  projectRefs,
  serviceHeaders,
  workerCredentials,
} from "./project-refs.mjs";
export { projectRefs };
const queueAccount = "1316430438228100";

async function rpc(agency, keys, action, body, transport) {
  if (!Object.hasOwn(projectRefs, agency)) throw Error("UNKNOWN_DESTINATION");
  const response = await transport(
    "https://" + projectRefs[agency] + ".supabase.co/rest/v1/rpc/" + action,
    {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      headers: serviceHeaders(keys.get(agency)),
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify(body),
    },
  );
  if (!response.ok)
    throw Error(response.status >= 500 ? "RPC_UNAVAILABLE" : "RPC_REJECTED");
  return response.json();
}

// The fixed destinations belong to the legacy inbox. Central dashboard reads can
// be rolled out independently while that inbox and its queue are still in use.
export function legacyProjectionEnabled(env) {
  return env.LEAD_ROUTING_WORKER_ENABLED === "true" &&
    env.PROBASHLINK_DATABASE_MODE !== "central" &&
    env.PROBASHLINK_COMMUNICATION_MODE !== "central";
}

// Invocation gate plus bounded batch size allow an operator to stop the pump without dropping intake.
export async function runQueue(env, transport = fetch, limit = 50) {
  if (!legacyProjectionEnabled(env))
    throw Error("WORKER_DISABLED");
  if (!Number.isInteger(limit) || limit < 1 || limit > 50)
    throw Error("INVALID_BATCH");
  const keys = workerCredentials(env),
    stats = { applied: 0, failedAttempts: 0, expired: 0 };
  for (let i = 0; i < limit; i++) {
    const claims = await rpc(
      "alislah",
      keys,
      "routing_worker_claim",
      {},
      transport,
    );
    if (!Array.isArray(claims) || claims.length > 1)
      throw Error("INVALID_CLAIM");
    if (!claims.length) break;
    const [job] = claims;
    let error = null;
    try {
      if (
        job.account_id !== queueAccount ||
        !Object.hasOwn(projectRefs, job.agency_id)
      )
        throw Error("RPC_REJECTED");
      const ref = projectRefs[job.agency_id];
      const ack = await rpc(
        job.agency_id,
        keys,
        "routing_worker_receive",
        {
          p_project: ref,
          p_agency: job.agency_id,
          p_account: job.account_id,
          p_id: job.conversation_id,
          p_staff: job.staff_id,
          p_version: job.owner_version,
          p_event: job.event_id,
          p_at: job.occurred_at,
          p_text: job.content.text,
          p_type: job.content.type,
        },
        transport,
      );
      if (
        ack?.ref !== ref ||
        ack?.agency !== job.agency_id ||
        ack?.event !== job.event_id
      )
        throw Error("RPC_REJECTED");
    } catch (e) {
      error =
        e.message === "RPC_REJECTED"
          ? "destination_rejected"
          : "destination_unavailable";
    }
    const current = await rpc(
      "alislah",
      keys,
      "routing_worker_finish",
      {
        p_account: job.account_id,
        p_event: job.event_id,
        p_lease: job.lease_token,
        p_error: error,
      },
      transport,
    );
    if (current === false) stats.expired++;
    else if (current !== true) throw Error("INVALID_CENTRAL_ACK");
    else if (error) stats.failedAttempts++;
    else stats.applied++;
  }
  return stats;
}
