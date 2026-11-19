import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  readyGraph,
  pathImpact,
  artifactDrift,
  catalogDrift,
  inventory,
} from "../../scripts/company-business-schema/impact.mjs";
const hash = (v) => createHash("sha256").update(v).digest("hex");
const refs = {
  alislah: "qxuxaymcsrjpzjserwzd",
  mahmuda: "pkvklrqjievifymscozs",
};
function fixture(run) {
  const root = mkdtempSync(join(tmpdir(), "pl-dev-impact-"));
  const put = (p, s) => {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), s);
  };
  const base = {
    refs,
    entries: {},
    historicalModuleHints: {},
    roleActionTestCases: {},
    sourceTables: {
      "mahmuda_private.orders": {
        foreignTables: ["auth.users"],
        sourceTriggers: [],
      },
    },
    sourceRoutines: { "order_summary(uuid)": "local" },
    coreCatalog: { mahmuda: {} },
    localManifestSql: {},
    hostedReceiptSql: {},
  };
  try {
    return run({ root, put, base });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
test("visual-only edits on intrinsic elements request no DB migration, data actions in the same component still require review", () =>
  fixture(({ root, put, base }) => {
    const path = "src/components/Account.tsx";
    const previous =
      'export const View=()=> <div className="old">Account</div>;';
    put(path, previous.replace('"old"', '"new"'));
    put("src/app/globals.css", "main{display:block}");
    const graph = readyGraph(root, base);
    assert.equal(
      pathImpact(graph, path, previous).scope.mode,
      "static layout attribute change",
    );
    assert.equal(
      pathImpact(graph, "src/app/globals.css").scope.migration,
      "none",
    );
    put(
      path,
      'export const View=()=> <div onClick={()=>db.rpc("order_summary")} className="new">Account</div>',
    );
    const changed = pathImpact(readyGraph(root, base), path, previous);
    assert.notEqual(changed.scope.mode, "static layout attribute change");
    assert.deepEqual(changed.direct.rpc, ["order_summary"]);
  }));
test("tracks imported and fetched API, mixed Central auth and tenant context, dynamic call candidates, role tests without automatic application", () =>
  fixture(({ root, put, base }) => {
    const route = "src/app/api/companies/[company]/summary/route.ts",
      page = "src/app/workspace/page.tsx";
    put(
      route,
      `import {get} from '@/lib/operations'; export const GET=(req)=>{requireCompanyAccess();return get(req);};`,
    );
    put(
      "src/lib/operations.ts",
      `export function get(req){const c=companyBusinessData(req);let action='order_summary';if(req.test)action='other_summary';return c.rpc(action);}`,
    );
    put(page, 'export const Page=()=>fetch("/api/companies/mahmuda/summary");');
    put(
      "src/app/api/cron/report/route.ts",
      'export const GET=()=>fetch("/api/companies/mahmuda/summary");',
    );
    put(
      "vercel.json",
      JSON.stringify({
        crons: [{ path: "/api/cron/report", schedule: "* * * * *" }],
      }),
    );
    base.roleActionTestCases[route] = {
      finance: { Staff: { read: ["mahmuda"] } },
    };
    const g = readyGraph(root, base),
      row = pathImpact(g, route);
    assert.equal(row.projectImpact.centralControlObserved, true);
    assert.deepEqual(row.projectImpact.automaticApply, []);
    assert.ok(row.technical.possibleRpc.includes("order_summary"));
    assert.ok(row.review.includes("dynamic RPC name"));
    assert.ok(row.affectedEntrypoints.includes(page));
    assert.ok(
      row.projectGates.mahmuda.authenticatedRoleAction.includes("independent"),
    );
    assert.equal(
      pathImpact(g, "src/app/api/cron/report/route.ts").scheduled,
      true,
    );
  }));
test("SQL assignment, shared migration/legacy schema, guard review, public/webhook/edge and Storage surfaces remain distinct", () =>
  fixture(({ root, put, base }) => {
    const own = "supabase/destination-migrations/mahmuda/020_company.sql",
      central = "supabase/migrations/021_legacy.sql",
      unknown = "supabase/destination-migrations/022_shared.sql";
    put(
      own,
      `SELECT 1 FROM lead_inbox.installation WHERE project_ref='${refs.mahmuda}';CREATE FUNCTION public.order_summary(uuid) RETURNS int AS $$select 1$$ LANGUAGE sql;`,
    );
    put(central, "ALTER TABLE mahmuda_private.orders ADD COLUMN note text");
    put(unknown, "select 1");
    put(
      "src/app/api/webhook/route.ts",
      'export const POST=()=>client.rpc("order_summary");',
    );
    put(
      "supabase/functions/worker/index.ts",
      'export const serve=()=>client.storage.from("proofs");',
    );
    put("public/chat.js", 'fetch("/api/webhook");');
    put("public/chat.html", '<script src="/chat.js"></script>');
    const g = readyGraph(root, base),
      row = pathImpact(g, own);
    assert.deepEqual(row.scope.projects, ["mahmuda"]);
    assert.ok(
      row.possibleSqlConsumers.includes("src/app/api/webhook/route.ts"),
    );
    assert.ok(row.possibleSqlConsumers.includes("public/chat.js"));
    assert.ok(
      pathImpact(
        g,
        "src/app/api/webhook/route.ts",
      ).affectedEntrypoints.includes("public/chat.js"),
    );
    assert.deepEqual(pathImpact(g, central).scope.projects, ["alislah"]);
    assert.deepEqual(pathImpact(g, unknown).scope.projects, []);
    assert.equal(
      pathImpact(g, "public/chat.html").surface,
      "public website source",
    );
    assert.deepEqual(
      pathImpact(g, "supabase/functions/worker/index.ts").direct.buckets,
      ["proofs"],
    );
    assert.ok(inventory(g).some((x) => x.surface === "webhook or callback"));
    assert.throws(() => pathImpact(g, "../secrets"));
  }));
test("detects modified applied SQL, missing or changed relation, added objects, and cross-project captures", () =>
  fixture(({ root, put, base }) => {
    for (const n of [
      "module-structure-manifest.json",
      "connection-install-manifest.json",
    ])
      put("supabase/destination-migrations/" + n, '{"projects":{}}');
    const path = "supabase/destination-migrations/mahmuda/999_change.sql";
    put(path, "select 1");
    base.hostedReceiptSql[path] = hash("select 1");
    assert.deepEqual(artifactDrift(root, base).differences, []);
    put(path, "select 2");
    assert.equal(artifactDrift(root, base).differences.length, 1);
    put(
      "verified-projects.json",
      JSON.stringify([{ company: "mahmuda", ref: refs.mahmuda }]),
    );
    const row = {
      definition: { rls: true },
      kind: "r",
      object_name: "orders",
      schema_name: "mahmuda_private",
    };
    base.coreCatalog.mahmuda = {
      "mahmuda_private.orders": hash(JSON.stringify(row)),
    };
    put("mahmuda-tables-post.json", JSON.stringify([row]));
    assert.equal(
      catalogDrift(base, root).mahmuda.state,
      "matches recorded core structure",
    );
    row.definition.rls = false;
    put("mahmuda-tables-post.json", JSON.stringify([row]));
    assert.deepEqual(catalogDrift(base, root).mahmuda.changed, [
      "mahmuda_private.orders",
    ]);
    put(
      "mahmuda-tables-post.json",
      JSON.stringify([{ ...row, object_name: "extra" }]),
    );
    const diff = catalogDrift(base, root).mahmuda;
    assert.deepEqual(diff.missing, ["mahmuda_private.orders"]);
    assert.deepEqual(diff.added, ["mahmuda_private.extra"]);
    put(
      "verified-projects.json",
      JSON.stringify([{ company: "mahmuda", ref: refs.alislah }]),
    );
    assert.throws(() => catalogDrift(base, root), /identity mismatch/);
  }));
