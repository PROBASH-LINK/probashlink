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
