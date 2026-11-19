# Cowork দিয়ে website বানানোর command

Cowork = Claude desktop app-এর agent (এই project-এর chat), আপনার Mac-এর folder যুক্ত করে কাজ করে। নিচের ১ নম্বর command একটি **নতুন chat**-এ paste করুন (এই "PROBASH LINK" project-এর ভিতরে, `probashlink` folder যুক্ত রেখে)। বাকিগুলো পরে, এক লাইন করে।

Cowork-এর পরিবেশ সম্পর্কে যা জেনে রাখা দরকার (command-এ এগুলো লেখা আছে):
- Cowork আপনার Mac-এর folder-এ সরাসরি file পড়ে/লেখে, কিন্তু তার shell একটি Linux VM—তাই `npm install`/`npm ci` চালালে Mac-এর `node_modules` নষ্ট হবে। নিষেধ করা আছে।
- Preview-র জন্য আপনি Terminal-এ `npm run dev` চালাবেন; Cowork আপনার Chrome-এ (Claude in Chrome) `http://localhost:3000` খুলে screenshot নিয়ে wireframe-এর সঙ্গে মেলাবে।
- ChatGPT workspace-এর `SHARED-HANDOFF.md` folder যুক্ত না থাকলে Cowork সেখানে লিখতে পারবে না; তাই log যাবে `handoff/public-site/CHANGELOG.md`-এ। চাইলে `/Users/miraj/Documents/ChatGPT/AL ISLAH WEB PROJECT` folder-ও chat-এ যুক্ত করুন—তখন একই entry SHARED-HANDOFF.md-এও যাবে।

---

## ১. শুরুর command (নতুন chat-এ paste করুন)

```text
PROBASH LINK-এর public website বানাতে হবে। আমার Mac-এর folder "probashlink" (Next.js 16 + Supabase repo) এই chat-এ যুক্ত আছে—কাজ সরাসরি ওই folder-এ করো, cloud-এ copy নয়।

কিছু বদলানোর আগে পড়ো:
1. probashlink/handoff/public-site/README.md
2. probashlink/handoff/public-site/PUBLIC-SITE-SPEC.md
3. probashlink/handoff/public-site/COMMANDS.md
4. probashlink/AGENTS.md এবং probashlink/AI-HANDOFF.md
5. wireframe ছবি: probashlink/handoff/public-site/wireframes/png/00-flow.png থেকে 06-agency-apply.png — প্রতিটি পাতা বানানোর আগে সংশ্লিষ্ট ছবি খুলে দেখবে।

কাজের নিয়ম:
- COMMANDS.md-এর ক্রমে, একবারে একটি Change। প্রতিটি Change শেষে বাংলায় report দিয়ে থামবে: কী বদলালো, কোন কোন file, কী সিদ্ধান্ত লাগবে, কীভাবে দেখব। আমি "পরেরটা করো" বললে তবেই পরের Change।
- Change 00 দিয়ে শুরু। এটি read-only; শুধু handoff/public-site/00-inventory-report.md লিখবে। report-এর "Decisions needed" প্রশ্নগুলো আমাকে একটি একটি করে multiple-choice হিসেবে জিজ্ঞেস করবে; আমার উত্তর তারিখসহ handoff/public-site/DECISIONS.md-এ লিখে রাখবে। পরের সব Change সেই উত্তর মেনে চলবে।
- নীতি A (SPEC §3, D1): গ্রাহক চাইলে যোগ্য agency বাছবেন, না বাছলে round robin। কোনো document-এ অন্য কিছু থাকলে PUBLIC-SITE-SPEC.md-ই ঠিক; সন্দেহ হলে জিজ্ঞেস করো, অনুমান নয়।
- test, lint, typecheck, build চালাবে না (আমি না বললে)। deploy নয়। git commit/push নয়। npm install বা npm ci চালাবে না—node_modules Mac-এর, তোমার shell-এ চালালে নষ্ট হবে।
- ছোঁবে না: management/admin/medical/Takamol flow, AL-only scope, বিদ্যমান Supabase data, .env* file, lead_routing table (Change 11 শুধু design file ও review-candidate SQL)।
- ব্যবসার তথ্য বানাবে না—লাইসেন্স নম্বর, খরচ, ধাপ, vacancy। [placeholder] রেখে আমার কাছে চাইবে।
- প্রতিটি Change শেষে handoff/public-site/CHANGELOG.md-এ এক entry: তারিখ-সময়, Change নম্বর, file-এর তালিকা, অবস্থা (done / preview বাকি / সিদ্ধান্ত বাকি), বাকি প্রশ্ন।
- কোনো file মুছবে না; বদলানোর বদলে redirect/hide। পুরোনো পাতা সরানোর সিদ্ধান্ত শুধু আমার।

Preview: কোনো পাতা দেখানোর দরকার হলে আমাকে বলবে, আমি Terminal-এ npm run dev চালাব। তারপর তুমি আমার Chrome-এ http://localhost:3000/... খুলে মোবাইল চওড়ায় (৩৬০–৩৯০px) screenshot নিয়ে wireframe-এর ছবির সঙ্গে মিলিয়ে পার্থক্য লিখবে।

এখন Change 00 শুরু করো।
```

