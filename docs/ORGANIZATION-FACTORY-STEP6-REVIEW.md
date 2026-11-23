# Organization Factory Step 6: registration review

Base: Production 8d0dd7fa61d8a5048532f238b28ee2d49d85484b. Branch: feat/organization-factory-step6-review. Root: D:\Pronashlink-v1\probashlink.

Existing contracts reused: handoff/public-site/PUBLIC-SITE-SPEC.md and COMMANDS.md, CentralAgencyRegistry, Master Owner checks, five-company catalogue, scoped Staff Access, app_register_marketplace_agency and app_master_marketplace_agencies. Registration already leaves approved=false and receiving=false.

Implemented: dynamic Master-only /admin/organization-factory, GET-only actor-organization-scoped API, refresh/search/stage filters, registry cards and approved-known-company handoff to existing Staff Access. Strict five-field registration validation rejects role/approval injection. The form resets only after the exact submitted ID is acknowledged. Existing write guards, origin checks and authorization remain enforced.

Stages are derived UI hints, not new database columns: approval pending, setup required, access review, or unconfirmed. Published/receiving flags never prove access. Missing/denied/malformed data fails closed. No migration, approval, activation, Auth provisioning, invitation sending, Storage setup, Production write or RLS bypass was added. The old Vite Step 6 schema is not assumed to exist here.

Validation: 11 focused tests passed, including real PGlite migration/registration regression, origin/Master/org denial, strict inputs, malformed responses and rendered React cards. Focused ESLint and TypeScript passed. Next.js production build passed in a temporary source snapshot using baseline lockfile/dependencies, no local env files, synthetic loopback Auth and outbound network denial. Both new routes appear in the build. Prior unrelated full-suite/lint failures are baseline limitations, not passing CI. Authenticated hosted acceptance remains blocked by the lack of a verified isolated test backend.

Preview: vercel.json holds automatic Git deployment for this exact feature branch until safe branch-only settings exist. This does not change main, domains or cron schedules. Official schema https://openapi.vercel.sh/vercel.json properties.git.properties.deploymentEnabled.oneOf accepts boolean OR object/additionalProperties:boolean. https://vercel.com/docs/project-configuration/git-configuration confirms unspecified branches default to true. Only an explicit Preview with inert credentials and write/cron denial is appropriate while test database isolation is unresolved.

Preserved: chore/preview-isolation-ci-local at 7eeabdee2de0a7f78721426b53babb07a0a8c163; owner's package.json, package-lock.json and next-env.d.ts edits; all four output/structure-audit reports. Backup: output/organization-factory-preserve-20261123-114523. These files are excluded from the feature commit.

Next: obtain an authorized isolated backend and validate Master-authenticated UI. Separately agree/review/authorize approval, tenant setup and membership/invitation RPC contracts with existing authority and RLS. Implement/test these before enabling approval, invite or workspace creation. Review the PR; do not merge, promote or migrate without owner release authorization.
