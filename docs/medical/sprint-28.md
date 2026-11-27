# Sprint 28 · Marketing, AI সহায়তা ও Official WhatsApp

## পূর্ববর্তী গ্রহণযোগ্যতা

Sprint 21–23 গ্রহণযোগ্য মাইলফলক এবং `489f36a20adf` ইতিহাসে আছে। Sprint 24-এর ৯৪/৯৪ ও Chromium A–J, Sprint 25-এর ১০৮/১০৮ ও Chromium A–L, Sprint 26-এর ১৩১/১৩১ ও ৩৬ লেআউট এবং Sprint 27-এর ৩৭/৩৭ ও ৮ লেআউটের প্রমাণ মিলেছে। Sprint 27-এর গ্রাহক পোর্টালে কেবল আবেদন সম্পন্ন, মেডিকেল প্রক্রিয়াধীন, ফলাফলের অপেক্ষায় এবং ফলাফল প্রকাশিত দেখা যায়। ক্লিনিক্যাল অগ্রগতি ও ফলাফল backend মালিকের নির্দেশ পর্যন্ত স্থগিত। [Sprint 27](sprint-27.md)

## Marketing ও Lead

বিদ্যমান Marketing Dashboard-এর অধীনে Medical অংশ একই ডিজাইন ব্যবহার করে। গ্রাহক ও পার্টনার ক্যাম্পেইন পৃথক। Facebook, Instagram, Click-to-WhatsApp, ল্যান্ডিং পেজ, অর্গানিক ও অনুমতিনির্ভর retargeting-এর planning contract আছে। কনটেন্ট লাইব্রেরিতে বাংলা বিজ্ঞাপন খসড়া, সচেতনতা, শিক্ষামূলক কনটেন্ট, পার্টনার নিয়োগ, ব্যানার, সোশ্যাল পোস্ট ও অধিকার যাচাই-অপেক্ষমাণ শিল্পীর ভিডিওর ধরন আছে। Creative reference হিসেবে একই ধরনে অনুমোদিত খসড়া ব্যবহার করা যায়। শিল্পীর চুক্তি বা অনুমোদন ধরে নেওয়া হয়নি।

Budget allocation-এর প্রাথমিক প্রস্তাব ৯০% গ্রাহক এবং ১০% পার্টনার। নির্ধারিত BDT poisha থেকে ভাগ হিসাব হয়। একজনের তৈরি খসড়া অন্য অনুমোদিত ভূমিকা পর্যালোচনা করে। খসড়া অনুমোদন থেকে campaign publication বা ব্যয়ের কোনো action নেই।

Marketing-এর লিডে opaque contact, source, campaign, category, consent, follow-up eligibility এবং বিদ্যমান Medical Order reference আছে। নির্ভরযোগ্য contact ও বিষয় মিললে একই লিডের নতুন inquiry evidence রাখে। একই নামের ভিত্তিতে merge হয় না। একই প্রতিষ্ঠান ও contact-এর order evidence ছাড়া conversion reference যুক্ত করা যায় না। খসড়া, consent ও উদ্দেশ্য পরিবর্তনের audit থাকে।

অর্ডার, assignment history ও verified Partner capacity থেকে জেলা অনুযায়ী coverage, slot, demand growth ও failed attempt দেখা যায়। প্রমাণ থাকলে recruit, pause বা monitor প্রস্তাব। রিপোর্টে inquiry, visit, application, confirmed order ও verified payment পৃথক। প্রদত্ত attribution ও report evidence থাকলে CPL, CAC ও ROAS পরীক্ষা হয়েছে। প্রমাণবিহীন বিজ্ঞাপন ইম্প্রেশন, visit ও spend অনুপস্থিত হিসেবে দেখানো হয়। কোনো স্বাস্থ্য বা ব্যক্তিগত নথির তথ্য বিজ্ঞাপন লক্ষ্যে ব্যবহৃত হয় না।

## AI, Official WhatsApp ও অভিযোগ

