# মাস্টার ড্যাশবোর্ড ও ডাটাবেজ পর্যালোচনা · ২৭ নভেম্বর ২০২৬ · Claude (Fable 5.1)

পর্যালোচনার ভিত্তি: লোকাল প্রিভিউ `http://localhost:3000/admin` (views: companies, overview, finance, price-book), কোড `src/components/master-dashboard/`, `src/lib/master-dashboard/`, `src/components/enterprise-ui/theme.css`, এবং Central Supabase-এর টেবিল তালিকা + security/performance advisor (read-only)। কোনো কোড বা ডাটাবেজ বদলানো হয়নি।

## ১. এক কথায়

ড্যাশবোর্ডের ভিত্তি (navy/cyan থিম, light/dark টোকেন, এজেন্সি আইসোলেশন) ভালো। সমস্যা তিনটি: **(ক) এক পেজে বেশি জিনিস** (Agencies & Inbox-এ ৫ KPI + ৫ এজেন্সি কার্ড + ৫-ধাপ প্রসেস + ৭টি সেকশন, যার ২২টি টাইল "Unavailable"), **(খ) একই জিনিসের তিন নাম** (overview = Control / Overview / নিয়ন্ত্রণ), **(গ) নেভিগেশনে উপরের দিকে লুকানো view** (settings, paid-services লিংক ছাড়া পৌঁছানো যায় না; `view=intake-duty` আসলে নেই)। ডাটাবেজ নিরাপত্তা ঠিক আছে (০ ERROR), পারফরম্যান্স ঋণ মাঝারি।

## ২. মাস্টার ড্যাশবোর্ড: কী দেখা গেল

| জায়গা | পর্যবেক্ষণ |
|---|---|
| Agencies & Inbox (ডিফল্ট ভিউ) | একটি পেজে ৪ স্তর: KPI স্ট্রিপ, এজেন্সি কার্ড, "কীভাবে কাজ হয়" ৫ ধাপ, ৭টি অ্যাডমিন সেকশন। ৭ সেকশনের ২৮ টাইলের মধ্যে ২২টি "Unavailable" লেখা বোতাম, যা ক্লিক করলে কিছু হয় না। |
| Overview | "Priority work" + "Next step" ভালো ধারণা, কিন্তু Agencies ভিউর KPI-র সাথে অর্ধেক একই তথ্য। |
| Finance | ৬টি মডিউল × ৫ এজেন্সি = ৩০টি লিংক একই চেহারায়; কোনটা জরুরি বোঝা যায় না (কোনো সংখ্যা/ব্যাজ নেই)। |
| Price book | পাঠযোগ্য, ভালো টেবিল। কিন্তু মাস্টারের একমাত্র "কন্টেন্ট" পেজ; বাকি সব লিংক-হাব। |
| সাইডবার | ৩ গ্রুপ, ১২ আইটেম; `Finance`-এর ভেতরে ৬ মডিউল, কিন্তু সাইডবারে দেখা যায় না। মোবাইল বটম-বারে "Control" নাম, ডেস্কটপে "Overview"। |
| ত্রুটি ব্যানার | প্রতিটি ভিউতে লাল "Could not refresh records" (লোকালে read-only relay-র কারণে); প্রোডাকশনেও এজেন্সি gateway 503 হলে একই ব্যানার আসে। ব্যানার পুরো কন্টেন্ট ঠেলে নিচে নামায়। |
| কোড | `MasterControlCenter.tsx` ১৬৮ লাইনে ৩৮.৬ KB (৮টি লাইন ১০০০+ অক্ষর); `CompanyMenus.tsx`, `MasterMenuSearch.tsx` কোথাও import হয় না; `MasterControlPreview.tsx` শেল ডুপ্লিকেট; `MasterExecutiveOverview` বনাম `MasterOperationalOverview` দুটি ওভারভিউ। CSS Modules ৭৭২ লাইন; কোনো DESIGN.md নেই। |

## ৩. সুন্দর ও গোছালো করার প্রস্তাব (অগ্রাধিকার ক্রমে)

