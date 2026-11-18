import type { Incoming } from "./protocol.ts";

/** Persist every normalized message before the existing webhook acknowledges it. */
export async function dispatchIncoming(
  events: Incoming[],
  persist: (event: Incoming) => Promise<void>,
) {
  for (const event of events) await persist(event);
}

type PersistDecision = (data: Record<string, unknown>) => Promise<unknown>;

/** Enable the central dispatcher only after every serving instance supports the bridge.
 * Never fall back to legacy on errors or unknown decisions after it is installed. */
export async function routeBoundWhatsApp(
  event: Incoming,
  mode: string | undefined,
  bindings: {
    channel: string;
    account_id: string;
    enabled: boolean;
    verified_at: string;
    webhook_verified_at: string | null;
  }[],
  persist: PersistDecision,
): Promise<boolean> {
  if (
    event.channel !== "whatsapp" ||
    event.account_id !== "1316430438228100" ||
    !mode
  )
    return false;
  if (mode !== "broker-v1") throw Error("UNKNOWN_ROUTING_MODE");
  if (
    !bindings.some(
      (b) =>
        b.channel === event.channel &&
        b.account_id === event.account_id &&
        b.enabled &&
        b.verified_at &&
        b.webhook_verified_at,
    )
  )
    throw Error("CHANNEL_NOT_READY");
  const content = {
    text: event.text,
    type: event.message_type || "text",
    ...(event.media ? { media: event.media } : {}),
  };
  const decision = await persist({
    p_account: event.account_id,
    p_event: event.event_id,
    p_recipient: event.peer,
    p_at: event.event_time,
    p_content: content,
  });
  if (decision !== "legacy" && decision !== "central")
    throw Error("INVALID_ROUTING_DECISION");
  return decision === "central";
}

/** The older parser bounds its batches. Reject an oversized routed envelope before it can acknowledge a partial batch. */
export function validateBoundEnvelope(body: unknown, mode: string | undefined): boolean {
  if (!mode || !body || typeof body !== "object" || !("object" in body)
      || body.object !== "whatsapp_business_account" || !("entry" in body) || !Array.isArray(body.entry)) return false;
  let relevant = false;
  let outsideParserBounds = body.entry.length > 50;
  let messages = 0;
  let receipts = 0;
  for (const entry of body.entry) {
    if (!Array.isArray(entry?.changes)) continue;
    if (entry.changes.length > 100) outsideParserBounds = true;
    for (const change of entry.changes) {
      if (change?.field !== "messages") continue;
      const value = change.value;
      if (Array.isArray(value?.messages)) messages += value.messages.length;
      if (Array.isArray(value?.statuses)) receipts += value.statuses.length;
      if (value?.metadata?.phone_number_id !== "1316430438228100") continue;
      relevant = true;
      if (entry.id !== "1388377416316756" || value.messaging_product !== "whatsapp" || mode !== "broker-v1")
        throw Error("UNVERIFIED_ROUTING_ENVELOPE");
    }
  }
  if (relevant && (outsideParserBounds || messages > 100 || receipts > 100)) throw Error("ROUTING_BATCH_EXCEEDS_LIMIT");
  return relevant;
}
