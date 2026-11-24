# Sprint 21 স্থানীয় হ্যান্ডঅফ

ভিত্তি `313b01a9`; পৃথক branch `codex/batch-03-medical`। [নতুন V1.0 খসড়া](master-plan-v1.md), [আর্কিটেকচার, ডায়াগ্রাম ও সংযোগ মানচিত্র](architecture.md), [স্কিমা, RLS ও অনুমতি ম্যাট্রিক্স](schema-proposal.md)।

| পরিবর্তিত ফাইল | উদ্দেশ্য |
|---|---|
| src/app/medical/page.tsx ও medical.module.css | দশ বিভাগের navigation, চারটি synthetic persona, নমুনা order ও নথির তালিকা |
| src/lib/medical/foundation.ts | server-only feature gate, scope predicate ও সীমিত order projection |
| src/lib/medical/integrations.ts | বিদ্যমান finance, private documents, workflow, audit ও notification-এ ভবিষ্যৎ সংযোগের read-only চুক্তি |
| scripts/development/medical-preview.sh | macOS-এ আলাদা loopback process, অনুমোদিত preview flag, dotenv ও বহির্গামী network access সীমিত |
| tests/security/medical-foundation.test.mjs | feature gate, scope ও data minimization পরীক্ষা |
| docs/medical/{master-plan-v1,architecture,schema-proposal,sprint-21}.md | পরিকল্পনা, mapping, প্রস্তাবিত migration sequence ও যাচাই |

স্থানীয় সার্ভার বন্ধ থাকলে এই worktree থেকে `./scripts/development/medical-preview.sh` চালান। [Medical preview](http://127.0.0.1:3021/medical) আলাদা পোর্টে চলে, যাতে [প্রাথমিক checkout](http://localhost:3000/) সচল থাকে। উৎপাদনে flag দিলেও এই synthetic route বন্ধ থাকে।

## ফলাফল

- Next.js webpack production build পাস; পৃথক TypeScript check পাস।
- Medical foundation ও Sprint 11 access route/database regression একত্রে ১৯/১৯ পাস, native concurrency পরীক্ষা disposable local PostgreSQL-এ।
- HTTP-তে manager ২, master ৩, assigned partner ১, customer ১ synthetic order পেয়েছে। ভুল persona, customer-এর verification area ও অচেনা Host প্রতিটিতে 404। তিনটি খসড়া নথির প্রদর্শন পাস।
- স্থানীয় production-mode server-এ preview flag ও অনুমোদিত Host পাঠিয়েও /medical 404। প্রাথমিক checkout-এর Homepage ও Login উভয়ে 200।
- চলতি browser session অক্ষত রাখা হয়েছে। পূর্বের 431 কেবল নিয়মিত Chrome প্রোফাইলে দেখা গিয়েছিল; clean request ও private window-তে public page সচল ছিল। Node-এর স্বাভাবিক header সীমা ১৬,৩৮৪ byte। কোনো cookie পড়া বা মুছে প্রকৃত কারণ নির্ণয় করা হয়নি। নতুন authenticated Master পরীক্ষা করা হয়নি।
- বাস্তব booking, payment, medical result, document upload, notification, hosted RLS বা production role integration এই Sprint-এ সক্রিয় হয়নি। নতুন clinical authority, consent policy ও তিন নথির গ্রহণযোগ্যতা পর্যালোচনা Sprint 22-এর পূর্বশর্ত। Sprint 22 শুরু হয়নি।