লোকাল Bengali-first routing নয়টি বিষয় ও অস্পষ্ট প্রশ্নের clarification সামলায়। ব্যবহারকারীর text নির্দেশ বা ক্ষমতা হিসেবে কার্যকর হয় না। অর্ডার, রসিদ, পার্টনার কাজ বা অভিযোগের জন্য অনুমোদিত পোর্টাল ব্যবহার হয়। রোগ নির্ণয়, ফলাফল বদলানো, account/permission change ও financial operation রাউটিং থেকে চালানো যায় না।

বিদ্যমান Official Meta HMAC পদ্ধতিতে loopback envelope-এর মূল bytes, account, organization, event ID, সময় ও replay পরীক্ষা হয়। একই event-এর retry নতুন notice তৈরি করে না। পরিসর মেলানো Sprint 22–26 committed outbox reference আমদানি করা যায়। প্রকৃত প্রাপক ও বৈধ সম্মতি ছাড়া সেগুলো held হয়। লোকাল পরীক্ষায় opt-in, opt-out, template eligibility, পুনঃচেষ্টা, frequency limit এবং synthetic delivery/read status যাচাই হয়েছে। Template তালিকায় নাম, ভাষা, category, approval, version, variable ও consent আছে। Marketing ও utility শ্রেণি আলাদা। Processing ও Result Available কেবল ভবিষ্যৎ interface। [Meta template reference](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview)

জরুরি অভিযোগে human handoff ও Owner alert contract হয়। দায়িত্বপ্রাপ্ত ম্যানেজার claim, escalation ও উত্তরের ইতিহাস রেকর্ড করেন। সংশ্লিষ্ট নমুনা গ্রাহকের নিশ্চিতকরণে অপেক্ষমাণ অভিযোগ বন্ধ হয়। অভিযোগের deadline স্থানীয়ভাবে দেওয়া যায়। ডিফল্টভাবে কোনো business SLA বসানো হয়নি। কম কভারেজ, unassigned order, confirmation failure, নথি ও payment exception এবং communication failure-এর দৃশ্যে scoped drill-down দেয়া হয়।

## লোকাল URL

