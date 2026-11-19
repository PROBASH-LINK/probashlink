// Read-only development impact and drift inspection for the existing ProbashLink checkout.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, relative, resolve, posix } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import ts from "typescript";

const ownDir = dirname(fileURLToPath(import.meta.url));
const defaultRoot = resolve(ownDir, "../..");
const baselinePath = resolve(ownDir, "impact-baseline.json");
const sha = (b) => createHash("sha256").update(b).digest("hex");
const sort = (s) => [...s].sort();
const approvedSuffix = /\.(?:tsx?|jsx?|[cm]js|sql|py|css|scss|sass|html|json)$/;
const visual = /\.(?:css|scss|sass|woff2?|ttf|png|webp|jpe?g|ico|svg|avif)$/i;
const codeSuffix = /\.(?:[cm]js|jsx?|tsx?)$/;
const ignored = new Set([
  ".git",
  ".next",
  ".temp",
  ".private",
  "node_modules",
  "__pycache__",
  "vendor",
  "_next",
]);
const fullTags = [
  "anonymous",
  "origin",
  "RLS",
  "retry",
  "stale write",
  "cross-company denial",
  "revoked member",
  "independent destination read-back",
];

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, canonical(value[k])]),
    );
  return value;
}
function safePath(path) {
  if (
    typeof path !== "string" ||
    path.startsWith("/") ||
    path.includes("\\") ||
    path
      .split("/")
      .some(
        (p) =>
          p === ".." ||
          p === "." ||
          p === "" ||
          p.startsWith(".env") ||
          ignored.has(p),
      )
  )
    throw Error("Unsafe or excluded repository path");
  return path;
}
function fileList(root) {
  const files = [];
  function walk(folder) {
    if (!existsSync(resolve(root, folder))) return;
    for (const item of readdirSync(resolve(root, folder), {
      withFileTypes: true,
    })) {
      if (ignored.has(item.name) || item.name.startsWith(".")) continue;
      if (
        folder.startsWith("public") &&
        (/\.min\.js$|^workbox-[a-z0-9]+\.js$|^swe-worker-[a-z0-9]+\.js$/i.test(
          item.name,
        ) ||
          (item.isFile() && !/\.(?:html|m?js)$/i.test(item.name)))
      )
        continue;
      const path = folder + "/" + item.name;
      if (item.isDirectory()) walk(path);
      else if (
        item.isFile() &&
        approvedSuffix.test(path) &&
        !path.endsWith(".d.ts") &&
        !path.endsWith("impact-baseline.json")
      )
        files.push(path);
    }
  }
  for (const folder of [
    "src",
    "hooks",
    "public",
    "supabase/functions",
    "supabase/migrations",
    "supabase/destination-migrations",
    "supabase/rollbacks",
    "scripts",
  ])
    walk(folder);
  if (existsSync(resolve(root, "vercel.json"))) files.push("vercel.json");
  return files.sort();
}
function surface(path) {
  if (path === "vercel.json") return "schedule manifest";
  if (path === "public/sw.js") return "service worker";
  if (path.startsWith("public/") && /\.(?:html|m?js)$/.test(path))
    return "public website source";
  if (path.startsWith("supabase/functions/"))
    return path.endsWith("/index.ts") ? "Edge entry" : "Edge dependency";
  if (
    path.includes("/rollback-rehearsal/") ||
    path.startsWith("supabase/rollbacks/")
  )
    return "rollback";
  if (path.includes("/verify/") && path.endsWith(".sql"))
    return "verification SQL";
  if (path.endsWith(".sql")) return "SQL";
  if (path.startsWith("scripts/")) return "operator tool";
  if (path.match(/\/api\/cron\//)) return "scheduled job";
  if (
    path.match(
      /\/api\/(?:[^/]+\/)*(?:webhooks?|callbacks?|callback-return)(?:\/|$)/i,
    )
  )
    return "webhook or callback";
  if (
    path.match(
      /\/api\/(?:apply|chat|public|website-chat|tracking|smart-tracking)(?:\/|$)/,
    )
  )
    return "public API candidate";
  if (path.endsWith("/route.ts") || path.endsWith("/route.tsx")) return "API";
  if (path.match(/\/(page|layout)\.[jt]sx?$/))
    return path.includes("/layout.") ? "layout" : "page";
  if (visual.test(path)) return "visual asset";
  return "source dependency";
}
const dynamicParam = /\[\[?\.\.\.|\[[^/\]]+\]/;
function endpoint(path) {
  if (!path.startsWith("src/app/") || !path.endsWith("/route.ts")) return null;
  return (
    "/" +
    path
      .slice("src/app/".length, -"/route.ts".length)
      .split("/")
      .filter((x) => !/^\(.*\)$/.test(x))
      .join("/")
  );
}
function staticText(node) {
  return node &&
    (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
    ? node.text
    : null;
}
function literalStyle(node) {
  return (
    node &&
    ts.isObjectLiteralExpression(node) &&
    node.properties.every(
      (p) =>
        ts.isPropertyAssignment(p) &&
        (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) &&
        (ts.isStringLiteral(p.initializer) ||
          ts.isNumericLiteral(p.initializer)),
    )
  );
}
export function inspectCode(path, text) {
  const source = ts.createSourceFile(
    path,
    text,
    ts.ScriptTarget.Latest,
    true,
    path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const config = new Set(),
    imports = new Set(),
    rpc = new Set(),
    rpcCandidates = new Set(),
    assignments = new Map(),
    indirectRpc = new Set(),
    relations = new Set(),
    buckets = new Set(),
    requests = new Set(),
    uncertain = new Set(),
    tags = new Set(),
    layout = [];
  function note(target, key, expr) {
    const val = staticText(expr);
    if (val !== null && /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(val)) target.add(val);
    else uncertain.add(key);
  }
  function trackAssignment(id, expr) {
    if (!id || !ts.isIdentifier(id) || !expr) return;
    const choices = ts.isConditionalExpression(expr)
      ? [expr.whenTrue, expr.whenFalse]
      : [expr];
    for (const choice of choices) {
      const text = staticText(choice);
      if (text && /^[a-z_][a-z0-9_]*$/.test(text)) {
        if (!assignments.has(id.text)) assignments.set(id.text, new Set());
        assignments.get(id.text).add(text);
      }
    }
  }
  function visit(n) {
    if (ts.isVariableDeclaration(n)) trackAssignment(n.name, n.initializer);
    if (
      ts.isBinaryExpression(n) &&
      n.operatorToken.kind === ts.SyntaxKind.EqualsToken
    )
      trackAssignment(n.left, n.right);
    if (
      (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) &&
      n.moduleSpecifier
    ) {
      const name = staticText(n.moduleSpecifier);
      if (name) imports.add(name);
    }
    if (
      ts.isJsxAttribute(n) &&
      ts.isIdentifier(n.name) &&
      ["style", "className"].includes(n.name.text)
    ) {
      const tag = n.parent.parent.tagName?.getText(source);
      if (
        tag &&
        /^[a-z][a-z0-9-]*$/.test(tag) &&
        (staticText(n.initializer) !== null ||
          (n.initializer &&
            ts.isJsxExpression(n.initializer) &&
            literalStyle(n.initializer.expression)))
      ) {
        layout.push([n.getStart(source), n.end]);
      }
    }
    if (
      ts.isPropertyAccessExpression(n) &&
      n.expression.getText(source) === "process.env" &&
      /^[A-Z][A-Z0-9_]+$/.test(n.name.text)
    )
      config.add(n.name.text);
    if (
      ts.isElementAccessExpression(n) &&
      /(?:^|\.)env$/.test(n.expression.getText(source))
    ) {
      const k = staticText(n.argumentExpression);
      if (k && /^[A-Z][A-Z0-9_]+$/.test(k)) config.add(k);
      else uncertain.add("runtime environment key");
    }
    if (ts.isIdentifier(n)) {
      const s = n.text;
      if (
        [
          "companyBusinessData",
          "companyDataProject",
          "verifiedBusinessProject",
          "isolatedCompanyProject",
          "companyProjectRefs",
          "companyBusinessConnection",
        ].includes(s)
      )
        tags.add("company destination binding");
      if (
        [
          "requireMasterOwner",
          "requireCompanyAccess",
          "requireManagementAccess",
          "configuredIdentityAllowed",
          "createServerSupabase",
          "getUser",
          "getClaims",
        ].includes(s)
      )
        tags.add("Central identity or membership");
      if (
        [
          "getSignedUrl",
          "createSignedUrl",
          "createSignedUploadUrl",
          "uploadToSignedUrl",
          "download",
          "storage",
        ].includes(s)
      )
        tags.add("Storage candidate");
      if (
        [
          "requireOperations",
          "requireCompanyAccess",
          "requireMasterOwner",
          "requireManagementAccess",
          "companyBusinessData",
          "authorize",
        ].includes(s)
      )
        tags.add("role/action checks");
    }
    if (ts.isCallExpression(n)) {
      const obj = n.expression,
        first = n.arguments[0];
      if (obj.kind === ts.SyntaxKind.ImportKeyword) {
        const name = staticText(first);
        if (name) imports.add(name);
        else uncertain.add("dynamic import");
      }
      if (ts.isIdentifier(obj) && obj.text === "require") {
        const name = staticText(first);
        if (name) imports.add(name);
        else uncertain.add("dynamic require");
      }
      if (ts.isPropertyAccessExpression(obj)) {
        const method = obj.name.text,
          receiver = obj.expression.getText(source);
        if (method === "get" && receiver === "Deno.env") {
          const key = staticText(first);
          if (key && /^[A-Z][A-Z0-9_]+$/.test(key)) config.add(key);
          else uncertain.add("runtime environment key");
        }
        if (method === "rpc") {
          note(rpc, "dynamic RPC name", first);
          if (first && ts.isIdentifier(first)) indirectRpc.add(first.text);
        }
        if (
          method === "from" &&
          !/^(?:Array|Buffer|Uint8Array|Object)$/.test(receiver)
        ) {
          if (/(?:^|\.)storage\b/.test(receiver)) {
            note(buckets, "dynamic Storage bucket", first);
            tags.add("Storage");
          } else if (
            /(?:supabase|database|client|(^|\.)db|schema\()/i.test(receiver)
          )
            note(relations, "dynamic relation", first);
          else if (staticText(first) !== null)
            uncertain.add("unclassified from() receiver");
        }
        if (method === "invoke" && /functions/.test(receiver))
          note(requests, "dynamic Edge invocation", first);
      }
      if (ts.isIdentifier(obj) && obj.text === "fetch") {
        const url = staticText(first);
        if (url?.startsWith("/api/")) requests.add(url.split(/[?#]/, 1)[0]);
        else if (
          first &&
          ts.isTemplateExpression(first) &&
          first.head.text.startsWith("/api/")
        ) {
          requests.add(
            first.head.text +
              first.templateSpans
                .map((x) => "{value}" + x.literal.text)
                .join("")
                .split(/[?#]/, 1)[0],
          );
          uncertain.add("parameterized API path");
        } else uncertain.add("external or runtime fetch destination");
      }
    }
    ts.forEachChild(n, visit);
  }
  visit(source);
  for (const name of indirectRpc)
    for (const target of assignments.get(name) ?? []) rpcCandidates.add(target);
  let shape = text;
  for (const [a, b] of layout.reverse())
    shape = shape.slice(0, a) + "/*static visual attribute*/" + shape.slice(b);
  return {
    config: sort(config),
    imports: sort(imports),
    rpc: sort(rpc),
    rpcCandidates: sort(rpcCandidates),
    relations: sort(relations),
    buckets: sort(buckets),
    requests: sort(requests),
    uncertain: sort(uncertain),
    tags: sort(tags),
    layoutShape: sha(shape),
    parseErrors: source.parseDiagnostics.length,
  };
}

function sqlFacts(sql, baseline) {
  const schemas = new Set(
    Object.keys(baseline.sourceTables)
      .map((k) => k.split(".")[0])
      .concat([
        "auth",
        "storage",
        "cron",
        "net",
        "public",
        "app_private",
        "lead_inbox",
        "lead_routing",
        "company_binding_private",
        "company_principal_private",
      ]),
  );
  const objects = new Set(),
    tags = new Set(),
    uncertain = new Set();
  for (const match of sql.matchAll(
    /\b"?([A-Za-z_][A-Za-z0-9_]*)"?\s*\.\s*"?([A-Za-z_][A-Za-z0-9_]*)"?/g,
  )) {
    if (schemas.has(match[1])) objects.add(match[1] + "." + match[2]);
  }
  if (/\bEXECUTE\b\s+(?:format|[a-z_]+\s*\|\|)/i.test(sql))
    uncertain.add("dynamic SQL or identifier");
  if (
    /\b(?:policy|grant|revoke|security\s+definer|row\s+level\s+security)\b/i.test(
      sql,
    )
  )
    tags.add("role/action checks");
  if (/\bstorage\s*\./i.test(sql)) tags.add("Storage");
  if (/\b(?:cron|net)\s*\./i.test(sql)) tags.add("jobs or outbound effects");
  const noComments = sql.replace(/--[^\n]*|\/\*[\s\S]*?\*\//g, "");
  const projectLiterals = Object.entries(baseline.refs)
    .filter(([, ref]) => noComments.includes("'" + ref + "'"))
    .map(([c]) => c);
  return {
    objects: sort(objects),
    tags: sort(tags),
    uncertain: sort(uncertain),
    projectLiterals,
    checksRegistry: /lead_inbox\.installation/i.test(noComments),
  };
}
function linkImport(path, spec, files) {
  let base;
  if (spec.startsWith("@/")) base = "src/" + spec.slice(2);
  else if (spec.startsWith("."))
    base = posix.normalize(posix.join(posix.dirname(path), spec));
  else return null;
  for (const n of [
    base,
    ...[
      ".ts",
      ".tsx",
      ".mjs",
      ".js",
      ".jsx",
      ".json",
      ".css",
      "/index.ts",
      "/index.tsx",
      "/index.js",
    ].map((ext) => base + ext),
  ])
    if (files.has(n)) return n;
  // TS projects may use an emitted .js suffix for a .ts source.
  if (base.endsWith(".js") && files.has(base.slice(0, -3) + ".ts"))
    return base.slice(0, -3) + ".ts";
  return undefined;
}
function urlParts(s) {
  return s.split(/[?#]/, 1)[0].split("/").filter(Boolean);
}
function routeMatches(pattern, url) {
  const p = urlParts(pattern),
    u = urlParts(url);
  if (!p.some((x) => x.startsWith("[...")) && p.length !== u.length)
    return false;
  return p.every(
    (seg, i) =>
      seg.startsWith("[...") ||
      (!!u[i] &&
        (dynamicParam.test(seg) || u[i].includes("{value}") || u[i] === seg)),
  );
}
export function buildGraph(root, baseline) {
  const paths = fileList(root),
    files = new Set(paths),
    facts = new Map(),
    edges = new Map(),
    reverse = new Map();
  const api = paths
    .map((path) => [path, endpoint(path)])
    .filter(([, url]) => url);
  for (const path of paths) {
    const bin = readFileSync(resolve(root, path)),
      text = bin.toString("utf8"),
      kind = surface(path);
    const f = codeSuffix.test(path)
      ? inspectCode(path, text)
      : {
          imports: [],
          rpc: [],
          relations: [],
          buckets: [],
          requests: [],
          uncertain: [],
          tags: [],
        };
    if (path.endsWith(".html")) {
      const sources = [
        ...text.matchAll(/<script[^>]*\bsrc=["']([^"']+)["']/gi),
      ].map((m) => m[1]);
      f.publicScripts = sources.filter(
        (name) => name.startsWith("/") || !name.includes(":"),
      );
      for (const match of text.matchAll(
        /<form\b[^>]*\baction=["'](\/api\/[^"']+)["']/gi,
      ))
        f.requests.push(match[1]);
      for (const block of text.matchAll(
        /<script\b[^>]*>([\s\S]*?)<\/script>/gi,
      )) {
        const js = inspectCode(path + ".js", block[1]);
        for (const key of [
          "rpc",
          "relations",
          "buckets",
          "requests",
          "uncertain",
          "tags",
        ])
          f[key].push(...js[key]);
      }
    }
    if (path.endsWith(".sql")) {
      const s = sqlFacts(text, baseline);
      Object.assign(f, s);
    }
    f.kind = kind;
    f.hash = sha(bin);
    f.objects ??= [];
    const links = new Set();
    for (const script of f.publicScripts ?? []) {
      const dest = script.startsWith("/")
        ? "public" + script
        : posix.join(posix.dirname(path), script);
      if (files.has(dest)) links.add(dest);
      else f.uncertain.push("public asset outside maintained source");
    }
    for (const spec of f.imports) {
      const target = linkImport(path, spec, files);
      if (target) links.add(target);
      else if (target === undefined)
        f.uncertain.push("unresolved repository import");
    }
    for (const req of f.requests) {
      if (!req.startsWith("/api/")) {
        const edge = "supabase/functions/" + req + "/index.ts";
        if (files.has(edge)) links.add(edge);
        else f.uncertain.push("Edge source not linked");
        continue;
      }
      const matches = api.filter(([, u]) => routeMatches(u, req));
      if (matches.length === 1) links.add(matches[0][0]);
      else
        f.uncertain.push(
          matches.length
            ? "multiple matching API routes"
            : "unlinked API route",
        );
    }
    edges.set(path, links);
    facts.set(path, f);
    for (const other of links) {
      if (!reverse.has(other)) reverse.set(other, new Set());
      reverse.get(other).add(path);
    }
  }
  let cron = [];
  if (files.has("vercel.json"))
    cron =
      JSON.parse(readFileSync(resolve(root, "vercel.json"), "utf8")).crons?.map(
        (c) => c.path,
      ) ?? [];
  return { root, paths, files, facts, edges, reverse, cron, baseline };
}
function closure(path, links) {
  const found = new Set(),
    pending = [path];
  while (pending.length) {
    const x = pending.pop();
    if (found.has(x)) continue;
    found.add(x);
    for (const y of links.get(x) ?? []) pending.push(y);
  }
  return found;
}
const runtimeSurfaces = new Set([
  "page",
  "layout",
  "API",
  "public API candidate",
  "webhook or callback",
  "scheduled job",
  "Edge entry",
  "public website source",
  "service worker",
  "operator tool",
]);
function pathCompany(path, refs) {
  return Object.keys(refs).filter((c) =>
    new RegExp("(?:^|/|-)" + c + "(?:/|-|\\.|$)").test(path),
  );
}
function stateScope(path, kind, signals, refs) {
  const bits = path.split("/"),
    specific = pathCompany(path, refs);
  if (kind === "visual asset")
    return { mode: "presentation", projects: [], migration: "none" };
  if (path.startsWith("supabase/destination-migrations/")) {
    const c = Object.hasOwn(refs, bits[2])
      ? bits[2]
      : bits[2] === "project-identity"
        ? bits[3]?.split(".")[0]
        : null;
    if (kind === "rollback" || kind === "verification SQL")
      return { mode: kind, projects: c ? [c] : [], migration: "none" };
    if (path.endsWith(".json") || path.endsWith(".md"))
      return { mode: "release metadata", projects: [], migration: "none" };
    return c && Object.hasOwn(refs, c)
      ? {
          mode: "project-bound SQL",
          projects: [c],
          migration: "review named project only",
        }
      : {
          mode: "unbound destination SQL",
          projects: [],
          migration: "select verified project and review explicit guard",
        };
  }
  if (path.startsWith("supabase/migrations/"))
    return {
      mode: "Central/AL shared physical project SQL",
      projects: ["alislah"],
      migration: "review logical schema and effects inside AL/Central",
    };
  if (kind === "rollback")
    return {
      mode: "rollback rehearsal or reviewed reversal",
      projects: [],
      migration: "none",
    };
  if (kind === "operator tool")
    return {
      mode: "operator tooling; inputs determine scope",
      projects: [],
      migration: "none generated",
    };
  if (path === "vercel.json")
    return {
      mode: "schedule configuration",
      projects: [],
      migration: "none generated",
    };
  if (specific.length === 1)
    return {
      mode: "company surface; terminal store requires verification",
      projects: specific,
      migration: "none generated",
    };
  if (
    /\[company\]|\/companies\/|\/gateway\//.test(path) ||
    signals.has("company destination binding")
  )
    return {
      mode: "server-selected company context",
      projects: [],
      migration: "resolve authorized runtime company; no generated migration",
    };
  if (signals.has("Central identity or membership"))
    return {
      mode: "Central control entry; trace business RPCs separately",
      projects: [],
      migration: "none generated",
    };
  return {
    mode: "shared or unresolved",
    projects: [],
    migration: "none generated",
  };
}
export function pathImpact(graph, path, priorText = null) {
  safePath(path);
  const { baseline } = graph,
    f = graph.facts.get(path);
  if (!f) {
    if (baseline.entries[path]) {
      const [name, priorSha256] = baseline.entries[path];
      return {
        path,
        surface: "removed or renamed historical entry",
        module: name,
        priorSha256,
        historicalTechnical: baseline.historicalModuleHints[name] ?? {},
        scope: {
          mode: "former path requires review",
          projects: [],
          migration: "none generated",
        },
        review: [
          "Locate replacement route and check remaining callers and role actions",
        ],
      };
    }
    if (visual.test(path))
      return {
        path,
        surface: "visual asset",
        scope: { mode: "presentation", projects: [], migration: "none" },
        review: [],
      };
    return {
      path,
      surface: "missing or outside scanned areas",
      scope: {
        mode: "explicit review",
        projects: [],
        migration: "none generated",
      },
      review: ["Resolve removed/renamed path and former callers"],
    };
  }
  const deps = closure(path, graph.edges),
    users = closure(path, graph.reverse),
    tech = {
      config: new Set(),
      rpc: new Set(),
      rpcCandidates: new Set(),
      relations: new Set(),
      buckets: new Set(),
      tags: new Set(),
      uncertain: new Set(),
      objects: new Set(),
    };
  for (const dep of deps) {
    const info = graph.facts.get(dep);
    if (!info) continue;
    for (const key of Object.keys(tech))
      for (const v of info[key] ?? []) tech[key].add(v);
    if (info.parseErrors) tech.uncertain.add("source parse error");
  }
  const changedLayout =
    priorText !== null &&
    /\.tsx$/.test(path) &&
    !f.parseErrors &&
    inspectCode(path, priorText).layoutShape === f.layoutShape &&
    sha(priorText) !== f.hash;
  const scope = changedLayout
    ? {
        mode: "static layout attribute change",
        projects: [],
        migration: "none",
      }
    : stateScope(path, f.kind, tech.tags, baseline.refs);
  if (
    scope.mode === "project-bound SQL" &&
    (!f.checksRegistry || !f.projectLiterals?.includes(scope.projects[0]))
  ) {
    scope.migration = "named directory; verify project guard before use";
    tech.uncertain.add(
      "matching explicit project binding not established from SQL",
    );
  }
  const previous = baseline.entries[path],
    moduleName =
      previous?.[0] ??
      (path.startsWith("src/lib/") || path.startsWith("src/components/")
        ? path.split("/").slice(0, 3).join("/")
        : surface(path));
  const direct = {
    rpc: f.rpc,
    possibleRpc: f.rpcCandidates ?? [],
    relations: f.relations,
    buckets: f.buckets,
    sqlObjects: f.objects,
    apiOrEdgeCalls: f.requests,
  };
  const scopes = new Set(),
    relations = new Set();
  for (const name of [...tech.relations, ...tech.objects]) {
    for (const full of graph.relationsByName.get(name) ?? []) {
      relations.add(full);
      scopes.add(full.split(".")[0]);
    }
  }
  const signatures = new Set(),
    foreign = new Set(),
    triggers = new Set();
  for (const token of [...tech.rpc, ...tech.rpcCandidates, ...tech.objects]) {
    for (const signature of graph.routineIndex.get(token) ?? [])
      signatures.add(signature);
  }
  for (const name of relations) {
    const record = baseline.sourceTables[name];
    for (const parent of record.foreignTables) foreign.add(parent);
    for (const trigger of record.sourceTriggers)
      triggers.add(
        typeof trigger === "string"
          ? trigger
          : (trigger.name ?? "catalog trigger"),
      );
  }
  const observedBucketContracts = new Set();
  for (const [name, contract] of Object.entries(
    baseline.storage?.contracts ?? {},
  ))
    if (deps.has(contract.source)) observedBucketContracts.add(name);
  const storageEvidence = {};
  for (const [company, buckets] of Object.entries(
    baseline.storage?.projects ?? {},
  )) {
    const matched = Object.entries(buckets).filter(
      ([id, meta]) =>
        tech.buckets.has(id) || observedBucketContracts.has(meta[2]),
    );
    if (matched.length)
      storageEvidence[company] = matched.map(([id, meta]) => ({
        id,
        privateAtCapture: !meta[0],
        state: meta[1],
      }));
  }
  const technical = {
    storageContracts: sort(observedBucketContracts),
    storageEvidence,
    schemas: sort(scopes),
    candidateRelations: sort(relations),
    historicalForeignTables: sort(foreign),
    historicalTriggers: sort(triggers),
    environmentNames: sort(tech.config),
    rpc: sort(tech.rpc),
    possibleRpc: sort(tech.rpcCandidates),
    historicalRoutineSignatures: sort(signatures),
    buckets: sort(tech.buckets),
    signals: sort(tech.tags),
  };
  const roleSources = sort(
    new Set(
      [...deps, ...users].filter((p) =>
        Object.hasOwn(baseline.roleActionTestCases, p),
      ),
    ),
  );
  const sqlDependents = new Set();
  if (path.endsWith(".sql")) {
    for (const obj of f.objects) {
      const simple = obj.split(".").at(-1);
      for (const name of [obj, simple])
        for (const caller of graph.callSites.get(name) ?? []) {
          for (const consumer of closure(caller, graph.reverse))
            if (runtimeSurfaces.has(surface(consumer)))
              sqlDependents.add(consumer);
        }
    }
  }
  const affected = sort(
    [...users].filter((p) => p !== path && runtimeSurfaces.has(surface(p))),
  );
  const historical = previous
    ? {
        module: previous[0],
        sourceVersion:
          previous[1] === f.hash
            ? "same entry file"
            : "entry file changed; recheck",
        roleCaseSources: roleSources,
      }
    : {
        module: null,
        sourceVersion: "new or outside earlier entry inventory",
        roleCaseSources: roleSources,
      };
  const gates =
    scope.migration === "none" &&
    ["presentation", "static layout attribute change"].includes(scope.mode)
      ? ["visual regression"]
      : [
          ...new Set([
            ...(f.kind === "page" || f.kind === "layout"
              ? ["normal UI and responsive paths"]
              : []),
            ...(tech.rpc.size ||
            tech.relations.size ||
            tech.objects.size ||
            tech.tags.has("company destination binding")
              ? fullTags
              : []),
            ...(/finance|receipts?|expenses?|ledger|commission|savings|payment|refund/i.test(
              path,
            )
              ? [
                  "currency, ledger effects, approval and independent balance reconciliation",
                ]
              : []),
            ...([
              "webhook or callback",
              "public API candidate",
              "public website source",
            ].includes(f.kind)
              ? [
                  "verify trusted intake source, tenant, replay and independent target",
                ]
              : []),
            ...(f.kind === "Edge entry"
              ? [
                  "verify deployed Edge version, secrets by name and JWT settings",
                ]
              : []),
            ...(tech.tags.has("Storage") || tech.tags.has("Storage candidate")
              ? [
                  "private object upload, finalize, signed access and revoked download",
                ]
              : []),
            ...(["scheduled job", "webhook or callback", "Edge entry"].includes(
              f.kind,
            ) || tech.tags.has("jobs or outbound effects")
              ? ["deduplicate retry and suppress real outbound effects"]
              : []),
          ]),
        ];
  const candidates = new Set(scope.projects),
    reasons = new Set();
  if (
    !scope.projects.length &&
    ![
      "presentation",
      "static layout attribute change",
      "verification SQL",
      "rollback",
    ].includes(scope.mode)
  ) {
    for (const caller of users)
      for (const c of pathCompany(caller, baseline.refs)) {
        candidates.add(c);
        reasons.add("named local caller");
      }
    for (const path of roleSources)
      for (const roles of Object.values(baseline.roleActionTestCases[path])) {
        for (const actions of Object.values(roles))
          for (const companies of Object.values(actions)) {
            for (const c of companies)
              if (Object.hasOwn(baseline.refs, c)) {
                candidates.add(c);
                reasons.add("historical role/action test case");
              }
          }
      }
  }
  const projectImpact = {
    named: scope.projects,
    conditionalCandidates: sort(candidates).filter(
      (c) => !scope.projects.includes(c),
    ),
    candidateBasis: sort(reasons),
    centralControlObserved: tech.tags.has("Central identity or membership"),
    automaticApply: [],
  };
  const domains = new Set();
  if (
    scope.mode === "project-bound SQL" ||
    scope.mode === "server-selected company context" ||
    tech.tags.has("company destination binding")
  )
    domains.add("company business or destination binding");
  if (tech.tags.has("Central identity or membership"))
    domains.add("Central identity/control-plane dependency");
  if (path.startsWith("supabase/migrations/")) {
    for (const name of tech.objects) {
      if (
        /^(auth\.|lead_routing\.|app_private\.|public\.app_(?:memberships|organizations|record_ownership|master|session|employee))/.test(
          name,
        )
      )
        domains.add("Central identity/control-plane dependency");
      if (
        /^(?:alislah_[a-z_]+\.|public\.(?:passport_list|money_receipts|staff_commissions|office_expenses|staff_list|work_categories)$)/.test(
          name,
        )
      )
        domains.add("AL ISLAH business data");
      if (/^(thawabet|srp|mahmuda|ayman)(?:_private)?\./.test(name))
        domains.add("legacy agency namespace on Central/AL");
    }
    if (!domains.size)
      domains.add("shared physical database; logical ownership review");
  }
  projectImpact.logicalDomains = sort(domains);
  projectImpact.namedProjectRefs = Object.fromEntries(
    scope.projects.map((c) => [c, baseline.refs[c]]),
  );
  const historicalHints = baseline.historicalModuleHints[previous?.[0]];
  if (historicalHints)
    historical.previousRpcHintCount = historicalHints.rpc.length;
  const localDigest = baseline.hostedReceiptSql[path];
  const status = localDigest
    ? localDigest === f.hash
      ? "local SQL matches captured hosted receipt"
      : "local SQL differs from captured hosted receipt"
    : "no path-level hosted SQL receipt in baseline";
  const projectGates = {};
  for (const c of [...scope.projects, ...projectImpact.conditionalCandidates]) {
    const observed = technical.candidateRelations.filter((n) =>
      Object.hasOwn(baseline.coreCatalog[c] ?? {}, n),
    );
    projectGates[c] = {
      ref: baseline.refs[c],
      releaseEvidence: status,
      historicalCoreRelations: observed.length,
      authenticatedRoleAction: "requires independent role/action evidence",
      verification: gates,
    };
  }
  return {
    path,
    sourceSha256: f.hash,
    module: moduleName,
    surface: f.kind,
    scheduled: graph.cron.includes(endpoint(path)),
    scope,
    projectImpact,
    direct,
    technical,
    affectedEntrypoints: affected,
    possibleSqlConsumers: sort(sqlDependents),
    projectGates,
    historical,
    review: sort(tech.uncertain),
    verificationGates: gates,
    hostedAcceptance:
      "No authenticated acceptance inferred from source, catalog, or migration receipt",
  };
}
export function readyGraph(root, baseline) {
  const graph = buildGraph(root, baseline),
    index = new Map();
  for (const name of Object.keys(baseline.sourceTables)) {
    for (const key of [name, name.split(".").at(-1)]) {
      if (!index.has(key)) index.set(key, new Set());
      index.get(key).add(name);
    }
  }
  graph.relationsByName = index;
  graph.routineIndex = new Map();
  graph.callSites = new Map();
  const add = (map, k, value) => {
    if (!map.has(k)) map.set(k, new Set());
    map.get(k).add(value);
  };
  for (const signature of Object.keys(baseline.sourceRoutines)) {
    const full = signature.split("(")[0],
      bare = full.split(".").at(-1);
    for (const k of [full, bare, full.includes(".") ? full : "public." + full])
      add(graph.routineIndex, k, signature);
  }
  for (const [path, f] of graph.facts)
    for (const k of [...f.rpc, ...(f.rpcCandidates ?? []), ...f.relations])
      add(graph.callSites, k, path);
  return graph;
}

export function artifactDrift(root, baseline) {
  const differences = [],
    pending = [];
  if (baseline.storage) {
    const path = "supabase/destination-migrations/storage-buckets.json",
      file = resolve(root, path);
    if (
      !existsSync(file) ||
      sha(readFileSync(file)) !== baseline.storage.manifestSha256
    )
      differences.push({
        path,
        reason: "versioned Storage catalog differs from captured manifest",
      });
  }
  const manifestBound = new Set();
  for (const filename of [
    "module-structure-manifest.json",
    "connection-install-manifest.json",
  ]) {
    const path = "supabase/destination-migrations/" + filename;
    if (!existsSync(resolve(root, path))) {
      differences.push({ path, reason: "local release manifest missing" });
      continue;
    }
    const doc = JSON.parse(readFileSync(resolve(root, path), "utf8"));
    for (const [c, m] of Object.entries(doc.projects ?? {})) {
      if (baseline.refs[c] !== m.projectRef) {
        differences.push({
          path,
          reason: "project reference mismatch",
          company: c,
        });
        continue;
      }
      const current = m.sqlSha256 ?? {
        [m.install]: m.installSha256,
        [m.verification]: m.verificationSha256,
      };
      for (const [tail, h] of Object.entries(current)) {
        const file = safePath(
          "supabase/destination-migrations/" + c + "/" + tail,
        );
        manifestBound.add(file);
        if (
          !existsSync(resolve(root, file)) ||
          sha(readFileSync(resolve(root, file))) !== h
        )
          differences.push({
            path: file,
            reason: "local manifest disagrees with SQL bytes",
          });
      }
    }
  }
  for (const [path, hash] of Object.entries({
    ...baseline.localManifestSql,
    ...baseline.hostedReceiptSql,
  })) {
    const file = resolve(root, safePath(path));
    if (!existsSync(file) || sha(readFileSync(file)) !== hash)
      differences.push({
        path,
        reason: baseline.hostedReceiptSql[path]
          ? "bytes differ from recorded hosted receipt"
          : "bytes differ from recorded local manifest",
      });
  }
  for (const c of Object.keys(baseline.refs)) {
    const dir = resolve(root, "supabase/destination-migrations", c);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).filter((s) => /^\d+.*\.sql$/.test(s))) {
      const path = "supabase/destination-migrations/" + c + "/" + name;
      if (!Object.hasOwn(baseline.hostedReceiptSql, path))
        pending.push({
          path,
          status: manifestBound.has(path)
            ? "local manifest only"
            : "hosted receipt outside this baseline",
        });
    }
  }
  return {
    differences,
    pending,
    checkedHostedFiles: Object.keys(baseline.hostedReceiptSql).length,
  };
}
export function catalogDrift(baseline, dir) {
  // Consume explicit, full metadata exports. No Supabase sessions, clients, secrets or URLs are contacted.
  const projects = JSON.parse(
    readFileSync(resolve(dir, "verified-projects.json"), "utf8"),
  );
  const result = {};
  for (const [company, expected] of Object.entries(baseline.coreCatalog)) {
    const mapping = projects.filter((p) => p.company === company);
    if (mapping.length !== 1 || mapping[0].ref !== baseline.refs[company])
      throw Error("Offline capture project identity mismatch");
    const file = resolve(dir, company + "-tables-post.json");
    if (!existsSync(file)) {
      result[company] = {
        state: "missing capture",
        missing: [],
        changed: [],
        added: [],
      };
      continue;
    }
    const found = new Map();
    for (const r of JSON.parse(readFileSync(file, "utf8"))) {
      if (
        ![company, company + "_private"].includes(r.schema_name) ||
        !["r", "S"].includes(r.kind)
      )
        continue;
      const key = r.schema_name + "." + r.object_name;
      if (found.has(key)) throw Error("Duplicate relation in exported catalog");
      found.set(key, sha(JSON.stringify(canonical(r))));
    }
    const missing = Object.keys(expected).filter((k) => !found.has(k)),
      changed = Object.keys(expected).filter(
        (k) => found.has(k) && found.get(k) !== expected[k],
      );
    const added = sort(
      [...found.keys()].filter((k) => !Object.hasOwn(expected, k)),
    );
    result[company] = {
      state:
        changed.length || missing.length || added.length
          ? "review differences"
          : "matches recorded core structure",
      missing,
      changed,
      added,
    };
  }
  return result;
}
function priorFile(root, base, path) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(base))
    throw Error("Invalid git revision");
  const p = spawnSync("git", ["show", base + ":" + safePath(path)], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
  return p.status === 0 ? p.stdout : null;
}
export function changedRepositoryPaths(root) {
  const data = spawnSync(
    "git",
    ["-C", root, "status", "--porcelain=v1", "-z", "--untracked-files=all"],
    { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 },
  );
  if (data.status !== 0) throw Error("Git working-tree inventory unavailable");
  const entries = data.stdout.split("\0").filter(Boolean),
    paths = new Set();
  for (let i = 0; i < entries.length; i++) {
    const line = entries[i],
      names = [line.slice(3)];
    if (/[RC]/.test(line.slice(0, 2)) && i + 1 < entries.length)
      names.push(entries[++i]);
    for (const name of names)
      if (
        /^(src\/|hooks\/|supabase\/|scripts\/|public\/|vercel\.json$)/.test(
          name,
        ) &&
        !name.split("/").some((p) => p.startsWith(".") || ignored.has(p))
      )
        paths.add(name);
  }
  return sort(paths);
}
function compactEntry(row) {
  return {
    path: row.path,
    sourceSha256: row.sourceSha256,
    module: row.module,
    surface: row.surface,
    scheduled: row.scheduled,
    scope: row.scope,
    projectImpact: row.projectImpact,
    direct: row.direct,
    technical: row.technical,
    review: row.review,
    verificationGates: row.verificationGates,
    projectGates: row.projectGates,
    historical: row.historical,
    authenticatedAcceptance: row.hostedAcceptance,
  };
}
export function inventory(graph) {
  return graph.paths
    .filter(
      (p) =>
        runtimeSurfaces.has(surface(p)) ||
        ["SQL", "verification SQL", "rollback", "schedule manifest"].includes(
          surface(p),
        ),
    )
    .map((p) => compactEntry(pathImpact(graph, p)));
}
const help = `Usage:
  node scripts/company-business-schema/impact.mjs impact [--base COMMIT] PATH ... | --working-tree
  node scripts/company-business-schema/impact.mjs module "MODULE OR DOMAIN"
  node scripts/company-business-schema/impact.mjs inventory
  node scripts/company-business-schema/impact.mjs drift [--catalog DIRECTORY]
Output is JSON on stdout. All modes are local and read-only.
`;
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    const args = process.argv.slice(2),
      command = args.shift();
    if (!command || command === "--help") {
      process.stdout.write(help);
    } else {
      const source = readFileSync(baselinePath),
        baseline = JSON.parse(source),
        root = defaultRoot;
      const envelope = {
        inventoryVersion: baseline.version,
        baselineSHA256: sha(source),
        toolSHA256: sha(readFileSync(fileURLToPath(import.meta.url))),
      };
      let result;
      if (command === "drift") {
        const index = args.indexOf("--catalog");
        if (args.length && (index !== 0 || args.length !== 2))
          throw Error("Invalid drift arguments");
        result = artifactDrift(root, baseline);
        if (index !== -1)
          result.catalog = catalogDrift(baseline, args[index + 1]);
        if (
          result.differences.length ||
          Object.values(result.catalog ?? {}).some(
            (v) => v.state !== "matches recorded core structure",
          )
        )
          process.exitCode = 2;
      } else {
        const graph = readyGraph(root, baseline);
        if (command === "inventory") {
          if (args.length) throw Error("Invalid inventory arguments");
          result = {
            entrypoints: inventory(graph),
            roleActionCases: baseline.roleActionTestCases,
            domainReadinessNotes: baseline.readinessNotes,
          };
        } else if (command === "impact") {
          let base = null;
          if (args[0] === "--base") {
            args.shift();
            base = args.shift();
            if (
              !base ||
              !/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/.test(base) ||
              spawnSync(
                "git",
                [
                  "rev-parse",
                  "--verify",
                  "--end-of-options",
                  base + "^{commit}",
                ],
                { cwd: root, stdio: "ignore" },
              ).status !== 0
            )
              throw Error("Unknown git comparison revision");
          }
          const paths =
            args.length === 1 && args[0] === "--working-tree"
              ? changedRepositoryPaths(root)
              : args;
          if (
            !paths.length &&
            !(args.length === 1 && args[0] === "--working-tree")
          )
            throw Error("At least one repository path is required");
          result = paths.map((p) =>
            pathImpact(graph, p, base ? priorFile(root, base, p) : null),
          );
        } else if (command === "module") {
          if (args.length !== 1 || !args[0])
            throw Error("Provide a module or domain name");
          const phrase = args[0].toLowerCase();
          const selected = inventory(graph).filter(
            (row) =>
              row.module.toLowerCase().includes(phrase) ||
              row.path.toLowerCase().includes(phrase) ||
              row.technical.schemas.some((s) =>
                s.toLowerCase().includes(phrase),
              ) ||
              row.technical.rpc.some((s) => s.toLowerCase().includes(phrase)),
          );
          result = {
            query: args[0],
            entrypoints: selected,
            matched: selected.length,
          };
        } else throw Error("Unknown inventory command");
      }
      process.stdout.write(JSON.stringify({ ...envelope, result }) + "\n");
    }
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
