<!-- কপি। মূল ফাইল: /Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/public-connections-20261119/RESULT.md (Closeout অংশ)। সারসংক্ষেপ: README.md -->

## Closeout — ২০২৬-১১-১৯ ০৬:৫০ (Asia/Dhaka) · Claude

এই অংশ আগের লেখার পরে যোগ করা হয়েছে। আগের অংশ বদলানো হয়নি। বিস্তারিত command output: [EVIDENCE.md](EVIDENCE.md)। মালিকের নির্দেশে এই অংশ ও evidence-এর কপি প্রজেক্টেও রাখা হয়েছে: `/Users/miraj/probashlink/handoff/closeout-20261119/`। এখন থেকে কোড আপডেট হবে শুধু `/Users/miraj/probashlink`-এ।

**পরিবেশ ও checkout।** Darwin 25.5.0, Node v24.12.0, npm 11.6.2। কাজ হয়েছে `/Users/miraj/probashlink` checkout-এ, branch `codex/probashlink-complete-local-20261119`, HEAD `b853a21b`। এই RESULT.md-এ লেখা `codex/probashlink-auth-quality-20261118` branch-ও এখন একই commit-এ। GitHub remote `https://github.com/PROBASH-LINK/probashlink`। কিছু commit বা push করা হয়নি। লোকাল URL http://localhost:3000/। Dev server চেনা হয়েছে এই checkout-এর `.next/dev/lock` দিয়ে, কারণ Claude-এর sandbox অন্য process-এর `lsof` দেখায় না।
- 06:21-এর VS Code server (pid 7992) পুরো browser smoke check চালিয়েছে।
- 06:38:37-এ server অন্য কারও হাতে restart হয় (pid 11331)। Claude এটি চালু বা বন্ধ করেনি। 06:38:40-এর পরে এটি সাড়া দেয়নি।
- মালিকের নির্দেশে 06:42:44-এ Claude repo-র `.claude/launch.json`-এর `next-dev` (`npm run dev`) দিয়ে server আবার চালু করেছে (pid 12006)। একই ফোল্ডার, port ও `.env.development.local`। `GET /` 200। এটি Claude app-এর অধীনে চলছে, VS Code terminal-এ নয়।

**Baseline।** এই RESULT.md 05:48-এ লেখা। Public-connections কোড commit হয়েছে `013e1148`-এ (05:52)। সেই commit-এ company-business কাজও আছে, মোট ৬৬০টি ফাইল। তাই "পরিবর্তনের আগে" মানে এর parent `74a4e5c1`। তিন revision-এ `package-lock.json` একই। Baseline বানানো হয়েছে `git archive` দিয়ে, read-only, temp folder-এ।

### Issue টেবিল

