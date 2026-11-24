# Sprint 27 — Frontend Complete / Backend Deferred by Owner

## সংশোধিত পরিধি

বিদ্যমান [Customer Portal-এর আমার অর্ডার](http://localhost:3000/medical/customer?view=orders) অংশে বাংলা মেডিকেল অগ্রগতি যোগ হয়েছে। গ্রাহক একই Order ID, সেশন, নেভিগেশন ও ডিজাইন ব্যবহার করেন। চারটি ধাপ ক্রমানুসারে আবেদন সম্পন্ন, মেডিকেল প্রক্রিয়াধীন, ফলাফলের অপেক্ষায় এবং ফলাফল প্রকাশিত। নতুন মেডিকেল backend-এর নির্দেশ মালিক পরে দেবেন।

## অগ্রগতি ও ফলাফল

- সার্ভারে সংরক্ষিত নিজের অর্ডার পাওয়া গেলে **আবেদন সম্পন্ন** বর্তমান ধাপ। পেমেন্ট, নথি, বরাদ্দ বা অ্যাপয়েন্টমেন্ট থেকে ক্লিনিক্যাল অগ্রগতি অনুমান করা হয় না।
- **চার ধাপের নমুনা দেখুন** খুলে পৃথক কৃত্রিম UI-তে প্রতিটি ধাপ দেখা যায়। এখানে ধাপ বাছলে অর্ডার বা ক্লিনিক্যাল অবস্থা বদলায় না।
- নমুনার **ফলাফল প্রকাশিত** ধাপে **নমুনা ফলাফল দেখুন** খোলা যায়। বিদ্যমান Customer API সক্রিয় সেশন এবং একই প্রতিষ্ঠানের নিজের Order ID মেলায়। বিদ্যমান release guard দিয়ে নমুনার বর্তমান প্রকাশিত revision ও নির্দিষ্ট গ্রাহক যাচাই হয়। UI-তে কৃত্রিম নমুনার চিহ্ন এবং নিজের Order ID থাকে।
- সাধারণ result URL, অননুমোদিত অর্ডার ও অপ্রকাশিত sample ফেরত আসে না। Private, no-store প্রতিক্রিয়া এবং বিদ্যমান সেশনের মেয়াদ বহাল আছে। ফলাফল বন্ধ করলে, ধাপ বা অর্ডার বদলালে এবং ট্যাব আড়াল হলে নমুনা ফলাফল সরানো হয়।
- **অফিসিয়াল WhatsApp সহায়তা** প্রকাশিত কেন্দ্রীয় যোগাযোগের ঠিকানা ব্যবহার করে। স্বয়ংক্রিয় বার্তা, prefill, Order ID বা চিকিৎসার তথ্য লিংকে যায় না। বিদ্যমান পোর্টালের সহায়তা ফর্ম রাখা হয়েছে। লোকাল পরীক্ষায় লিংক যাচাই হয়েছে। Provider readiness বা বাস্তব delivery এই Sprint-এর পরীক্ষার বাইরে।

## মালিকের পরবর্তী নির্দেশের অপেক্ষায়

Medical Processing backend, appointment automation, medical provider integration, sample collection, clinical verification ও result processing, deadline ও escalation, agency conversion automation এবং নতুন migration পরবর্তী নির্দেশের অপেক্ষায়। ক্লিনিক্যাল, আর্থিক, নথির ও agency/sector অনুমতির বিদ্যমান সীমা বহাল আছে। Production-এ প্রকাশ, hosted migration, বাস্তব ক্লিনিক্যাল কাজ, আর্থিক লেনদেন বা WhatsApp বার্তা এই হস্তান্তরে ঘটেনি।

## যাচাই

Sprint 26-এর বিদ্যমান গ্রহণযোগ্যতা `a8557b415abd`-এ ১৩১/১৩১ regression, ৮টি Chromium ব্যবহারপ্রবাহ, ৩৬টি লেআউট ও production-mode ৯/৯ route deny। Sprint 27-এর অ্যাপ্লিকেশন revision `10015489da7b`। বর্তমান পরিবর্তনের প্রাসঙ্গিক সেশন, ফলাফল অনুমতি, Customer Portal, Finance, assignment ও private document regression-এ **৩৭/৩৭ পাস**, কোনো পরীক্ষা বাদ যায়নি।

- Chromium-এ আসল লোকাল API দিয়ে পাঁচটি ব্যবহারপ্রবাহ পাস। সাধারণ অর্ডার ও প্রকাশিত নমুনার দৃশ্য ৩২০, ৩৯০, ৭৬৮ ও ১২৮০ px-এ মোট আটটি লেআউট পাস। বিচ্ছিন্ন Chromium checkout-এর ৩,২৯১টি tracked path-এর content ও mode যাচাইকৃত অ্যাপ্লিকেশন revision-এর সঙ্গে মিলেছে।
- Next.js production build, আলাদা TypeScript check ও আটটি পরিবর্তিত JS/TS/TSX ফাইলের ESLint পাস। Production-mode-এ preview flag দিয়েও Customer Portal ও result route-এর ৩/৩ অনুরোধ HTTP ৪০৪।
- Primary loopback-এ Homepage, Login, Customer order/support, Finance এবং Guided Photo HTTP ২০০। সেশন ছাড়া result URL HTTP ৪০১।
- পূর্ণ browser evidence, build ও test log এবং changed-file inventory shared workspace-এর `output/medical-sprint27-local/`-এ রাখা হয়েছে.

## দায়িত্ব ও হস্তান্তর

Primary agent পোর্টাল, read-only fixture authorization, review ও integration করেছে। `permissions` বিদ্যমান clinical/ownership guard ও প্রকাশিত WhatsApp গন্তব্য পরীক্ষা করেছে। `control` isolated Chromium ও responsive acceptance পরিচালনা করেছে। পরবর্তী অনুমোদিত কাজ মালিকের Medical Processing Backend Workflow পাওয়া গেলে তার প্রমাণ ও প্রকাশের নিয়মের সঙ্গে এই UI-র সংযোগ পর্যালোচনা করা।
