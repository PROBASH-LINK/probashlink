// Local adapter for the same signed, account-bound protocol used by ai-channel/meta.
import { createHash } from "node:crypto";
import {
  parseMeta,
  validSignature,
} from "../../../supabase/functions/ai-channel/protocol.ts";
import { dispatchIncoming } from "../../../supabase/functions/ai-channel/inbound-dispatch.ts";
import { operate } from "./store.mjs";

export const account = "1316430438228100";
const key = (v) => createHash("sha256").update(v).digest("hex");

export function persistWhatsApp(db, event) {
  if (event.channel !== "whatsapp" || event.account_id !== account)
    throw Error("CHANNEL_NOT_READY");
  operate(db, "Master", {
    type: "inbound",
    phoneNumberId: account,
    campaign: "Unknown",
    event: "evt-" + key(event.event_id),
    customer: "sim-" + key(event.peer),
    message: event.text,
  });
}

async function ingest(db, raw, signature, binding, secret) {
  if (!(await validSignature(raw, signature, secret)))
    throw Error("INVALID_SIGNATURE");
  if (
    binding.account_id !== account ||
    binding.channel !== "whatsapp" ||
    !binding.enabled ||
    !binding.verified_at ||
    !binding.webhook_verified_at
  )
    throw Error("CHANNEL_NOT_READY");
  let body;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    throw Error("INVALID_ENVELOPE");
  }
  const events = parseMeta(body, [binding]);
  await dispatchIncoming(events, async (event) => persistWhatsApp(db, event));
  return events.length;
}

export async function ingestLocalEnvelope(db, raw, signature, binding, secret) {
  try {
    return await ingest(db, raw, signature, binding, secret);
  } catch (error) {
    const code = [
      "INVALID_SIGNATURE",
      "CHANNEL_NOT_READY",
      "INVALID_ENVELOPE",
    ].includes(error.message)
      ? error.message
      : "INGEST_FAILED";
    operate(db, "Master", { type: "intake-error", code });
    throw error;
  }
}