| Issue | path · test name | আসল কারণ | শ্রেণি (১–৫) | Baseline প্রমাণ (rev + ফল) | লোকাল সংশোধন (ফাইল) | বর্তমান ফল |
|---|---|---|---|---|---|---|
| impact.mjs lint | `scripts/company-business-schema/impact.mjs:768` · `pathImpact()` | local variable-এর নাম `module` (rule `@next/next/no-assign-module-variable`)। `npx eslint` exit 1: "768:3 error Do not assign to the variable `module`" | ১ — regression। ফাইলটি এসেছে মিশ্র commit `013e1148`-এ। এটি marketplace ফাইল নয়। | `74a4e5c1`: ফাইল ছিল না, পুরো lint exit 0, ০ error। HEAD archive: exit 1, ৩ error | নাম `moduleName`। ফেরত object-এর key আগের মতো `module` থাকে। | ESLint exit 0; `test:security`-এর impact test পাস |
| merchant policy lint | `tests/security/company-merchant-policy.test.mjs:47` · "&lt;company&gt; checkout policy preserves origin, nonce, owner and original routine permissions" | `const module=…` | ১ — একই কারণে | ঐ | নাম `merchantModule`। তুলনার object-এ key `module` রাখা হয়েছে। | ESLint পাস; ৪/৪ checkout test পাস |
| passport reader lint | `tests/security/passport-reader-destination.test.mjs:16` · "the ticket, actor, company, bucket, project and object must agree before bytes leave the browser" | VM shim-এর নাম `module` | ১ — একই কারণে | ঐ | নাম `loadedModule`। VM-এ এখনও `module` নামে যায়। | ESLint পাস; test পাস |
| Fit Card | `tests/security/company-workspace-routing.test.mjs:20` · "company module links and search targets preserve company, filters and AL Visa semantics" | পুরোনো test ধরে নিয়েছিল company-তে `fit-card` module নেই। `013e1148`-এর source company-ভিত্তিক Fit Card route দেয়। `'fit-card' !== null` | ৩ — test-এর expectation পুরোনো | `74a4e5c1`: test ফাইল নেই, তুলনা সম্ভব নয়। `013e1148`: exit 1, fail। `013e1148` source + HEAD-এর test: পাস | Claude-এর কিছু করতে হয়নি। expectation `b853a21b`-এ (06:02, feature-parity কাজ) ঠিক হয়েছে। | HEAD: ১১/১১ পাস |
| Visa bookmark | `…:33` · "each new embedded module and existing Visa bookmark checks the Master and company before rendering" | `013e1148`-এর page workflow-কে Master workflow ও finance provider-এর ভেতরে রাখে। পুরোনো test সরাসরি `children.props` পড়ত। `undefined !== 'workflow'` | ৩ | ঐ | ঐ (`b853a21b` element খুঁজে যাচাই করে) | পাস |
| Police Clearance | `…:54` (013e1148-এ; HEAD-এ লাইন ৬৩) · "company tools describe the available passport, workflow and receipt controls for the actor" | THAWABET-এর label প্রত্যাশা ছিল "Read only"। `013e1148`-এর source "Police clearance updates" দেখায়, কারণ Police update feature যোগ হয়েছে। | ৩ | ঐ | ঐ | পাস |

তারিখ-নির্ভরতা নেই। test বা সংশ্লিষ্ট source কোথাও `Date`/`Intl` ব্যবহার করে না। চারটি TZ এবং দুটি স্থির clock-এ (2026-01-01 ও 2027-12-31) চালানো হয়েছে। `013e1148` প্রতিবার ৭ পাস/৩ fail দিয়েছে, HEAD প্রতিবার ১১/১১।

### Checks টেবিল

| Check | উৎস | Command | Exit / ফল | Required না optional |
|---|---|---|---|---|
| Production build | Vercel deploy `npm run build` চালায়। `vercel.json`-এ শুধু cron। Next 16 build-এর ভেতরে TypeScript চলে। | temp copy-তে `next build --webpack` | public Supabase env ছাড়া exit 1: `/services/malaysia/thank-you`-এ `AUTH_NOT_CONFIGURED`। Synthetic public config দিলে exit 0, ১২৮/১২৮ page। | Required |
| Typecheck | `package.json` `typecheck` (build-এর ভেতরেও চলে) | `npm run typecheck` | exit 0 | Required (build-এর মাধ্যমে) |
| ESLint, পুরো repo | `package.json` `lint` | `npm run lint` | exit 0: ০ error, ১৭৩ warning। আগে HEAD archive-এ exit 1, ৩ error। | Repo script। CI নেই, তাই কেউ বাধ্য করে না। |
| ESLint, তিন ফাইল | এই কাজ | `npx eslint <৩ ফাইল>` | আগে exit 1 (৩ error), পরে exit 0 | — |
| Security suite | `package.json` `test:security` | `npm run test:security` | exit 0, ৩২৪/৩২৪ | Repo script (CI নেই) |
| Marketplace tests | `tests/marketplace` | `node --test tests/marketplace/*.test.mjs` | exit 0, ৫/৫ | Optional |
| Routing suite | test:security-এর অংশ | `node --test tests/security/company-workspace-routing.test.mjs` | exit 0, ১১/১১ | উপরের সারিতে ধরা |
| `build:safe` | `package.json` | `npm run build:safe` | চালানো হয়নি, কারণ `scripts/isolation.mjs` ফাইল নেই | Script ভাঙা |
| CI | `.github/workflows` | — | CI নেই | — |
| Browser smoke | এই কাজ | built-in browser | পাস (নিচে) | — |

