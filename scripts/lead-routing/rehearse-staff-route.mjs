// Execute the actual Next route with isolated SQL stores in place of network transports.
// Identity authentication is supplied by a local role fixture. SQL authorization is real.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";
import { isUuid } from "../../src/lib/security/policy.ts";
import { isCompanyId } from "../../src/lib/companies/catalog.ts";
import * as targets from "../../src/lib/lead-routing/project-refs.mjs";

class AccessError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}
async function load(file, modules, globals) {
  const source = await readFile(
    new URL("../../" + file, import.meta.url),
    "utf8",
  );
  const exported = {};
  const code = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
  const fixture = {
    exports: exported,
    require(name) {
      assert.ok(Object.hasOwn(modules, name), "Unexpected import " + name);
      return modules[name];
    },
    Request,
    Response,
    URL,
    URLSearchParams,
    Uint8Array,
    TextDecoder,
    AbortSignal,
    Date,
    ...globals,
  };
  vm.runInNewContext(code, fixture, { filename: file });
  return exported;
}
export async function verifyStaffRoute(central, dest, owner, other, leadId) {
  const env = { LEAD_ROUTING_STAFF_INBOX_ENABLED: "true" };
  for (const company of Object.keys(targets.projectRefs))
    env["LEAD_ROUTING_" + company.toUpperCase() + "_WORKER_KEY"] = randomUUID();
  const scope = async (subject, p) => {
    return central.transaction(async (tx) => {
      await tx.exec("set local role authenticated");
      await tx.query(
        "select set_config('fixture.subject',$1,true),set_config('fixture.active','yes',true),set_config('fixture.company_role','staff',true)",
        [subject],
      );
      return (
        await tx.query("select * from public.routing_my_scope($1,$2,$3)", [
          p.p_agency,
          p.p_id,
          p.p_before,
        ])
      ).rows;
    });
  };
  let verified = null;
  const auth = async (company, request) => {
    if (!verified) throw new AccessError(401, "SIGN_IN_REQUIRED");
    if (!verified.companies.includes(company))
      throw new AccessError(403, "COMPANY_ACCESS_DENIED");
    if (
      request.method === "POST" &&
      request.headers.get("origin") !== "http://localhost"
    )
      throw new AccessError(403, "INVALID_ORIGIN");
    return {
      user: { id: verified.id },
      ...(company === "alislah" ? {} : { companyRole: verified.role }),
      supabase: {
        rpc: async (name, args) => {
          assert.equal(name, "routing_my_scope");
          return { data: await scope(verified.id, args), error: null };
        },
      },
    };
  };
  const acl = {
    AccessError,
    requirePermission: (_p, req) => auth("alislah", req),
    accessFailure: (e) =>
      Response.json(
        { error: e.code || "SERVICE_UNAVAILABLE" },
        { status: e.status || 503 },
      ),
  };
  const http = await load(
    "src/lib/security/http.ts",
    { "./access": acl, "./policy": { isUuid } },
    {},
  );
  const fetchTarget = async (address, init) => {
    const u = new URL(address),
      company = Object.keys(targets.projectRefs).find(
        (id) => targets.projectRefs[id] + ".supabase.co" === u.hostname,
      );
    assert.ok(company);
    assert.equal(
      init.headers.apikey,
      env["LEAD_ROUTING_" + company.toUpperCase() + "_WORKER_KEY"],
    );
    const name = u.pathname.split("/").at(-1),
      p = JSON.parse(init.body);
    try {
      const result = await dest(company).database.transaction(async (tx) => {
        await tx.exec("set local role service_role");
        if (name === "routing_staff_visible")
          return (
            await tx.query(
              "select * from public.routing_staff_visible($1,$2,$3::bigint[])",
              [p.p_subject, p.p_agency, p.p_ids],
            )
          ).rows;
        if (name === "routing_staff_messages")
          return (
            await tx.query(
              "select * from public.routing_staff_messages($1,$2,$3,$4,$5,$6)",
              [
                p.p_subject,
                p.p_agency,
                p.p_id,
                p.p_version,
                p.p_before_time,
                p.p_before_event,
              ],
            )
          ).rows;
        assert.equal(name, "routing_staff_request_reply");
        return (
          await tx.query(
            "select public.routing_staff_request_reply($1,$2,$3,$4,$5,$6) as ok",
            [p.p_subject, p.p_agency, p.p_id, p.p_version, p.p_key, p.p_body],
          )
        ).rows[0].ok;
      });
      return Response.json(result);
    } catch (e) {
      return Response.json({ code: e.code }, { status: 400 });
    }
  };
  const route = await load(
    "src/app/api/lead-routing/inbox/[company]/route.ts",
    {
      "@/lib/companies/catalog": { isCompanyId },
      "@/lib/companies/access": { requireCompanyAccess: auth },
      "@/lib/security/access": acl,
      "@/lib/security/auth-config": {
        authConfiguration: async () => ({
          url: "https://" + targets.projectRefs.alislah + ".supabase.co",
        }),
      },
      "@/lib/security/policy": { isUuid },
      "@/lib/security/http": http,
      "@/lib/lead-routing/project-refs.mjs": targets,
    },
    { process: { env }, fetch: fetchTarget },
  );
  const request = (company, query = "", body) => {
    const method = body ? "POST" : "GET";
    return route[method](
      new Request(
        "http://localhost/api/lead-routing/inbox/" + company + query,
        {
          method,
          headers: {
            origin: "http://localhost",
            "Content-Type": "application/json",
          },
          body: body ? JSON.stringify(body) : undefined,
        },
      ),
      { params: Promise.resolve({ company }) },
    );
  };
  const id = String(leadId),
    q = "?id=" + id;
  assert.equal((await request("alislah", q)).status, 401);
  verified = { id: owner, companies: ["alislah"], role: "staff" };
  assert.equal((await request("alislah", q)).status, 200);
  assert.ok(
    (await (await request("alislah")).json()).assignments.some(
      (a) => a.id === id,
    ),
  );
  assert.equal((await request("srp", q)).status, 403);
  assert.equal((await request("alislah", q + "&role=Admin")).status, 400);
  const posted = { id, requestId: randomUUID(), text: "staff route fixture" };
  assert.equal(
    (await (await request("alislah", "", posted)).json()).status,
    "queued",
  );
  assert.equal((await request("alislah", "", posted)).status, 200);
  assert.equal(
    (await request("alislah", "", { ...posted, text: "altered" })).status,
    409,
  );
  assert.equal(
    (await request("alislah", "", { ...posted, company: "srp", role: "Admin" }))
      .status,
    400,
  );
  verified = { id: other, companies: ["alislah"], role: "staff" };
  assert.equal((await request("alislah", q)).status, 403);
  assert.equal((await request("alislah", "", posted)).status, 403);
  verified = { id: owner, companies: ["alislah", "srp"], role: "owner" };
  await central.exec("update public.staff_list set role='Admin' where id=1");
  assert.equal((await request("alislah", q)).status, 403);
  assert.equal((await request("srp", q)).status, 403);
  verified.role = "admin";
  assert.equal((await request("srp", q)).status, 403);
  await central.exec("update public.staff_list set role='Staff' where id=1");
  env.LEAD_ROUTING_STAFF_INBOX_ENABLED = "false";
  assert.equal((await request("alislah", q)).status, 404);
  console.log(
    "PASS actual Staff Next route with isolated transport and fixture sessions: assigned read/list/reply, duplicate reply key, forged fields, cross-agency path, other staff/admin/owner/anonymous and feature-off denial",
  );
}
