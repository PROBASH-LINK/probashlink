import { centralCommunication } from '../marketplace-channel/mode.ts';
// Every identifier except the conversation and idempotency key is resolved server-side.
import { routingTarget } from "./routed-target.ts";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Context = {
  env: (key: string) => string | undefined;
  identity: (
    id: number,
  ) => Promise<{ subject: string; agency: string; version: number; staff?: string; channel?: string | null } | null>;
  rpc: (name: string, data: Record<string, unknown>) => Promise<unknown>;
  readIntent: (
    ref: string,
    key: string,
    data: Record<string, unknown>,
  ) => Promise<unknown>;
  send: (recipient: string, text: string, id: string, inquiry:{id:number;agency:string;staff?:string;channel?:string|null}) => Promise<string>;
};

export async function sendRoutedReply(
  input: { id?: number; request_id?: string },
  ctx: Context,
) {
  const mode = ctx.env("PROBASHLINK_ROUTED_REPLY_MODE");
  if (mode !== "smoke" && mode !== "enabled")
    throw Error("ROUTED_SEND_DISABLED");
  const id = input.id,
    key = input.request_id;
  if (
    !Number.isSafeInteger(id) ||
    !id ||
    id < 1 ||
    typeof key !== "string" ||
    !uuid.test(key)
  )
    throw Error("INVALID_REPLY");
  const owner = await ctx.identity(id);
  if (
    !owner ||
    !uuid.test(owner.subject) ||
    (owner.channel != null && owner.channel !== "whatsapp") ||
    (owner.channel == null && owner.agency === "mahmuda" && centralCommunication(ctx.env)) ||
    !Number.isSafeInteger(owner.version)
  )
    throw Error("REPLY_DENIED");
  const smoke =
    mode === "smoke" ? ctx.env("PROBASHLINK_ROUTING_SMOKE_RECIPIENT") : null;
  if (
    mode === "smoke" &&
    (owner.subject !== ctx.env("PROBASHLINK_ROUTING_SMOKE_SUBJECT") ||
      !smoke ||
      !/^\d{5,30}$/.test(smoke))
  )
    throw Error("SMOKE_TARGET_REQUIRED");
  const intent = {
    p_agency: owner.agency,
    p_id: id,
    p_version: owner.version,
    p_subject: owner.subject,
    p_key: key,
  };
  const readIntent = () => {
    if(centralCommunication(ctx.env))
      return ctx.rpc("app_marketplace_verified_reply",intent);
    const {ref,key:targetKey}=routingTarget(owner.agency,ctx.env);
    return ctx.readIntent(ref,targetKey,{p_ref:ref,...intent});
  };
  const text = await readIntent();
  if (typeof text !== "string" || !text.trim() || text.length > 1900)
    throw Error("REPLY_DENIED");
  const attempt = await ctx.rpc("app_routing_begin_reply", {
    p_id: id,
    p_subject: owner.subject,
    p_version: owner.version,
    p_key: key,
    p_body: text,
    p_smoke_recipient: smoke,
  });
  if (typeof attempt !== "object" || attempt === null || !("state" in attempt))
    throw Error("INVALID_RESERVATION");
  if (attempt.state === "accepted") return { state: "accepted" };
  if (
    attempt.state !== "ready" ||
    !("recipient" in attempt) ||
    typeof attempt.recipient !== "string" ||
    !/^\d{5,30}$/.test(attempt.recipient)
  )
    return { state: "review" };
  let provider: string | null = null;
  let handedToSender = false;
  try {
    // Recheck both current grants after obtaining the unique send reservation.
    const current = await ctx.identity(id);
    if (!current || current.subject !== owner.subject || current.agency !== owner.agency ||
        current.version !== owner.version || current.staff !== owner.staff || current.channel !== owner.channel || await readIntent() !== text)
      throw Error("REPLY_DENIED");
    handedToSender = true;
    provider = await ctx.send(attempt.recipient, text, key,{
      id,agency:current.agency,staff:current.staff,...(current.channel ? {channel:current.channel} : {}),
    });
  } catch {
    if (!handedToSender && owner.channel === 'whatsapp' && centralCommunication(ctx.env)) {
      await ctx.rpc('app_marketplace_unsent_problem',{p_key:key,p_code:'STAFF_DISPATCH_DENIED'}).catch(()=>{});
    }
    /* A failure after handoff is held for receipt reconciliation. */
  }
  if (typeof provider !== "string" || !provider.length || provider.length > 500)
    provider = null;
  const saved = provider
    ? await ctx.rpc("app_phase4_finish_staff_reply", {
        p_route: "whatsapp", p_key: key, p_provider: provider, p_accepted_at: new Date().toISOString(),
      })
    : await ctx.rpc("app_routing_finish_reply", {p_key:key,p_provider:null});
  return { state: saved === true && provider ? "accepted" : "review" };
}