**Browser smoke** (local ও demo তথ্য):
- home → সৌদি আরব → ড্রাইভিং ও পরিবহন → "WhatsApp-এ সহায়তা নিন"। লিংক `wa.me/8801321586501`। prefill-এ দেশ, কাজ ও "পছন্দ নির্দিষ্ট করিনি"। লিংক খোলা হয়নি, বার্তাও পাঠানো হয়নি।
- Theme: Light, Dark, তারপর System (OS light ও dark দুটোতেই)। শেষে theme cookie আগের মতো "(none)" করা হয়েছে।
- `/agency-join`-এর তিন ধাপ কাল্পনিক তথ্যে → `201 Created`। রসিদ `PL-AG-50C4BF61204040AB` "পর্যালোচনার অপেক্ষায়"। স্থানীয় SQLite-এ এখন ২টি `review-pending` রেকর্ড।
- আটটি route-এ এমন কোনো দাবি নেই যে বার্তা পৌঁছেছে বা agency নির্ধারিত হয়েছে। কাল্পনিক আবেদনকারী কোনো public পাতায় দেখা যায় না।

**Policy A (শুধু রিপোর্ট, কিছু বদলানো হয়নি):**
- দেশ ও কাজের পাতায় agency বাছাই ঐচ্ছিক। ✓
- Agency না বাছলে বার্তায় যায় "পছন্দ নির্দিষ্ট করিনি"। কিন্তু round robin routing কোথাও তৈরি বা যাচাই হয়নি। ✗
- Agency পাতা থেকে বার্তায় যায় "পছন্দের এজেন্সি: AL ISLAH INTERNATIONAL"। আলাদা কোনো **Ref কোড নেই**। ✗
- UI-তে delivery বা assignment-এর দাবি নেই। ✓

### Readiness

- **(ক) Public UI ও local adapters:** লোকাল ডেমো হিসেবে প্রস্তুত। Smoke check পাস। Policy A-র দুটি ঘাটতি উপরে লেখা আছে।
- **(খ) Repository-র required checks:** lint-এ ০ error, typecheck পাস, ৩২৪টি security test ও ৫টি marketplace test পাস। Build পাস করে শুধু বৈধ public Supabase config দিলে (শ্রেণি ৪, environment dependency)। এই checkout-এর env ফাইলে production build-এর জন্য `NEXT_PUBLIC_SUPABASE_URL` ও publishable/anon key নেই। আগের সফল build যে `.env.local` ব্যবহার করেছিল, সেটি এখন নেই। Vercel project-এর env এই কাজে যাচাই হয়নি। তাই একে **full release-ready বলা যাচ্ছে না**।
- **(গ) External ও production integration:** নিচের সব কাজ বাকি।

### বাস্তব সংযোগে যা বাকি

