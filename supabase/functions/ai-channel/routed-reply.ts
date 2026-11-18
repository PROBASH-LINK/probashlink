// Every identifier except the conversation and idempotency key is resolved server-side.
const refs: Record<string, string> = {
  alislah: "qxuxaymcsrjpzjserwzd",
  srp: "ubeopzisaiymwguqchvm",
  thawabet: "yuiwevtkskpnadgxshoz",
  mahmuda: "pkvklrqjievifymscozs",
  ayman: "xwrkcgiqbeksczvwqgux",
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Context = {
  env: (key: string) => string | undefined;
  identity: (
    id: number,
  ) => Promise<{ subject: string; agency: string; version: number } | null>;
  rpc: (name: string, data: Record<string, unknown>) => Promise<unknown>;
  readIntent: (
    ref: string,
    key: string,
    data: Record<string, unknown>,
  ) => Promise<unknown>;
  send: (recipient: string, text: string, id: string) => Promise<string>;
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
    !Object.hasOwn(refs, owner.agency) ||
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
  const keys = Object.keys(refs).map((a) =>
    ctx.env("LEAD_ROUTING_" + a.toUpperCase() + "_WORKER_KEY"),
  );
  if (
    keys.some((k) => !k || /\s/.test(k)) ||
    new Set(keys).size !== keys.length
  )
    throw Error("DESTINATION_NOT_CONFIGURED");
  const ref = refs[owner.agency],
    targetKey = ctx.env(
      "LEAD_ROUTING_" + owner.agency.toUpperCase() + "_WORKER_KEY",
    )!;
  const text = await ctx.readIntent(ref, targetKey, {
    p_ref: ref,
    p_agency: owner.agency,
    p_id: id,
    p_version: owner.version,
    p_subject: owner.subject,
    p_key: key,
  });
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
  try {
    provider = await ctx.send(attempt.recipient, text, key);
  } catch {
    /* Ambiguous outcome is held for receipt reconciliation. */
  }
  if (typeof provider !== "string" || !provider.length || provider.length > 500)
    provider = null;
  const saved = await ctx.rpc("app_routing_finish_reply", {
    p_key: key,
    p_provider: provider,
  });
  return { state: saved === true && provider ? "accepted" : "review" };
}
