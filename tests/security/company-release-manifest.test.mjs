import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const cli = fileURLToPath(
  new URL(
    "../../scripts/company-business-schema/release_manifest.py",
    import.meta.url,
  ),
);

function fixture(run) {
  const parent = mkdtempSync(join(tmpdir(), "release-manifest-"));
  const root = join(parent, "checkout");
  const put = (path, content = "test") => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };
  const capture = () =>
    JSON.parse(execFileSync(process.env.PROBASH_TEST_PYTHON || "python3", [cli, "--root", root]));
  try {
    put("src/app/page.tsx");
    put("package.json", "{}");
    run({ root, parent, put, capture });
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
}

test("fingerprints delivered source, config/locks, public code, SQL, Edge and tests deterministically; excludes private and runtime material", () =>
  fixture(({ put, capture }) => {
    for (const path of [
      "package-lock.json",
      "next.config.ts",
      "public/sw.js",
      "public/site/_next/static/chunks/next/dist/client/builtin.js",
      "supabase/functions/demo/index.ts",
      "supabase/destination-migrations/mahmuda/20.sql",
      "scripts/review.py",
      "tests/case.mjs",
    ])
      put(path);
    const first = capture();
    for (const path of [
      ".env.local",
      "signing.jks",
      ".next/server/secret.js",
      "src/.env.test",
      "public/downloads/app.apk",
      "public/trip-samples/private.pdf",
      "public/uploads/file.png",
      "scripts/__pycache__/test.pyc",
      "tests/service_account_abc.json",
    ])
      put(path);
    const second = capture();
    assert.equal(first.candidateSha256, second.candidateSha256);
    assert.equal(second.fileCount, 10);
    assert.deepEqual(Object.keys(second.groups), [
      "database-and-manifests",
      "edge-functions",
      "scripts",
      "tests",
      "website-config-and-locks",
      "website-public",
      "website-source",
    ]);
    assert.ok(
      second.files.every((r) => !JSON.stringify(r).includes("private.pdf")),
    );
    assert.deepEqual(
      second.files.map((f) => f.path),
      second.files.map((f) => f.path).sort(),
    );
  }));

test("recomputes content, modes, additions and deletions, rejects a tampered reference and an unreviewed symlink", () =>
  fixture(({ root, parent, put, capture }) => {
    put("src/remove.ts");
    put("scripts/run.sh");
    chmodSync(join(root, "scripts/run.sh"), 0o644);
    const first = capture();
    const reference = join(parent, "expected.json");
    writeFileSync(reference, JSON.stringify(first));
    const verify = (extra = []) =>
      spawnSync(
        process.env.PROBASH_TEST_PYTHON || "python3",
        [cli, "--root", root, "--verify", reference, ...extra],
        {
          encoding: "utf8",
        },
      );
    assert.equal(verify().status, 0);
    assert.equal(verify(["--expect-sha256", first.candidateSha256]).status, 0);
    assert.equal(verify(["--expect-sha256", "0".repeat(64)]).status, 2);
    put("src/new.ts");
    put("src/app/page.tsx", "changed");
    rmSync(join(root, "src/remove.ts"));
    chmodSync(join(root, "scripts/run.sh"), 0o755);
    const result = verify();
    assert.equal(result.status, 2);
    const diff = JSON.parse(result.stdout);
    assert.deepEqual([diff.added, diff.removed, diff.changed], [1, 1, 2]);
    first.files[0].size += 1;
    writeFileSync(reference, JSON.stringify(first));
    assert.equal(verify().status, 1);
    symlinkSync(reference, join(root, "src/link.ts"));
    assert.equal(verify().status, 1);
  }));
