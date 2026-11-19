import {
  openAuthority,
  identity,
  issueSession,
  operate,
  snapshot,
  RoutingError,
} from "@/lib/lead-routing/store.mjs";
import { requireMasterOwner } from "@/lib/security/master-owner";
import { AccessError } from "@/lib/security/access";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function handle(req) {
  const json = (body, status = 200) =>
    Response.json(body, {
      status,
      headers: {
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  const fixtures = new URL(req.url).searchParams.get("fixtures") === "1";
  const expectedHost = fixtures ? "127.0.0.1:38181" : "localhost:3000";
  if (
    fixtures &&
    (process.env.APP_ENV !== "isolated" ||
      !process.env.ROUTING_FIXTURE_DATABASE)
  )
    return json({}, 404);
  if (
    process.env.NODE_ENV !== "development" ||
    req.headers.get("host") !== expectedHost
  )
    return json({}, 404);
  let db;
  try {
    if (
      req.method === "POST" &&
      (req.headers.get("origin") !== "http://" + expectedHost ||
        !req.headers.get("content-type")?.startsWith("application/json"))
    )
      return json({}, 403);
    const embedded =
      req.headers.get("x-routing-context") === "master-dashboard";
    if (embedded && !fixtures) await requireMasterOwner(req);
    db = openAuthority(
      fixtures ? process.env.ROUTING_FIXTURE_DATABASE : undefined,
      fixtures,
    );
    const actor =
      embedded && !fixtures
        ? "Master"
        : identity(db, req.headers.get("x-routing-session"));
    if (embedded && actor !== "Master") return json({}, 403);
    if (req.method === "POST") {
      const raw = await req.text();
      if (raw.length > 2500) return json({}, 413);
      const action = JSON.parse(raw);
      if (!action || typeof action !== "object") return json({}, 400);
      if (
        (!fixtures && action.type !== "retry") ||
        !["session", "retry", "reply", "followup"].includes(action.type)
      )
        return json({}, 403);
      if (action.type === "session") {
        if (
          actor !== "Master" ||
          !snapshot(db, actor).teams.some((t) =>
            t.staff.some((p) => p.id === action.staff),
          )
        )
          return json({}, 403);
        return json({ token: issueSession(db, action.staff) });
      }
      operate(db, actor, action);
      if (action.type === "retry") operate(db, "Master", { type: "reconcile" });
    }
    return json(snapshot(db, actor));
  } catch (e) {
    return json(
      {
        error:
          e instanceof RoutingError
            ? e.message
            : e instanceof SyntaxError
              ? "Invalid JSON"
              : "Local store unavailable",
      },
      e instanceof AccessError
        ? e.status
        : e instanceof RoutingError
          ? e.status
          : e instanceof SyntaxError
            ? 400
            : 503,
    );
  } finally {
    db?.close();
  }
}
export const GET = handle;
export const POST = handle;
