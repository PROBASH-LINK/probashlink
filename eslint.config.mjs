import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["supabase/functions/**/*.ts"],
    // These functions run in Deno, outside Next's bundler. A local variable
    // named `module` is not Next's reserved module binding in this runtime.
    rules: { "@next/next/no-assign-module-variable": "off" },
  },
  {
    files: [
      "supabase/functions/srp-workspace/workspace.ts",
      "supabase/functions/mahmuda-workspace/workspace.ts",
      "supabase/functions/ayman-workspace/workspace.ts",
    ],
    // Supabase exports these three functions as generated single-file bundles
    // (their source-section comments identify the original modules). Preserve
    // generated declaration/hoisting semantics; all other rules still apply.
    rules: { "no-var": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-isolated/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Local release evidence, source snapshots and generated cache archives.
    "output/**",
    // Checked-in third-party distributions and compiled Next/PWA output.
    // Authored service workers and microsite scripts remain linted.
    "public/vendor/**",
    "android/**/build/**",
    "android/app/src/main/assets/public/workbox-*.js",
    "public/thawabet-assets/_next/**",
    "public/workbox-*.js",
    "public/swe-worker-*.js",
    "public/ayman-site/assets/alpine-3.13.5.min.js",
    "public/mahmuda-site/assets/alpine-3.13.5.min.js",
  ]),
]);

export default eslintConfig;