| বিষয় | বর্তমান অবস্থা | কী লাগবে | কে দেবে |
|---|---|---|---|
| Meta sender/webhook association | লোকালে শুধু click-to-chat `wa.me/8801321586501` ও account label কনফিগার করা। দেওয়া routing phone ID একটি server-only field, কিন্তু কোনো webhook-এ যুক্ত নয়। | Meta Business-এ নম্বর, phone-number ID ও WABA-র binding নিশ্চিত করা; production webhook subscription; পুরোনো sender setting মেলানো। config বদলানোর অনুমতি। | মালিক (Meta admin access ও অনুমোদন) |
| বাস্তব message delivery | পরীক্ষা হয়নি। link ও prefill পাস মানে API delivery পাস নয়। | উপরের binding-এর পরে সম্মত একজন test sender দিয়ে inbound ও delivery যাচাই। | মালিক (অনুমোদন ও test sender) |
| একই ব্যক্তির একাধিক Inquiry-র Agency/Staff routing (Policy A) | Conversation model একজন peer-এর একটিই open conversation ধরে। লোকাল contract production webhook-এ যুক্ত নয়। round robin নেই। | নিয়মের সিদ্ধান্ত: একাধিক Inquiry কীভাবে আলাদা হবে, round robin-এ কোন agency বা staff থাকবে, Ref কোডের বিন্যাস। তারপর implementation ও live end-to-end পরীক্ষা। | মালিক (নিয়ম), developer, staff |
| Production Agency-application store ও review | লোকাল SQLite, শুধু development ও loopback-এ চলে। দুটি কাল্পনিক রেকর্ড আছে। | অনুমোদিত production store (RLS সহ), retention নীতি, অনুমোদিত কেন্দ্রীয় reviewer, সম্মতির লেখা অনুমোদন। | মালিক (সিদ্ধান্ত ও reviewer), developer |
| Approved real service catalog | অনুমোদিত প্রকাশনা ০টি। ১১টি নমুনা চিহ্নিত করা আছে। | প্রতিটি সেবার agency ID, দেশ, কাজ, বাংলা ও ইংরেজি শিরোনাম, অনুমোদন ও উৎস, প্রকাশের তারিখ ও মেয়াদ। লাইসেন্স ও job availability-র প্রমাণ। | মালিক ও agency-গুলো |
| Original high-resolution assets | মূল ফাইল পাওয়া যায়নি। বর্তমানে আগের crop চলছে। | Hero, চার শহরের skyline, পেশার action photo এবং office/team/guidance-এর মূল ছবি। | মালিক বা designer |

### অমীমাংসিত blockers

1. Production build-এর জন্য public Supabase env: Vercel project-এ `NEXT_PUBLIC_SUPABASE_URL` ও publishable/anon key আছে কি না যাচাই করতে হবে। **পরে সমাধান:** Vercel-এর preview ও production-target build (`11d856d0`) ১২৮/১২৮ page তৈরি করেছে, অথচ ঐ env ছাড়া লোকাল build `AUTH_NOT_CONFIGURED`-এ fail করে; তাই Vercel project-এ env আছে।
2. `npm run build:safe` যে `scripts/isolation.mjs` চায়, সেটি repo-তে নেই। ফাইলটি ফেরত আনা বা script ঠিক করা আলাদা কাজ। এই কাজে নতুন ফাইল যোগ করা হয়নি।
3. Policy A-র round robin ও Ref কোড: business rule ও অনুমোদন লাগবে।
4. উপরের টেবিলের সব external কাজ।

### পরিবর্তিত ফাইল

- শুরুতে `git status`: ` M next-env.d.ts` (আগে থেকে ছিল; `next dev` লেখে)।
- শেষে: ওই ফাইল এবং `scripts/company-business-schema/impact.mjs`, `tests/security/company-merchant-policy.test.mjs`, `tests/security/passport-reader-destination.test.mjs`। মোট ৪ ফাইল, ১৪+/১৪-।
- মালিকের পরের নির্দেশে নতুন, untracked ফাইল হিসেবে `handoff/closeout-20261119/` যোগ হয়েছে (এই অংশের কপি ও evidence)।
- কোনো commit, push, deploy, migration বা `.env*` পরিবর্তন হয়নি। Meta বা WhatsApp API call বা বাস্তব বার্তা পাঠানো হয়নি।

**নোট:** repo-র `AGENTS.md`-এ shared workspace-এর পথ `/Users/miraj/Documents/ChatGPT/AL ISLAH WEB PROJECT` লেখা। প্রকৃত পথ `/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT`। পরে (০৭:৫৫) প্রজেক্টের `AGENTS.md`-এ পথগুলো `…/ChatGPT/NEW/…`-এ ঠিক করা হয়েছে এবং মালিকের নিয়ম (সব কোড `/Users/miraj/probashlink`-এ) যোগ হয়েছে; সেই বদল এখনও commit হয়নি। closeout-এর সময় পথটি বদলানো হয়নি।

### পরবর্তী আপডেট — ০৭:১০ (Asia/Dhaka)

