# ১৯ নভেম্বর ২০২৬ — PROBASH LINK: Claude-এর কাজের সারসংক্ষেপ

এই ফোল্ডারে আজকের সব কাজের রেকর্ড আছে। বিস্তারিত ফল: [RESULT-CLOSEOUT.md](RESULT-CLOSEOUT.md)। প্রতিটি command-এর প্রমাণ: [EVIDENCE.md](EVIDENCE.md)।

## এখনকার অবস্থা

| বিষয় | অবস্থা |
|---|---|
| প্রজেক্ট | `/Users/miraj/probashlink`। মালিকের নিয়ম: সব কোড এখানেই আপডেট হবে। |
| Branch | `codex/probashlink-complete-local-20261119`, GitHub-এ push করা ([PROBASH-LINK/probashlink](https://github.com/PROBASH-LINK/probashlink/tree/codex/probashlink-complete-local-20261119))। |
| PR | [#3](https://github.com/PROBASH-LINK/probashlink/pull/3), `main`-এ যাবে। Open, সব check পাস, এখনও merge হয়নি। |
| Vercel | Preview `dpl_G7zwyPh4ovMP8L9X4fJkYdGwDDdu` READY। ০৭:৩৫-এ `11d856d0`-এর দুটি production-target redeploy তৈরি হয়েছে (Claude করেনি), কিন্তু probashlink.com এখনও পুরোনো `main` deployment দেখায়। Claude-এর কাজে Production ছোঁয়া হয়নি। |
| লোকাল ডেমো | http://localhost:3000/। চলে `npm run dev` দিয়ে (`.claude/launch.json` → `next-dev`)। |

## আজকের commit (Claude)

| Commit | কী বদলেছে |
|---|---|
| `3cb7d711` | তিনটি ফাইলে `module` নামের local ভেরিয়েবলের নাম বদল। Lint error ঠিক হয়েছে, আচরণ একই আছে। |
| `02efb607` | Theme বোতাম এখন শুধু icon: light সাইটে চাঁদ, dark সাইটে সূর্য। ভাষার বোতাম শুধু চলতি ভাষা (BN বা EN) দেখায়, ক্লিকে বদলায়। |
| `eae741c8` | Closeout নোট ও evidence এই ফোল্ডারে যোগ হয়েছে। |
| `ce54b091` | পুরোনো "System" পছন্দ আর dark OS থাকলে JavaScript লোডের আগেও সঠিক icon (সূর্য) দেখায়। |
| `11d856d0` | Vercel build ঠিক হয়েছে। `/supabase` থেকে import-এর বদলে app এখন signer-এর হুবহু কপি আর protocol-এর তিনটি type লাইনের কপি ব্যবহার করে। কপি আলাদা হয়ে গেলে drift test fail করবে। |

একই branch-এ ChatGPT-এর আগের দুটি commit-ও আছে, যেগুলো আগে push করা ছিল না:
- `013e1148`: marketplace ও company-business কাজ।
- `b853a21b`: Master workspace identity guard।

## যাচাই

- Lint-এ ০ error। Typecheck পাস। `test:security` ৩২৬/৩২৬। Marketplace test ৫/৫।
- Production build লোকাল isolated copy-তে পাস করেছে, Vercel preview-তেও (১২৮/১২৮ page)।
- Browser-এ যাচাই করা ধাপগুলো:
  - home → দেশ → কাজ → WhatsApp review (বার্তা পাঠানো হয়নি);
  - Light/Dark/System;
  - agency আবেদন ও লোকাল রসিদ;
  - নতুন দুটি বোতাম দুই দিকেই, desktop ও mobile-এ।
- স্বাধীন review workflow একটি সমস্যা পেয়েছিল (theme icon)। সেটি `ce54b091`-এ ঠিক করা হয়েছে।

## যা বাকি

1. **probashlink.com-এর root এখনও `/admin`-এ পাঠায়।** Production এখনও `main` চালায়, যেখানে public site নেই। এই branch-এ fix আছে (`013e1148`; test: `tests/security/workspace-root-routing.test.mjs`)। Live করতে PR #3 merge লাগবে, আর সেটিই go-live সিদ্ধান্ত: `main` merge হলে পুরো branch production-এ যাবে।
2. `npm run scan:secrets` এখনও ৪টি fixture finding দেখায়। এগুলো আসল secret নয়, কিন্তু release-এর secret-scan check এখনও fail করে।
3. `npm run build:safe` যে `scripts/isolation.mjs` চায়, সেটি repo-তে নেই।
4. Policy A-র round robin routing আর agency পাতার Ref কোড: নিয়ম ও অনুমোদন দরকার।
5. বাইরের সংযোগের কাজ:
   - Meta sender/webhook binding;
   - বাস্তব delivery পরীক্ষা;
   - production agency-application store ও reviewer;
   - অনুমোদিত service catalog;
   - মূল high-resolution ছবি।
6. এই কম্পিউটারে GitHub CLI (`gh`) login করা নেই। Claude-কে দিয়ে PR খোলাতে বা নজরে রাখাতে চাইলে `gh auth login` লাগবে।
7. Vercel-এ আজ ০৭:২৬–০৭:৩০-এ সব company domain (flyayman.com, srprl33.com, thawabetra.com, alwafint.com, alislahint.com ও www) probashlink.com-এ redirect করা হয়েছে। Claude এটি করেনি। এই branch-এর কোড ঐ domain-গুলোতে নিজস্ব company পাতা দেখাতে চায়, redirect থাকলে তা আর হবে না। ইচ্ছাকৃত কি না মালিক নিশ্চিত করবেন।

## অন্য রেকর্ড

- Shared workspace: `/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/`। সেখানে আছে `SHARED-HANDOFF.md` (session log), `MEDICAL-PAYMENT-WORKLIST.md` (release worklist) আর `output/public-connections-20261119/RESULT.md`।
- `next-env.d.ts` ইচ্ছে করে commit করা হয়নি, কারণ এটি `next dev` নিজে লেখে।
- `AGENTS.md`: shared workspace-এর পথ `…/ChatGPT/NEW/…`-এ ঠিক করা হয়েছে এবং মালিকের নিয়ম যোগ হয়েছে। এই বদল, এই README, হালনাগাদ করা EVIDENCE/RESULT-CLOSEOUT এবং নতুন test `tests/security/workspace-root-routing.test.mjs` এখনও commit হয়নি।