### ক. তথ্য-স্থাপত্য: "৩ প্রশ্ন, ৩ পেজ"
মাস্টার প্রতিদিন তিনটি প্রশ্ন করেন: *আজ কী আটকে আছে?* *টাকা কোথায়?* *কোন এজেন্সি/স্টাফ পিছিয়ে?* সেই অনুযায়ী সাইডবার কমিয়ে ৫টি মূল আইটেম:

1. **আজ (Today)** — এখনকার Overview + Priority work; সব এজেন্সির জরুরি সংখ্যা এক স্ট্রিপে (overdue follow-up, unassigned lead, pending receipt approval, pending payment verification), প্রতিটি সংখ্যা ক্লিকযোগ্য।
2. **এজেন্সি (Agencies)** — ৫টি কার্ড, প্রতিটিতে ৩ সংখ্যা + health dot + Workspace/Reports; নিচের ৭ অ্যাডমিন সেকশন এখান থেকে সরিয়ে Settings-এ।
3. **অর্থ (Finance)** — ৩০ লিংকের বদলে একটি টেবিল: সারি = এজেন্সি, কলাম = আজকের কালেকশন, pending verification, bKash online, bakeya; সেল ক্লিকে মডিউল খোলে।
4. **লিড ও ইনবক্স** — বর্তমান Leads & CRM + Agencies-এর ইনবক্স অংশ এক জায়গায়।
5. **সেটিংস ও অ্যাক্সেস** — People & Access, Price book, Menus, Access & Permissions, Database & Structure, SLA, Logs সব এখানে ট্যাব হিসেবে।

"Unavailable" টাইলগুলো **লুকিয়ে রাখুন**, দেখাবেন না। যা নেই তা পেজে জায়গা নিলে ড্যাশবোর্ড অসম্পূর্ণ দেখায়। দরকার হলে Settings-এ একটি "Coming soon" তালিকা।

### খ. ভিজ্যুয়াল হায়ারার্কি
- **একটি পেজে একটি হিরো:** Today পেজে বড় সংখ্যা শুধু ৪টি; বাকি সব ছোট টেক্সট/টেবিল। এখন ৫ KPI + ১৫ কার্ড সংখ্যা সব একই ওজনের।
- **কার্ডের ভেতরে কার্ড বন্ধ:** এজেন্সি কার্ডে তিন স্তরের বর্ডার আছে; এক স্তর রাখুন, ভেতরে শুধু টাইপোগ্রাফি দিয়ে বিভাজন।
- **রঙের নিয়ম:** cyan শুধু প্রাথমিক অ্যাকশন ও সক্রিয় নেভ আইটেমে; এজেন্সি রঙ শুধু ছোট dot/অ্যাভাটারে; লাল শুধু সত্যিকারের সমস্যায়। এখন প্রতিটি KPI-র আলাদা রঙের বর্ডার, ফলে কোনোটাই চোখে পড়ে না।
- **ত্রুটি ব্যানার ইনলাইন:** লাল ফুল-উইডথ ব্যানারের বদলে KPI স্ট্রিপের ডানে ছোট "৩টি এজেন্সির তথ্য পুরোনো · Retry" চিপ, আর যে কার্ডের তথ্য নেই সেই কার্ডে ধূসর "—" + tooltip। কন্টেন্ট নড়বে না।
- **ঘনত্ব:** টেবিল-ভিত্তিক Finance ও Reports-এ `data-compact` ডিফল্ট; কার্ড-ভিত্তিক Today-তে স্বাভাবিক।
- **টাইপোগ্রাফি:** বাংলা ও ইংরেজি একই লাইনে থাকলে বাংলা ফন্টের লাইন-হাইট ১.৫ রাখুন; এখন কার্ড টাইটেলে বাংলা কেটে যায় (THAWABET কার্ডে দুই লাইনে ভাঙা)।

### গ. নামকরণ ও নেভিগেশন
- একটি view-এর একটিই নাম: `navLabels`, `displayLabels`, মোবাইল বার এক উৎস থেকে।
- সাইডবারে Finance-এর ৬ মডিউল সাব-আইটেম হিসেবে দেখান (collapsible)।
- `settings`, `paid-services` হয় সাইডবারে আনুন, নয় সরান।
- Breadcrumb "Master / Agencies & Inbox" ঠিক আছে; সাথে ডানে এজেন্সি স্কোপ সিলেক্টর (এখন বাঁয়ে, সার্চের পাশে, চোখে পড়ে না)।

