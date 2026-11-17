# PROBASHLINK Edge function source

This directory preserves the five existing Supabase functions involved in the
additional Master authorization change. The source was downloaded from the
existing `qxuxaymcsrjpzjserwzd` project on 18 November 2026. These files do not
create a new backend or establish that a deployment has occurred.

| Existing function | Entry point | Authorization change |
| --- | --- | --- |
| `ai-channel` | `ai-channel/index.ts` | Additional Masters use their own verified membership and caller-JWT `app_master_access` response. The existing owner path remains. |
| `company-workspace` | `company-workspace/index.ts` | `handler.ts` accepts an explicit caller-bound delegated-Master grant when normal THAWABET membership is absent. |
| `srp-workspace` | `srp-workspace/index.ts` | The same delegated-Master gateway for SRP. |
| `mahmuda-workspace` | `mahmuda-workspace/index.ts` | The same delegated-Master gateway for MAHMUDA. |
| `ayman-workspace` | `ayman-workspace/index.ts` | The same delegated-Master gateway for AYMAN. |

## Identity and release dependencies

Apply the separately reviewed `../migrations/202611180001_master_delegation.sql`
before enabling a delegated account. It supplies `app_master_access` and
`app_master_company_access`, along with the database authorization predicates.
Installing that migration or deploying these functions does not itself invite
or grant a user.

The workspace gateways bind the new grant to the freshly verified Auth UUID,
company, real organization, and distinct central staff identity. They do not
invent company membership records or reuse the original owner's staff ID.
Existing ordinary company access and Operations restrictions remain in place.
The service callbacks continue receiving the actual authenticated actor UUID.
Do not add separate company Operations memberships to the new central Master;
normal company membership deliberately takes precedence at these gateways.

No new environment variable, provider credential, or sending activation is
introduced. Preserve each existing function's secrets, JWT verification
configuration, and operational flags when deploying.

## Provenance and recovery

`master-release-manifest.json` records the original export SHA-256 and current
candidate SHA-256 for all 48 source files. Nine files differ: five contain the
authorization change, and four additional AI helpers contain erased type
annotations or one non-reassigned `let` changed to `const`. The MAHMUDA and
AYMAN authorization files also have erased RPC argument types.

The three single-file SRP, MAHMUDA, and AYMAN exports contain generated module
sections. Their generated `var` declarations are retained to preserve hoisting
semantics. ESLint continues checking them, with only the generated `no-var`
style rule scoped out. The Next-only module-binding rule is scoped out for
Deno files; no authentication or general TypeScript rule is disabled.

Before a provider update, compare the current deployed source against the
manifest's baseline hashes. If it changed, reconcile it before replacing a file.
Retain the original source exports or the exact prior provider versions. For
an Edge rollback, restore those versions and verify their baseline hashes.
Database rollback is separate: `../rollbacks/202611180001_master_delegation.sql`
restores original authorization functions, revokes delegated grants, and keeps
the audit and recovery records. Do not replace or reset business data.

## Local verification

From the repository root:

```sh
node --test tests/security/master-edge-gates.test.mjs
npx eslint supabase/functions tests/security/master-edge-gates.test.mjs
node scripts/scan-release-secrets.mjs --root supabase/functions
```

The 28 regression cases execute the actual gateway and AI owner functions with
isolated transports. They cover ordinary roles, Operations scope, grant and
session denial, exact identity binding, malformed replies, and the original
owner. They do not send messages or invoke a production service.

The Next.js `tsconfig.json` already excludes `supabase/functions`. These Deno
functions need their own provider build and live acceptance checks. Passing
local syntax, lint, and policy tests is not proof of a successful deployment or
of the target account's real sign-in.
