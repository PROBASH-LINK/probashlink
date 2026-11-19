// Isolated Co. & Inbox preview. Only these three routes are mounted; no app credentials
// or connected admin layouts, middleware, background workers or service workers are loaded.
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  openAuthority,
  issueSession,
  operate,
} from "../../src/lib/lead-routing/store.mjs";
import { deliver } from "./acceptance.mjs";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "pl-fixture-"));
const dbPath = join(dir, "fixture.sqlite");
const db = openAuthority(dbPath, true);
const all = ["alislah", "srp", "thawabet", "mahmuda", "ayman"];
try {
  for (const agency of all.slice(3))
    operate(db, "Master", { type: "agency", agency, on: false });
  for (let i = 1; i <= 4; i++) await deliver(db, i, "1555000000" + i);
  operate(db, "Master", { type: "reconcile" });
  for (const agency of all.slice(0, 3))
    operate(db, "Master", { type: "agency", agency, on: false });
  await deliver(db, 5, "15550000005");
  for (const agency of all.slice(0, 3))
    operate(db, "Master", { type: "agency", agency, on: true });
  writeFileSync(join(dir, "master.session"), issueSession(db, "Master"), {
    mode: 0o600,
  });
} finally {
  db.close();
}
const write = (name, content) => writeFileSync(join(dir, name), content);
for (const folder of [
  "app/admin/lead-routing/inbox",
  "app/admin/lead-routing/api",
])
  mkdirSync(join(dir, folder), { recursive: true });
for (const folder of [
  "node_modules",
  "public",
  "src/components",
  "src/lib",
  "src/utils",
  "src/context",
  "src/styles",
]) {
  mkdirSync(resolve(dir, folder, ".."), { recursive: true });
  symlinkSync(join(repo, folder), join(dir, folder));
}
mkdirSync(join(dir, "src/app/admin"), { recursive: true });
symlinkSync(
  join(repo, "src/app/admin/lead-routing"),
  join(dir, "src/app/admin/lead-routing"),
);
cpSync(join(repo, "src/app/globals.css"), join(dir, "src/app/globals.css"));
cpSync(join(repo, "postcss.config.mjs"), join(dir, "postcss.config.mjs"));
write("package.json", '{"private":true}');
write(
  "tsconfig.json",
  JSON.stringify({
    compilerOptions: {
      baseUrl: ".",
      paths: { "@/*": ["./src/*"] },
      allowJs: true,
      jsx: "preserve",
      esModuleInterop: true,
      moduleResolution: "bundler",
    },
  }),
);
write(
  "next.config.mjs",
  "export default {devIndicators:false,images:{unoptimized:true},webpack(config){config.resolve.symlinks=false;return config;}};",
);
write(
  "app/layout.jsx",
  `import Theme from '@/components/theme/ThemeProvider';import '@/app/globals.css';export default function Layout({children}){return <html lang="en"><body><Theme>{children}</Theme></body></html>}`,
);
write(
  "app/admin/page.jsx",
  `import Preview from '@/components/master-dashboard/MasterControlPreview';import Dashboard from '@/app/admin/lead-routing/Dashboard';import {isCompanyId} from '@/lib/companies/catalog';import {notFound} from 'next/navigation';export const dynamic='force-dynamic';export default async function Page({searchParams}){const q=await searchParams;if(q.routing!=='fixtures')notFound();const scope=isCompanyId(q.scope)?q.scope:'all';return <Preview scope={scope} view="companies" scenario="empty" leadRouting={<Dashboard key={scope} embedded fixtures scope={scope}/>}/>}`,
);
write(
  "app/admin/lead-routing/api/route.js",
  `export { GET,POST } from '@/app/admin/lead-routing/api/route';export const dynamic='force-dynamic';`,
);
write(
  "app/admin/lead-routing/inbox/page.jsx",
  `export {default} from '@/app/admin/lead-routing/inbox/page';`,
);
// Restrict server sockets at OS level including Node worker children. Separate browser
// QA uses a temporary profile and independently rejects any non-loopback request.
const profile =
  '(version 1)(allow default)(deny network*)(allow network* (local ip "localhost:*"))(allow network* (remote ip "localhost:*"))(allow network* (local unix-socket))(allow network* (remote unix-socket))';
const child = spawn(
  "/usr/bin/sandbox-exec",
  [
    "-p",
    profile,
    process.execPath,
    join(repo, "node_modules/next/dist/bin/next"),
    "dev",
    "--webpack",
    "--hostname",
    "127.0.0.1",
    "--port",
    "38181",
  ],
  {
    cwd: dir,
    stdio: "inherit",
    env: {
      PATH: process.env.PATH,
      HOME: dir,
      TMPDIR: dir,
      NEXT_TELEMETRY_DISABLED: "1",
      APP_ENV: "isolated",
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54329",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture-only",
      ROUTING_FIXTURE_DATABASE: dbPath,
    },
  },
);
console.log("Fixture workspace:", dir);
process.on("SIGINT", () => child.kill("SIGINT"));
process.on("SIGTERM", () => child.kill("SIGTERM"));
child.on("exit", (code) => {
  process.exitCode = code ?? 1;
});