### ঘ. কোড পরিচ্ছন্নতা (ডিজাইন বদলের আগে করা ভালো)
- `MasterControlCenter.tsx` ভেঙে `MasterShell` (সাইডবার+হেডার), `MasterNav` (এক config থেকে), `MasterViewRouter`।
- অব্যবহৃত `CompanyMenus.tsx`, `MasterMenuSearch.tsx` মুছুন; `MasterControlPreview.tsx` শেল reuse করুক।
- দুই ওভারভিউ এক করুন (Executive = Today; Operational-এর অনন্য অংশ Agencies-এ)।
- একটি `docs/design/MASTER-DASHBOARD.md`: টোকেন, স্পেসিং স্কেল, কার্ড/টেবিল/ব্যাজ নিয়ম; এরপর সব প্যানেল সেই নিয়মে।

### ঙ. বাস্তবায়ন ধাপ (প্রস্তাব)
| ধাপ | কাজ | ঝুঁকি |
|---|---|---|
| ১ | নাম একীকরণ, Unavailable টাইল লুকানো, ত্রুটি ব্যানার ইনলাইন, dead code মুছা | কম; শুধু UI |
| ২ | Today পেজ (৪ হিরো সংখ্যা + priority list), Finance টেবিল | মাঝারি; `/api/admin/overview`-এ ২-৩ নতুন count |
| ৩ | সাইডবার ৫ আইটেমে পুনর্গঠন, Settings ট্যাব | মাঝারি; URL পুরোনো `view=` রিডাইরেক্ট রাখতে হবে |
| ৪ | ডিজাইন ডক + সব প্যানেল এক নিয়মে | সময়সাপেক্ষ |

## ৪. ডাটাবেজ (Central, Postgres 17.12, ৭৪৭ টেবিল / ৪৯ স্কিমা)

**ভালো:** security advisor-এ ০ ERROR; সব project টেবিলে RLS চালু (একটি ছাড়া); ৬৩২টি টেবিল "RLS on, no policy" = ইচ্ছাকৃত deny-by-default, শুধু function দিয়ে অ্যাক্সেস। এজেন্সি আইসোলেশন স্কিমা-স্তরে (thawabet/srp/mahmuda/ayman + `_private`)।

**ঠিক করার তালিকা (অগ্রাধিকার):**
1. `ai_private.chat_team_limits` — RLS বন্ধ (১৭ সারি)। যদি স্কিমা API-তে exposed থাকে, anon পড়তে/লিখতে পারে। এক লাইনের fix।
2. ২৮৮টি `SECURITY DEFINER` function `authenticated`-কে execute দেওয়া (+৩টি anon: দুই pricing, marketplace catalog)। প্রতিটি function ভেতরে role/agency চেক করে কি না একবার অডিট; না করলে revoke।
3. Auth: leaked-password protection বন্ধ; চালু করা উচিত।
4. `lead_routing.journal_owner` — mutable search_path।
5. পারফরম্যান্স: ৩৫৩ unindexed FK (বড় টেবিলে আগে: `ai_private.operations_events.work_id`, `mobile_private.outbox.user_id`, `thawabet_private.delivery_ledger` ২টি), ৩টি duplicate `voucher_no` index (ayman/mahmuda/srp `money_receipts`), ১৭৫ unused index (পর্যায়ক্রমে drop), ১৫টি multiple-permissive-policy (`public.whatsapp_messages` SELECT সহ)।
6. Retention: `cron.job_run_details` ৩,৭১,৬৬৭ সারি; `whatsapp_messages` ১,৯১,৫০৪; `thawabet_private.webhook_events` ১,৬৩,৭১২। পুরোনো run/webhook ৩০–৯০ দিন পরে পার্জ করার cron।
7. ড্যাশবোর্ডের জন্য: মাস্টার Today পেজের ৪ সংখ্যা প্রতি রিকোয়েস্টে ৫ এজেন্সি স্ক্যান করে; একটি `app_private.master_daily_counts` materialized view (৫ মিনিটে রিফ্রেশ) দিলে পেজ দ্রুত ও "Unavailable" কম হবে।

সবই আলাদা migration ও মালিকের অনুমোদনে; এই পর্যালোচনায় কিছু apply হয়নি।
