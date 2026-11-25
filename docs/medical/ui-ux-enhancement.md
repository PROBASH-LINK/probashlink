# Batch 03 · Medical UI/UX Enhancement

Sprint 29-এর পরের নকশা মাইলফলক। গৃহীত বেসলাইন `be7184e6c5aa519f119383fb2017132fcffcfeb1`। Sprint 21–23-এর গৃহীত ইতিহাস বহাল। Sprint 24–29-এর সংরক্ষিত পরীক্ষায় ৯৪, ১০৮, ১৩১, ৩৭, ১৫৩ ও ২২১ পাস মিলেছে।

## ডিজাইন সিস্টেম

মেডিকেল পৃষ্ঠায় সীমিত [theme tokens](../../src/components/medical-ui/theme.css) এবং [dashboard layout](../../src/components/medical-ui/dashboard.module.css) যোগ হয়েছে। সাদা surface, সবুজাভ নিরপেক্ষ canvas, গাঢ় সবুজের primary action, রঙের সঙ্গে আইকন ও লেখা, আপেক্ষিক grid, বড় touch control, দৃশ্যমান focus, reduced-motion এবং বাংলা অক্ষরের স্বাভাবিক line height ব্যবহার হয়েছে। বিদ্যমান self-hosted Hind Siliguri ও Plus Jakarta Sans পুনর্ব্যবহার হয়েছে।

| টোকেন | লেখা বা primary | পটভূমি |
|---|---|---|
| Primary | `#FFFFFF` | `#064E3B` |
| তথ্য | `#174CB5` | `#EAF1FF` |
| সফল | `#076147` | `#DFF5E9` |
| নজর প্রয়োজন | `#804400` | `#FFF0CB` |
| জরুরি | `#A71D29` | `#FDECEE` |
| সাধারণ লেখা | `#152F29` | `#EFF5F2` |