---

## ২. পরের Change চালানোর command (একই chat-এ, প্রতিবার এক লাইন)

```text
পরেরটা করো: COMMANDS.md-এর Change 01। scope-এর বাইরে কিছু বদলাতে হলে থেমে জিজ্ঞেস করো। শেষে বাংলায় report ও CHANGELOG entry; আমার অনুমোদন ছাড়া Change 02 নয়।
```
(01-এর জায়গায় পরের নম্বর বসাবেন: 02, 03 … 12)

---

## ৩. Preview দেখার command

```text
আমি Terminal-এ npm run dev চালিয়েছি (http://localhost:3000)। আমার Chrome-এ http://localhost:3000/countries/saudi-arabia খোলো, ৩৯০px চওড়ায় পুরো পাতার screenshot নাও, আর handoff/public-site/wireframes/png/02-country-page.png-এর সঙ্গে মিলিয়ে পার্থক্যের তালিকা দাও। এই command-এ কোনো code বদলাবে না।
```
(route ও ছবির নাম পাতা অনুযায়ী বদলাবেন: `/` ↔ 01-home.png, `/jobs/driver` ↔ 03-job-page.png, `/agencies/al-islah` ↔ 04-agency-page.png, `/how-it-works` ↔ 05-steps-page.png, `/agencies/apply` ↔ 06-agency-apply.png। আসল route Change 00-এর সিদ্ধান্ত অনুযায়ী হবে।)

---

## ৪. ভুল ঠিক করার command

```text
Change 04-এর report-এ একটি জিনিস ঠিক নেই: [কী ঠিক নেই, এক-দুই লাইনে]। শুধু এটুকু ঠিক করো, অন্য কিছু ছোঁবে না; শেষে কী বদলালে বলো।
```

---

## ৫. নতুন chat-এ আবার শুরু করার command (session শেষ হয়ে গেলে)

```text
probashlink folder যুক্ত আছে। handoff/public-site/README.md-এর নিয়ম, DECISIONS.md-এর সিদ্ধান্ত আর CHANGELOG.md-এর শেষ entry পড়ে বুঝে নাও কোথায় থেমেছিলাম। তারপর COMMANDS.md-এর পরের Change করো—একবারে একটি, শেষে বাংলায় report ও CHANGELOG entry, আমার অনুমোদন ছাড়া পরেরটা নয়। নিয়ম আগের মতোই: test/lint/build/deploy/commit/npm install নয়; management/admin/AL-only scope/.env/lead_routing ছোঁয়া নয়; নীতি A।
```

---

## ৬. আমার কাছে তথ্য চাওয়ার সময় (Cowork নিজেই করবে, আপনি উত্তর দেবেন)

Cowork যেসব তথ্য চাইবে এবং আপনি তৈরি রাখলে কাজ আটকাবে না: কেন্দ্রীয় WhatsApp নম্বর; পাঁচ agency-র লাইসেন্স নম্বর, ইস্যুকারী, মেয়াদ, সরকারি যাচাইয়ের লিংক, অফিস ঠিকানা, logo; কোন agency কোন দেশে কী কাজে পাঠায়; "বিদেশ যাওয়ার ধাপ"-এর বাস্তব ধাপ ও কোন ধাপে টাকা লাগে (অঙ্ক নয়); দালাল-সতর্কতার লেখা; agency আবেদন এলে আপনাকে জানানোর পথ।