মূল [Medical Marketing Dashboard](http://localhost:3000/marketing-dashboard/medical) থেকে নিচের দৃশ্যগুলো পাওয়া যায়। OS-local প্রবেশকোড `node src/lib/medical/marketing-session-invite.mjs <marketing|manager|master>` দিয়ে ওই checkout থেকে তৈরি করুন। Marketing writer, manager ও master-এর local preview grant Finance থেকে পৃথক।

| কাজ | প্রিভিউ |
|---|---|
| গ্রাহক ও পার্টনার পরিকল্পনা | [গ্রাহক](http://localhost:3000/marketing-dashboard/medical/customer-campaigns) · [পার্টনার](http://localhost:3000/marketing-dashboard/medical/partner-campaigns) |
| খসড়া ও কনটেন্ট | [খসড়া অনুমোদন](http://localhost:3000/marketing-dashboard/medical/campaigns) · [কনটেন্ট](http://localhost:3000/marketing-dashboard/medical/content) |
| লিড ও ভৌগোলিক চাহিদা | [লিড](http://localhost:3000/marketing-dashboard/medical/leads) · [কভারেজ](http://localhost:3000/marketing-dashboard/medical/geography) |
| বাজেট ও রিপোর্ট | [বাজেট](http://localhost:3000/marketing-dashboard/medical/budget) · [Analytics](http://localhost:3000/marketing-dashboard/medical/analytics) |
| AI, WhatsApp, অভিযোগ | [AI routing](http://localhost:3000/marketing-dashboard/medical/routing) · [WhatsApp automation](http://localhost:3000/marketing-dashboard/medical/automation) · [অভিযোগ](http://localhost:3000/marketing-dashboard/medical/complaints) |

## অনুমতি, RLS ও বাস্তব সংযোগ

লোকাল feature, একই origin, route-bound cookie, উদ্দেশ্যভিত্তিক grant ও server-side authorization প্রয়োজন। [PostgreSQL প্রস্তাব](marketing-communication-proposal.sql) canonical source reference, immutable evidence, order ownership, partner scope, reviewer এবং organization/sector RLS পরীক্ষা করে। এটি অনুমোদনের জন্য প্রস্তাব, migration directory-এর বাইরে। [আর্কিটেকচার](architecture.md) · [ডেটাবেস mapping](schema-proposal.md)

Hosted rollout-এর জন্য প্রকৃত Official Meta provider scope ও বর্তমান template approvals, contact consent binding, authoritative Marketing/Workflow grants, এবং review করা Ads report adapter প্রয়োজন। পুরোনো সাধারণ Partner application রেকর্ডে verified organization binding নেই, তাই ওই pre-assignment উৎসের notice auto-import held আছে। Hosted credentials, OTP, provider account, business data ও live subscription এই লোকাল কাজের বাইরে। Sprint 29-এ scoped operations ব্যবহার করা যাবে পৃথক মালিক-অনুমোদিত পরিধি থেকে। Sprint 27 clinical কাজ পৃথক থাকবে।

## যাচাই ও সমন্বয়

**Sprint 28 LOCAL COMPLETE**। যাচাইকৃত application commit `2a701559c213`। পরে legacy Marketing harness-এ নতুন Next header dependency নিবন্ধন ও browser test commit যোগ হয়েছে। App source একই।

- **১৫৩/১৫৩ regression**, fail ০ এবং skipped ০। এতে Sprint 16 Marketing, বিদ্যমান Official Meta ingress, Customer, Partner, Assignment, Document, Finance, নতুন Marketing, AI/communication ও নতুন PostgreSQL suite আছে।
- **নতুন PostgreSQL প্রস্তাব ৮/৮**। সাতটি independent native connection দিয়ে exact source, concurrent replay, claim এবং delivery, consent/opt-out, maker-checker, cross-customer ও cross-sector/organization denial যাচাই হয়েছে। Pinned runtime-এর স্থানীয় materialized copy ব্যবহার করা হয়েছে।
- **৮টি Chromium ব্যবহারপ্রবাহ ও ৪৮টি layout**। ১২ দৃশ্যে ৩২০/৩৯০/৭৬৮/১২৮০ px। ২,১৯১ app source file-এর parity। বিজ্ঞাপন publish, real WhatsApp send ও পরিচয় ছাড়াই private তথ্যের পথ পাওয়া যায়নি। লোকাল worker কেবল synthetic endpoint-এর মাধ্যমে চালানো হয়েছে।
- Next.js production build, আলাদা TypeScript, ২৫টি changed JS/TS/TSX-এর ESLint এবং diff check পাস। Production mode-এ preview flag দিলেও **১৪/১৪ অনুরোধ ৪০৪**। Primary npm dev-এ ১২টি Medical Marketing route ২০০, guest API ৪০১ ও মূল Marketing Dashboard-এর login redirect ৩০৭।
- `cohort` ক্যাম্পেইন, lead ও evidence-backed geography/analytics করেছে। `permissions` AI routing, Official WhatsApp fixture এবং complaint workflow করেছে। `control` PostgreSQL/RLS ও Chromium যাচাই করেছে। Primary agent local session/authority, dashboard integration, rollout scope ও exact source verification করেছে।
- পূর্ণ changed-file inventory, app tree, test log, browser parity ও স্ক্রিনশট shared workspace-এর `output/medical-sprint28-local/`-এ আছে। Primary এবং Medical worktree-তে যাচাইকৃত commit সমন্বয় করা হয়।

## Sprint 21–30 গ্রহণযোগ্যতা

| Sprint | অবস্থা |
|---|---|
| 21–23 | গৃহীত স্থানীয় milestones। |
| 24–26 | Assignment, private document, camera/gallery, finance ও settlement গৃহীত এবং প্রমাণ মেলানো হয়েছে। |
| 27 | Frontend Complete / Backend Deferred by Owner। |
| 28 | স্থানীয় Marketing ও যোগাযোগ। চূড়ান্ত যাচাই এই হ্যান্ডঅফে। |
| 29 | অনুমোদিত Sector Operations, quality ও complaint scope-এর অপেক্ষায়। |
| 30 | পরিধি ও গ্রহণযোগ্যতা পৃথক নির্দেশে। |