- মালিকের নির্দেশে public header-এর দুটি control বদলানো হয়েছে।
  - Theme button এখন শুধু icon। Light সাইটে চাঁদ দেখায়, ক্লিকে dark হয়। Dark সাইটে সূর্য দেখায়, ক্লিকে light হয়।
  - ভাষার link শুধু চলতি ভাষা (BN বা EN) দেখায়, ক্লিকে অন্য ভাষায় যায়।
  - যাচাই: লোকাল browser-এ দুই দিক ও mobile menu, ESLint, typecheck, marketplace + public test ১০/১০, isolated build ১২৮/১২৮।
- মালিকের নির্দেশে `/Users/miraj/probashlink`-এ commit হয়েছে, push হয়নি:
  - `3cb7d711` — lint-এর নাম বদল
  - `02efb607` — header toggle
  - `eae741c8` — closeout নোট (`handoff/closeout-20261119/`)
- `next-env.d.ts` commit করা হয়নি। এটি `next dev` নিজে লেখে।
- মালিকের নির্দেশে GitHub-এ push হয়েছে: branch `codex/probashlink-complete-local-20261119`, HEAD `eae741c8`।
  - `main`-এ push হয়নি, deploy-ও হয়নি।
  - push-এর আগে `npm run scan:secrets` চালানো হয়েছে। ৪টি finding আসে, সবই synthetic test fixture, আসল কোনো secret নেই। বিস্তারিত worklist-এ।
- পরে একটি স্বাধীন review workflow একটি সমস্যা নিশ্চিত করে: `system` পছন্দ ও dark OS-এ JavaScript লোডের আগে theme বোতামে চাঁদ দেখাত।
  - এর ফিক্স `ce54b091` মালিকের নির্দেশে commit ও push হয়েছে, একই branch-এ। `main`-এ নয়, deploy হয়নি।
- Push-এর পর এই branch-এর Vercel preview build fail করে: `Module not found … supabase/functions/_shared/principal-signature`।
  - কারণ: `.vercelignore` পুরো `/supabase` বাদ দেয়, অথচ `013e1148`-এর দুটি app ফাইল সেখান থেকে import করত।
  - ফিক্স: commit `11d856d0`। App-এর নিজস্ব হুবহু কপি যোগ হয়েছে: `src/lib/companies/principal-signature.ts` (signer-এর হুবহু কপি) এবং `src/lib/lead-routing/channel-types.ts` (protocol ফাইলের শুধু তিনটি type লাইনের কপি)। দুটি drift-guard test যোগ হয়েছে।
  - যাচাই: Vercel-এর মতো ফাইল-সেট নিয়ে লোকাল build ফিক্সের আগে fail, পরে পাস। `test:security` ৩২৬/৩২৬।
  - Vercel preview `dpl_G7zwyPh4ovMP8L9X4fJkYdGwDDdu`: **READY**। Compile, TypeScript ও ১২৮/১২৮ page পাস। ০৭:৩৫-এ এই commit-এর দুটি production-target redeploy তৈরি হয়েছে (`dpl_Hy8jSrVLkg5wqr8QcqQzPR8pfAzd`, `dpl_EwTLvkC94djFEaa8nUrL1pgEZK7j`, দুটিই READY; Claude করেনি), কিন্তু probashlink.com-এর alias এখনও পুরোনো `main` deployment-এ, তাই live site-এ কোনো বদল নেই। Claude-এর কাজে Production ছোঁয়া হয়নি।
- PR #3 (https://github.com/PROBASH-LINK/probashlink/pull/3) মালিক GitHub-এ খুলেছেন। অবস্থা: Open, base `main`, ৭টি commit, সব check পাস, বিবরণ নেই। Merge করলে production deploy হতে পারে, তাই merge শুধু go-live সিদ্ধান্তে।
- মালিকের নির্দেশে এই অংশ, evidence ও একটি সারসংক্ষেপ (`README.md`) প্রজেক্টের `handoff/closeout-20261119/`-এ হালনাগাদ করা হয়েছে।
