import { runQueue } from "@/lib/lead-routing/projection-worker.mjs";
import { validCron } from "@/lib/security/secrets";
import { previewRuntime } from "@/lib/security/preview-write-policy";
import { privateHeaders } from "@/lib/security/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { ...privateHeaders, Allow: "GET" } });
  }
  if (!validCron(request, process.env.CRON_SECRET)) {
    return Response.json({ error: "UNAUTHORIZED" }, { status: 401, headers: privateHeaders });
  }
  if (
    process.env.NODE_ENV !== "production" ||
    process.env.VERCEL_ENV !== "production" ||
    process.env.LEAD_ROUTING_WORKER_ENABLED !== "true" ||
    process.env.PROBASHLINK_DATABASE_MODE === "central" ||
    process.env.ROUTING_FIXTURE_DATABASE ||
    previewRuntime(process.env)
  ) {
    return Response.json({ state: "disabled" }, { headers: privateHeaders });
  }
  try {
    // One leased event per tick. Central claim, projection and completion each have a 10-second timeout.
    const result = await runQueue(process.env, fetch, 1);
    return Response.json(result, { headers: privateHeaders });
  } catch {
    return Response.json({ error: "ROUTING_WORKER_UNAVAILABLE" }, { status: 503, headers: privateHeaders });
  }
}
