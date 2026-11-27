# Sprint 23 · ডায়াগনস্টিক পার্টনার নিবন্ধন ও পরিচালনা

## প্রবেশপথ

| স্থানীয় পৃষ্ঠা | ঠিকানা |
|---|---|
| Partner Application | [আবেদন](http://localhost:3000/medical/partners/apply) |
| Partner Dashboard | [নিজের প্রতিষ্ঠান ও কাজ](http://localhost:3000/medical/partners/dashboard) |
| Medical Manager | [যাচাই, রেজিস্ট্রি ও জেলা কভারেজ](http://localhost:3000/medical/partners/manager) |

আবেদন ও Partner Dashboard একই সক্রিয় নমুনা ব্রাউজার সেশন ব্যবহার করে। Manager-এর জন্য আলাদা browser profile বা private window ব্যবহার করুন। মূল checkout-এর local terminal-এ `node --disable-warning=ExperimentalWarning src/lib/medical/partner-session-invite.mjs` চালিয়ে ওই উইন্ডোতে একবার ব্যবহারযোগ্য কোড দিন। কোড পাঁচ মিনিটে এবং Manager সেশন এক ঘণ্টায় মেয়াদোত্তীর্ণ হয়। কোড বা সেশন শেয়ার করার প্রয়োজন নেই। স্থানীয় preview বন্ধ থাকলে opt-in launcher `PL_MEDICAL_LOCAL_PREVIEW=1 npm run dev`।

## কাজের নিয়ম

আবেদনের ধাপ তিনটি। প্রতিষ্ঠান ও যোগাযোগের তথ্য, লাইসেন্সের নমুনা ও প্রতিষ্ঠানের ছবির নমুনা, তারপর শর্ত ও সম্মতি। ডেমো শুধু নির্ধারিত কাল্পনিক তথ্য গ্রহণ করে। আবেদন জমা দিলে একটি রেফারেন্স তৈরি হয় এবং Manager-এর যাচাইয়ের সারিতে যায়।

Manager প্রথমে review শুরু করেন। প্রতিষ্ঠানের দায়িত্বপ্রাপ্ত পরিচয় ও লাইসেন্স আলাদা করে যাচাই হয়। সেবা অনুমোদনের প্রমাণ আলাদা। যাচাই সম্পন্ন হওয়ার পর operational approval সক্রিয় করে। জেলা কভারেজ, কাজের সময় ও ক্ষমতা নতুন assignment-এ eligibility নির্ধারণে সাহায্য করে। হোম সার্ভিস ও নমুনা সংগ্রহে পৃথক প্রমাণ প্রয়োজন। চিকিৎসা ফল বা fitness-এর কর্তৃত্ব পূর্বের clinical grant-এ সীমাবদ্ধ।

বরাদ্দ করা নমুনা কাজে **Passport Scan Copy**, **Passport-size Photo** ও **Guided Camera-captured Photo** যাচাইয়ের পরে document collection নিজে থেকে সম্পন্ন হয়। যাচাইকৃত প্রতি কাজে সম্মত হারে সর্বোচ্চ মোট ৫০০ টাকা একটি payable reference-এর মাধ্যমে Central Finance-এ যুক্ত করার চুক্তি বহাল। পরিশোধ ও নির্ধারিত Finance audit Sprint 26-এর অংশ।

Outbox-এ শুধু workflow event reference থাকে। একক Official Meta চ্যানেলের পরবর্তী adapter যাচাইকৃত প্রাপক, সম্মতি ও অনুমোদিত template পরীক্ষা করবে। অভিযোগের ইতিহাস ও প্রাপকের উত্তর সংরক্ষণের নকশা আছে। অজানা demand বা quality score অনুমান করা হয় না।

[Master Plan](master-plan-v1.md) · [আর্কিটেকচার](architecture.md) · [প্রস্তাবিত ডেটাবেস ও RLS](schema-proposal.md)

## Sprint 21–30 গ্রহণযোগ্যতা

| Sprint | অবস্থা |
|---|---|
| 21 | স্থানীয় Medical foundation যাচাইকৃত |
| 22 | গ্রাহক পোর্টাল, মালিকানা, মূল্য ও retry gate যাচাইকৃত |
| 23 | Partner application, review, registry ও dashboard-এর ফল নিচে |
| 24 | পরবর্তী অনুমোদিত Sprint। বর্তমান assignment contract, district coverage, service authority, licence expiry, capacity, conflict-safe reservation ও reassignment policy ব্যবহার করতে হবে। |
| 25 | বাস্তব private document access, capture ও upload acceptance |
| 26 | Central Finance payment, receipt, compensation ও settlement |
| 27 | পরিধি নির্ধারণ অপেক্ষমাণ |
| 28 | Official WhatsApp delivery এবং marketing automation |
| 29 | Sector management, quality ও complaint escalation |
| 30 | পরিধি নির্ধারণ অপেক্ষমাণ |

## যাচাই ও সোর্স

- Sprint 22 gate-এ একই baseline branch-এ ৬৬/৬৬ পরীক্ষা ও Chromium-এর customer journey পাস। পুরোনো browser test-এ Next.js route announcer-ও alert হিসেবে ধরা পড়ছিল। পরীক্ষা এখন শুধু ফর্মের বাংলা সংযোগ-ত্রুটির alert লক্ষ্য করে। Customer Portal-এর application আচরণ বদলানো হয়নি।
- চূড়ান্ত application revision `f03d0d1a`-এ ১৪টি test file-এ ৮০/৮০ পাস। নতুন ১৪টির মধ্যে registry ৮, session ও API ৪ এবং geography ও recruitment ২। বিদ্যমান clinical, document ও Finance contract tests বহাল।
- Chromium-এ ৩২০, ৩৭৫, ৩৯০ ও ৭৬৮ CSS pixel-এ আবেদন তিন ধাপ, Manager queue এবং Partner dashboard-এর ২০/২০ বিন্যাস পরীক্ষা পাস। অনুভূমিক স্ক্রল পাওয়া যায়নি। নমুনা তথ্য ভরতে কিবোর্ড, দৃশ্যমান form field-এর label এবং কাজের নিয়ন্ত্রণগুলো যাচাই হয়েছে।
- মূল localhost-এ তিনটি route 200। পৃথক Manager code redemption, premature approval ও cross-partner task denial, retry, expiry boundary, revocation এবং নমুনা payable যাচাই হয়েছে। অপরিচিত Host, ভিন্ন Origin, ভুল content type, Next Action header ও বিদ্যমান Finance POST প্রত্যাখ্যাত।
- ৬৪ জেলা ও ৫০২ উপজেলা এন্ট্রি বাংলাদেশের জাতীয় তথ্য বাতায়নের প্রকাশিত তালিকা থেকে মেলানো হয়েছে। Coverage-এর গণনা শুধু যোগ্য নমুনা রেজিস্ট্রি বোঝায়। এক প্রতিষ্ঠান একাধিক জেলা সেবা দিলে capacity আলাদা করে বরাদ্দের হিসাব Sprint 24-এ transaction দিয়ে রক্ষা করতে হবে।
- `control` বাংলা আবেদন, Partner dashboard ও Manager queue তৈরি করেছে। `cohort` জীবনচক্র, SQLite registry, নথি, capability, audit ও payable এবং তাদের পরীক্ষা করেছে। `permissions` scoped session, API, Manager invitation এবং authorization পরীক্ষা করেছে। মূল agent ভূগোল, কভারেজ, recruitment, routing, integration এবং পূর্ণ Chromium ও build যাচাইয়ের দায়িত্ব নিয়েছে।

| ফাইলের অংশ | দায়িত্ব |
|---|---|
| `src/app/medical/partners/`, `src/app/medical/page.tsx`, `src/components/market/LegacyWidgets.tsx` | তিনটি পৃষ্ঠা, navigation এবং portal-এর নিজস্ব support interface |
| `src/app/api/medical/partner/route.ts`, `src/proxy.ts`, `src/lib/medical/partner-session*` | স্থানীয় API, অপারেটর কোড, সেশন ও অনুমতি |
| `src/lib/medical/partner-registry*.ts` | SQLite registry, verification, capacity, task, local payable ও outbox |
| `src/lib/bangladesh-districts.ts`, `src/app/agent/register/page.tsx`, `src/lib/medical/partner-{geography,upazilas,coverage,recruitment}.ts` | পুনর্ব্যবহার করা জেলা তালিকা, উপজেলা, কভারেজ ও recruitment rules |
| `tests/security/medical-partner*.test.mjs`, `tests/medical/{partner,customer}-portal.browser.mjs` | স্থানীয় regression ও Chromium acceptance |
| `docs/medical/{master-plan-v1,architecture,schema-proposal,sprint-23}.md` | পরিকল্পনা, নকশা ও হ্যান্ডঅফ |

স্ক্রিনশট এবং রিপোর্ট `/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-sprint23-local/`। Chromium test চালাতে উপলভ্য playwright-core এবং CHROME_EXECUTABLE সহ `node tests/medical/partner-portal.browser.mjs` ব্যবহার করুন।

## Sprint 24 প্রস্তুতি

দেশব্যাপী জেলা ও উপজেলা keys, assignment eligibility, service evidence, কার্যসময়, availability ও capacity প্রস্তুত। পরবর্তী assignment কাজের আগে operational priority এবং জেলা ও বিভাগের প্রতিবেশী সম্পর্ক অনুমোদিত dataset দিয়ে স্থির করতে হবে। একই service capacity-তে একাধিক reservation-এর atomic limit, auditable fallback ও escalation যাচাই পরবর্তী কাজের অন্তর্ভুক্ত। বাস্তব onboarding-এর জন্য provider authority, existing Auth membership, private object access, hosted RLS ও delivery evidence পৃথকভাবে গ্রহণ করতে হবে।

## সমন্বিত গ্রহণযোগ্যতা

চূড়ান্ত application revision-এর পরিষ্কার archive-এ Next.js production build, পৃথক TypeScript ও পরিবর্তিত source-এর ESLint পাস। স্থানীয় production-mode build-এ opt-in flag দিয়েও তিনটি Partner পৃষ্ঠা এবং Partner API-এর GET ও POST মোট পাঁচবার HTTP 404 দিয়েছে। প্রধান development listener মূল VS Code checkout থেকে চালু আছে। Sprint 23 LOCAL COMPLETE এবং Sprint 24 শুরুর অপেক্ষায়।

মূল checkout-এর ১,৪৪৭টি পুরোনো untracked entry ও চারটি পরিবর্তিত tracked file-এর নাম ও বিষয়বস্তুর সম্মিলিত SHA-256 শুরু এবং শেষে একই `da4624324692668349e7b09db7124ce0d87015935ed19643c9faf2c26c0ade0e`। GitHub main `89d9dfee`, PR #20 head `3ebd5d63` এবং শুরুর স্থানীয় checkpoint `97f68fcc` সংরক্ষিত। পূর্ণ application inventory প্রমাণের `CHANGED-FILES.txt`-এ।
