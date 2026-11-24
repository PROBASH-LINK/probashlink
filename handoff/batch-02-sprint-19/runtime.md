# Sprint RPCs, native contracts and routing

The exact 39 public Sprint RPCs are an intentionally named subset of the application database contract. The authorized Central `pg_proc` read found zero installed, across all overloads. The isolated rehearsals supplied the expected definitions. [Exact 39 with arguments, result, privileges, scope, dependencies, hashes and rollback](rpc-contracts.json)

The additional inventory follows references within source files changed by Batch 01 and Batch 02, including literal function names passed through helpers. It contains **128 names including those 39**. The 89 other names include 79 entries with observed Central signatures and fingerprints, seven missing Central legacy document/Remote Staff functions, and three destination-dispatched names. Of the 79, the previously approved Finance patch is still pending. Presence and grants for the other 78 have been measured; a real record- or session-specific outcome requires separate verification. The list records call-site locations and historical SQL candidates without equating a function name on Central with successful execution on a separately routed destination. [Application cross-reference and native catalog fingerprints](runtime-additional.json)

The three destination names are `company_business_binding`, `company_master_finance_read` and `company_master_finance_save`. Production staged Central reads and the four legacy standalone write destinations have distinct configuration. Rerouting a write requires a verified destination and a separate decision. The existing secure Storage and Remote Staff packages define the seven missing Central RPCs. Their ABI and additional dependencies on allocated organization, original record ownership, bucket privacy and secure application readers are documented separately. [Routing](routing.md) · [Legacy packages](batch01-compatibility.md)

The broader scan of the entire source tree found 496 distinct literal candidates and 39 dynamic RPC call sites. Wrapper operation labels such as `commit` and `authorize` are tracked separately from SQL names. This is a static cross-reference, not proof that every native branch is active in this environment. Dynamic target construction, native aliases and full legacy compatibility remain explicit release checks. [Scanner](../../scripts/database-readiness/runtime-refs.mjs) · [Full static observations](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/batch-02-sprint-19-20261124/runtime-refs.json>)

## Native data prerequisites for Sprint functionality

The metadata probe of 79 literal non-Sprint names in the 15 forward files found five absent: `lead_routing.marketplace_work_items`, `public.app_marketplace_save_work`, `lead_routing.phase4_staff_roster`, `lead_routing.phase4_inquiry_facts` and `lead_routing.marketplace_ad_lead`. The other matched names require the appropriate shape, ownership and permissions. Central already contains `marketplace_inquiry_work`, `marketplace_work_visible` and separate recorded-report views. A private relation and a similar report label do not establish a function contract.

| Historical reference file | SHA-256 | Scope and review |
|---|---|---|
| [Assigned inquiry work](../../supabase/migrations/20261121005000_phase3_assigned_inquiry_work.sql) | `9d36c5b7bc21b8a5b85a806e2bb3791008bf89c1fd6a14a73789801f856566ec` | Includes the existing private work table. Replaying the complete file would collide with installed objects. |
| [Inquiry facts](../../supabase/migrations/20261121006000_phase4_inquiry_facts.sql) | `8871f586a0a28fe54e2a02dec3756eb1861eb9ded58d8e5111bd4dd6f1efac6d` | Includes completion triggers and provider-receipt behavior as well as views. Compare denominators, timing, visibility and granted subjects before substituting any report. |
| [Marketplace lead ads](../../supabase/migrations/20261121008100_marketplace_lead_ads.sql) | `c8bb817de38c25f814bfed160b31a538746f0588837106aef44b356f49168b9f` | Includes intake permissions, triggers and a channel constraint replacement. Activation and historical ad attribution require independently verified source contracts. |

The absence-only rehearsal compiled all 15 published files. Independent signed fixture requests first lost the Central task list at stage 3. Agency tasks, Operations tasks, Marketing inquiries and the workflow inquiry picker also lost source coverage. The Operations writer refused an otherwise valid existing task/version. Master overview and separately sourced CRM leads continued to work. This rehearsal isolates the five missing names; a hosted deployment can have other differences. [Rehearsal results](rehearsal.md) · [Detailed probe](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/batch-02-sprint-19-20261124/missing-native-sources.json>)

## Local corrections for the missing native inputs

| Input missing from Central | Local implementation and remaining boundary |
|---|---|
| Assigned work view and native save function | The private view and function preserve the current assigned owner and use the recorded native inbox state. Signed Sprint callers still pass scope and version checks. The direct signed legacy inbox writer remains unavailable. [Assigned work](native-dependencies.md) |
| Staff roster | A private alias uses the verified equivalent roster, joined by agency and staff ID. The alias grants no new access to the underlying records. [Staff roster](native-roster.md) |
| Inquiry facts | Only the Marketing response-time metric can use the verified recorded assignment and first-reply clocks. A guarded change to the private summary leaves the original missing historical view uncreated. Other consumers of the full historical contract remain unresolved. [Metric and clock sources](native-metric.md) |
| Lead-ad submissions | The historical table binds a unique page and lead, verified form, submission time, conversation and the consent captured at intake. No equivalent submission registry was established. Marketing ad reporting remains unavailable until the original provenance can be reconciled. |

The three optional SQL packages each have their own application order, digest and guarded reversal. Their implementation and checks are local. [Exact package index](native-packages.json)