উপরের জোড়াগুলোর গণিতভিত্তিক contrast ৬.৪৬:১ থেকে ১২.৯৩:১। প্রকৃত স্ক্রিনের contrast ও keyboard ফল নিচের যাচাইয়ে আলাদাভাবে দেখানো হয়েছে। মানদণ্ড [WCAG 2.2](https://www.w3.org/TR/WCAG22/)।

ল্যান্ডিংয়ের ছবিটি built-in ImageGen-এ তৈরি কাল্পনিক বাংলাদেশি ক্লিনিকের দৃশ্য। ইংরেজি প্রম্পটে দুজন প্রাপ্তবয়স্ক, teal পোশাক, শূন্য clipboard, sage-green reception, daylight, এবং নাম, কাগজের তথ্য, সাইন বা endorsement ছাড়া ৩:২ editorial ছবি চাওয়া হয়েছে। [Desktop WebP](../../public/medical/medical-hero.webp) ১২০০×৮০০, ৭৪,৭৪০ bytes। [Mobile WebP](../../public/medical/medical-hero-small.webp) ৬০০×৪০০, ২৮,৮৮০ bytes। Next Image ও responsive source ব্যবহার হয়েছে। Guided Photo-তে আগে অনুমোদিত কৃত্রিম pose illustration এবং একই চিত্র থেকে crop, blur ও মুখ ঢাকার দৃশ্যগত উদাহরণ আছে।

## পৃষ্ঠা ও প্রবাহ

| পৃষ্ঠা | পরিবর্তন |
|---|---|
| [Medical hub](http://localhost:3000/medical) | নির্দিষ্ট কাজের লিংক, persona navigation, responsive dashboard ও দৃশ্যমান scope। |
| [গ্রাহক ল্যান্ডিং](http://localhost:3000/medical/customer) এবং [আবেদন](http://localhost:3000/medical/customer?view=apply) | বাংলা হিরো, প্রস্তাবিত প্যাকেজ, তিন ধাপ, service choice, error ও help। |
| [অর্ডার ও মেডিকেল অগ্রগতি](http://localhost:3000/medical/customer?view=orders) | একই অর্ডার নম্বরের সহজ summary, পেমেন্টের পথ, চার ধাপের timeline ও support। |
| [পার্টনার আবেদন](http://localhost:3000/medical/partners/apply) এবং [ড্যাশবোর্ড](http://localhost:3000/medical/partners/dashboard) | পরিষ্কার step indicator, consent, কাজের কার্ড, deadline, যাচাইয়ের অবস্থা ও পাওনার পরিচিতি। |
| [নথি সংগ্রহ](http://localhost:3000/medical/partners/documents) এবং [Guided Photo](http://localhost:3000/medical/partners/documents/camera) | Passport Scan Copy, Passport-size Photo ও Guided Photo-র আলাদা কার্ড। ক্যামেরা ও গ্যালারি সমানভাবে গ্রহণযোগ্য। |
| [পার্টনার রেজিস্ট্রি](http://localhost:3000/medical/partners/manager), [বরাদ্দ](http://localhost:3000/medical/partners/manager/assignments), [নথি যাচাই](http://localhost:3000/medical/partners/manager/documents) | review ও assigned work-এর বর্তমান আচরণ রেখে নথি, status ও হিসাবের পরিচিতি। |
| [গ্রাহকের পেমেন্ট](http://localhost:3000/medical/finance/customer), [নিষ্পত্তি](http://localhost:3000/medical/finance/partner), [প্রস্তাব ও পোস্টিং](http://localhost:3000/medical/finance/operations) | মূল্য, যাচাইকৃত আদায়, বকেয়া, রসিদ, payable, settlement ও refund status। |
| [Marketing](http://localhost:3000/marketing-dashboard/medical), [Analytics](http://localhost:3000/marketing-dashboard/medical/analytics), [বাজেট](http://localhost:3000/marketing-dashboard/medical/budget), [Coverage](http://localhost:3000/marketing-dashboard/medical/geography) | খসড়া status, তথ্যসূত্রভিত্তিক অর্ডার ও পেমেন্ট chart, plan allocation, coverage label। |
| [AI routing](http://localhost:3000/marketing-dashboard/medical/routing), [Official WhatsApp](http://localhost:3000/marketing-dashboard/medical/automation), [অভিযোগ](http://localhost:3000/marketing-dashboard/medical/complaints) | Medical-এর বিদ্যমান অনুমোদিত নমুনা উত্তর, লোকাল মেসেজ status, মানব এসকেলেশন ও অভিযোগের অবস্থা। |
| [Medical Manager](http://localhost:3000/medical/operations), [ব্যতিক্রম](http://localhost:3000/medical/operations/exceptions), [Audit](http://localhost:3000/medical/operations/audit) | পাঁচটি প্রাথমিক কাজ, পঠিত KPI এবং severity, deadline, evidence ও recovery। |
| [Master Executive](http://localhost:3000/admin/medical) এবং [নীতি ও ব্যাকআপ](http://localhost:3000/admin/medical/configuration) | পৃথক নির্বাহী পরিচয়, actual/estimated/unknown আর্থিক ফল, প্রমাণভিত্তিক অনুপাত ও Owner alert। |

## আচরণ ও অনুমতি

Backend, API, SQL, auth, storage, permission, হিসাব ও Official WhatsApp handler-এর source diff শূন্য। Auto-completion বহাল, Pay Now ও Pay Later একই Order ID-তে, কাজের পার্টনার ফি সর্বোচ্চ BDT 500। Sprint 27-এ আবেদন সম্পন্ন, মেডিকেল প্রক্রিয়াধীন, ফলাফলের অপেক্ষায় ও ফলাফল প্রকাশিত চারটি ধাপ বহাল। Sprint 27-এর Backend Deferred by Owner অবস্থাও বহাল।

## যাচাই, গ্যালারি ও কার্যক্ষমতা

পরীক্ষিত application commit `f63995bbc14b0ab614997b681ccbba0a72027ab3` এবং tree `5c28a6b182363b1e9170dcd2ac18a9708cb946f2`। ৪৩টি অবস্থার মধ্যে Finance-এর পাঁচটি সর্বশেষ commit-এ পুনরায় ধারণ করা হয়েছে। বাকি ৩৮টির পরীক্ষিত commit `9fc5298d` থেকে শেষ commit-এ শুধু `src/app/medical/finance/Statements.tsx` বদলেছে। Payable status-কে আবার heading হিসেবে দেখিয়ে keyboard ও স্ক্রিন রিডারের heading navigation সংরক্ষণ করা হয়েছে। এর আগে Master-এর backup card-এর TypeScript property ঠিক করা হয়েছে।

| যাচাই | ফল |
|---|---|
| Chromium responsive, ৪৩টি পৃষ্ঠা বা অবস্থা × সাতটি প্রস্থ | আগে ২৯৮/৩০১ → পরে ৩০১/৩০১ |
| Axe, medical content scope | আগে পাঁচটি পৃষ্ঠায় target-size বা contrast finding → পরে ৪৩/৪৩-এ কোনো automated violation নেই |
| বাংলা typography, named fields, keyboard focus ও reduced motion | হিন্দ শিলিগুড়ি এবং বাংলা পৃষ্ঠার সঠিক ভাষা নিশ্চিত। ৪৩টি keyboard focus check পাস। |
| Native WebKit smoke | আগে ৮/৯ → পরে ৯/৯। সংশোধিত Foundation ৩২০px-এ ফিট করেছে। |
| Local smoke ও production-mode fixture guard | ৪৫/৪৫ এবং ২৬/২৬ প্রত্যাশিত ৪০৪। |
| Regression ও disposable PostgreSQL | ২২১/২২১, skip ০। প্রথম final run-এ ২০৫টি পাস এবং দুটি cluster startup timeout। ঐ দুই suite আলাদাভাবে চালিয়ে ১৬/১৬ পাস। |
| Build, TypeScript ও ESLint | Next.js production build, আলাদা `tsc --noEmit` ও ৩১টি পরিবর্তিত TSX-এর ESLint পাস। |
| Browser journey | Customer-এ submission retry ও একই Order ID-র পেমেন্ট। Processing ৫, Marketing/WhatsApp ৮, Manager/Executive ৯ এবং Finance ৮ কার্যপ্রবাহ পাস। Partner ৩৫/৩৫ layout ও Assignment A–J-এ ২৮/২৮ layout পাস। |

স্বতন্ত্র Documents suite-এ ১৪/১৪ layout, scoped upload retry, correction, gallery preview ও camera permission recovery পাস। Dev reload-এর পরে ঐ রান retake বোতাম পর্যন্ত পৌঁছায়নি। চূড়ান্ত Finance journey-তে আলাদা করে camera capture, gallery replacement, independent review, একটি payable এবং maker/checker/poster settlement পাস। Automated accessibility-তে ৪০টি layered background-এর contrast manual review হিসেবে চিহ্নিত। পরীক্ষিত ১৪টি theme/gradient pair threshold মেনেছে। পূর্ণ assistive-technology conformance পরীক্ষা বাকি।

[Desktop ও mobile আগে–পরে গ্যালারি](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-ui-ux-enhancement/index.html>) · [তুলনার কাঁচা মাপ](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-ui-ux-enhancement/comparison.json>) · [Finance journey](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-ui-ux-enhancement/functional/finance-final/browser-results.json>)

### লোকাল কার্যক্ষমতার মাপ

১৪৪০×৯০০ Chromium, loopback Next dev, unthrottled, পৃষ্ঠা উষ্ণ হওয়ার পরে browser cache বাদ দিয়ে প্রতি রুটে তিনটি navigation-এর median। মাপ production field data-র অংশ নয়। পেমেন্টের পরে-সংখ্যা সর্বশেষ Finance slice থেকে এসেছে।

| পৃষ্ঠা | LCP | CLS | Load |
|---|---:|---:|---:|
| ল্যান্ডিং | 48 → 60 ms | 0.0001 → 0.0026 | 366 → 376 ms |
| গ্রাহক আবেদন | 64 → 52 ms | 0.0000 → 0.0026 | 348 → 376 ms |
| পেমেন্ট | 76 → 48 ms | 0.0000 → 0.0005 | 455 → 358 ms |
| মার্কেটিং | 72 → 76 ms | 0.0013 → 0.0034 | 396 → 389 ms |
| ম্যানেজার | 124 → 76 ms | 0.0013 → 0.0015 | 783 → 386 ms |
| Master | 148 → 84 ms | 0.0013 → 0.0024 | 544 → 395 ms |

ল্যান্ডিংয়ের image transfer ৭,৩৩২ → ৮৩,৪২৪ bytes। নতুন hero-সহ ল্যান্ডিংয়ের LCP ১২ ms বেড়েছে। মোবাইলে উপযুক্ত DPR-এ ২৮,৮৮০-byte WebP নির্বাচিত হয়। সরাসরি apply লিংকেও hydration-এর আগে বিদ্যমান ল্যান্ডিং render-এর কারণে ওই ছবির অনুরোধ যায়। কার্যক্ষমতার ফল মিশ্র।

## সমন্বয় ও দায়িত্ব

Customer subagent ল্যান্ডিং, foundation ও গ্রাহক প্রবাহ করেছে। Partner subagent আবেদন, dashboard, বরাদ্দ, নথি ও Guided Photo দেখেছে। QA subagent পৃথক Git archive-এ একই কৃত্রিম fixture দিয়ে আগে–পরে, responsive, accessibility ও browser benchmark চালিয়েছে। প্রধান এজেন্ট মেডিকেল theme, Finance, Marketing, WhatsApp/AI, Manager ও Master ভিউ একীভূত করে regression, build, পরিবর্তিত source ও সমন্বয় যাচাই করেছে।

মূল branch `codex/batch-03-medical-primary`, Medical worktree `codex/batch-03-medical`। নকশা মাইলফলকের জন্য ৪০টি application/asset file এবং এই হ্যান্ডঅফ। [ফাইল তালিকা ও যাচাইয়ের লগ](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-ui-ux-enhancement/source-verification/changed-files.tsv>)।

Sprint 30-এর জন্য যাচাইকৃত লোকাল baseline প্রস্তুত। প্রকৃত rollout-এর আগের identity binding, hosted Finance ও Official Meta অনুমোদন এবং clinical backend-এর মালিকের নির্দেশ আলাদা কাজ। এই নকশা মাইলফলক লোকালেই সীমিত।

## Sprint 30 পুনরায় যাচাই

[চূড়ান্ত গ্রহণযোগ্যতা](final-acceptance.md)-তে exact source parity অনুযায়ী reuse করা আগে–পরে গ্যালারি এবং Sprint 30-এর নতুন ব্রাউজার, ছোট-পর্দা ও accessibility পরীক্ষার আলাদা ফল আছে।
