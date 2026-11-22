# PROBASH LINK · কেন্দ্রীয় যোগাযোগ

২০ নভেম্বর ২০২৬। Phase ১–৫-এর পরিবর্তন `/Users/miraj/probashlink`-এর স্থানীয় সোর্সে সংরক্ষিত আছে। বাস্তবায়ন শেষ হওয়ার পর আলাদা সেশনে তিন চ্যানেলের Inquiry থেকে Staff Inbox পর্যন্ত পথ নমুনা তথ্য দিয়ে পরীক্ষা করা হয়েছে। অস্থায়ী স্থানীয় ডেটাবেসে ১৮টি migration ও অ্যাপের TypeScript পরীক্ষা পাস করেছে। প্রথমবার পাঁচটি টেস্ট ব্যর্থ হয়েছিল। সেগুলো সংশোধনের পর একই ২৯টি টেস্ট স্থানীয়ভাবে আবার চালানো হয়েছে। **২৯টি পাস, ০টি ব্যর্থ, ০টি বাদ।** [সম্মিলিত পরীক্ষার রিপোর্ট](../../output/phase1-5-local-test-20261120/RESULT.md) · [২৯টি টেস্টের সরাসরি ফল](../../output/phase1-5-local-test-20261120/regression-rerun.tap)

এই পরিবর্তনগুলোর production migration ও deploy বাকি। অফিসিয়াল Messenger Page-এর অনুমতি ও subscription, SRP-এর অনুমোদিত Staff mapping এবং নতুন WhatsApp প্রাপকের বাস্তব delivery receipt-ও এখনও মুলতুবি। নিচে প্রতিটি ধাপের বাস্তবায়নকালীন বিবরণ রাখা হয়েছে।

## স্থানীয় ডেমো

[Phase 4 · All agencies](http://localhost:3000/upgrade-preview/all-agencies) বিদ্যমান Master রিপোর্টে পাঁচ এজেন্সির স্থানীয় নমুনা দেখায়। [আজ · AL ISLAH · WhatsApp](http://localhost:3000/upgrade-preview/all-agencies?agency=alislah&channel=whatsapp&period=today) খুলে **নতুন অনুসন্ধান** ঘরের **২** চাপলে ওই দুটি নমুনা Inquiry দেখা যায়। সময় পাল্টালে তালিকা ও CSV একই নির্বাচনের তথ্য নেয়। রিপোর্টটি ব্রাউজারের স্মৃতিতে চলে।

[ওয়েবসাইটের নমুনা ফর্ম](http://localhost:3000/upgrade-preview/website-inquiry) থেকে কাজ ও পছন্দের এজেন্সি বেছে একটি নমুনা Inquiry তৈরি করা যায়। একই ট্যাবে Staff Inbox-এর লিংক খুললে সেই Inquiry দেখা যায়। নমুনা Staff দায়িত্ব নিয়ে উত্তর লিখলে গ্রাহকের রসিদে উত্তরটি দেখা যায়। এই ডেমো browser sessionStorage ব্যবহার করে। এজেন্সির পছন্দ ফাঁকা রাখলে ডেমোতে AL ISLAH দেখায়। আসল Staff roster ও round-robin মূল অ্যাপের database ব্যবহার করে।

[Staff-এর নমুনা Inbox](http://localhost:3000/upgrade-preview/staff-inbox)-এ WhatsApp ও Messenger কথোপকথনের উদাহরণ এবং ডেলিভারি স্ট্যাটাস আছে। নমুনা রুটগুলো শুধু স্থানীয় development server-এ খোলে। এই checkout-এর বিদ্যমান dev process `localhost:3000`-এ চলছে। পাতা খুলে দেখা বা কোনো ফর্ম জমা দেওয়া হয়নি।

## কোন অংশ কোথায়

| অংশ | সোর্স | কী বদলেছে |
|---|---|---|
| Jobs ও Website Inquiry | `src/components/market/{DiscoveryShared,SupportContact,MarketplaceInquiryForm,MarketContactConfig,PublicMarketLayout}.tsx`, `src/components/market/central-catalog.server.ts`, `src/app/api/marketplace/inquiries/route.ts` | দেশ, কাজ, বিষয় ও এজেন্সির পছন্দ ফর্মে যায়। নতুন Inquiry ও পরের বার্তা পৃথক করা হয়েছে। একই জমা আবার চেষ্টা করলে request ID বজায় থাকে। গ্রাহক নিজের browser session-এর রসিদে প্রশ্ন ও প্রকাশিত উত্তর দেখেন। বিদ্যমান Inquiry-তে WhatsApp যুক্ত করতে সম্মতি ও একবার ব্যবহারযোগ্য সংযোগ লাগে। |
| Meta | `supabase/functions/marketplace-channel/{handler,marketplace-messenger,page-subscription}.ts`, `supabase/functions/ai-channel/index.ts` | অফিসিয়াল Page-এর private message ও Staff-এর reply একই কথোপকথনে বাঁধা। পুনরায় আসা event, signed echo এবং message ID-ভিত্তিক receipt সামলানো হয়েছে। কেন্দ্রীয় WhatsApp sender-এ বিদ্যমান receiver ও Staff-এর ownership check ব্যবহৃত হয়। |
| AI ও বরাদ্দ | `supabase/functions/marketplace-channel/{marketplace-agent,marketplace-interest}.ts` ও নিচের handover migration | বাংলা/ইংরেজি, Master-প্রকাশিত বিষয়, স্পষ্ট এজেন্সি পছন্দ, বিদ্যমান Agency ও Staff round-robin। অস্পষ্টতা বা মানব সহায়তার অনুরোধে একই Inquiry-তে সংক্ষিপ্তসারসহ handover থাকে। উপযুক্ত Staff না থাকলে অপেক্ষমাণ থাকে। প্রকাশিত তালিকা চাইলে উত্তরটি গ্রাহকের জানা পছন্দ অনুযায়ী সর্বোচ্চ ছয়টি বিষয় বা দেশ দেখায়। Staff দায়িত্ব নিলে পরবর্তী স্বয়ংক্রিয় উত্তর বন্ধ থাকে। |
| Staff ও Master | `src/app/management/lead-inbox/[company]/{AssignedInbox,ConversationHistory}.tsx`, `src/app/api/lead-routing/inbox/[company]/route.ts`, `src/app/admin/lead-routing/{CommunicationMonitor,HandoverQueue,MessengerOwnershipReview}.tsx`, `src/app/api/admin/communication/route.ts`, `src/lib/master-dashboard/control-center.ts` | Staff-এর জন্য উৎস, ইতিহাস, দায়িত্ব নেওয়া ও উত্তর। Agency Admin-এর জন্য অনুমোদিত Agency view। Master-এর জন্য agency, staff, অপেক্ষমাণ Inquiry, handover এবং message status। পুরোনো Messenger কথোপকথনের মালিকানা অনির্ধারিত থাকলে Master তালিকায় রেফারেন্স, সময় ও অবস্থা দেখা যায়। **Recheck original thread** একই provider event মূল মালিকের মূল কথোপকথনে আছে কি না মেলায়। প্রমাণ না মিললে ইভেন্টটি অপেক্ষমাণ থাকে। URL/API-তে বিদ্যমান `company` identifier সামঞ্জস্যের জন্য থাকে। |
| ডেমো | `src/app/upgrade-preview/{website-inquiry,staff-inbox}/`, `scripts/lead-routing/website-communication-demo.mjs` | একই ট্যাবের নমুনা website–Staff কথোপকথন এবং স্বতন্ত্র Meta নমুনা। বিদ্যমান loopback website fixture-এর জন্য নতুন website RPC যোগ করা হয়েছে। |

## Provider ও configuration

| সংযোগ | কোথায় | যা প্রয়োজন |
|---|---|---|
| ProbashLinkBD Messenger | Central Supabase → Edge Function Secrets | `PROBASHLINK_MARKETPLACE_PAGE_TOKEN`, `PROBASHLINK_MARKETPLACE_PAGE_APP_SECRET`, `PROBASHLINK_MARKETPLACE_PAGE_VERIFY_TOKEN`। শেষটি অন্তত ১৬ অক্ষরের random secret। নির্দিষ্ট Page ID `1444015505466912`। token প্রদানকারী Meta app ভিন্ন হলে তার public ID `PROBASHLINK_MARKETPLACE_PAGE_APP_ID`-তে দিতে হবে। |
| কেন্দ্রীয় WhatsApp | Central Supabase → বিদ্যমান sender settings এবং Edge Function Secrets | `WHATSAPP_ACCESS_TOKEN` অথবা receiver-এর বিদ্যমান bound token, `META_WHATSAPP_APP_SECRET`, `WHATSAPP_VERIFY_TOKEN` অথবা বিদ্যমান server-side সমতুল্য। নম্বর **+880 1321-586501**, Phone Number ID **1316430438228100**, AL ISLAH INTERNATIONAL · RL-1628। callback আগের `/functions/v1/ai-channel/meta`। |
| AI | Central Supabase → Edge Function Secrets অথবা আগে থেকেই সুরক্ষিত AI configuration | `OPENAI_API_KEY` অথবা বিদ্যমান `ai_openai_config`। প্রকাশিত বিষয়গুলিই matching-এর উৎস। রোস্টার বা গ্রাহকের অভিপ্রায় মডেল থেকে তৈরি হয় না। |
| ওয়েবসাইট ও কর্মী | Vercel → Project Settings → Environment Variables | বিদ্যমান Central URL, public key, server-only `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET` এবং communication, Staff Inbox ও reply switches। প্রকাশ্য Messenger লিংকের জন্য `PROBASHLINK_MARKETPLACE_PAGE_ENTRY=enabled` ও Central-এ সফল Page enrollment দুটিই লাগে। সংশ্লিষ্ট নাম `.env.example`-এ আছে। |

Server-side credential-এর বর্তমান মান বা উপস্থিতি এই ধাপে দেখা হয়নি। আগের প্রকাশের নথিতে Website ও নতুন WhatsApp Inquiry চালু ছিল। ProbashLinkBD Page-এর credentials, জনসাধারণের বার্তার জন্য `pages_messaging` access এবং webhook subscription তখন বাকি ছিল। [আগের প্রকাশের রেকর্ড](../../output/central-communication-routing-20261120/RESULT.md)

## ভবিষ্যৎ প্রকাশের ক্রম

1. Central-এর বিদ্যমান communication schema-এর পরে ক্রমানুসারে `supabase/migrations/20261121002200_marketplace_message_delivery.sql`, `20261121003000_marketplace_human_handover.sql` এবং `20261121003100_marketplace_web_thread_and_page_binding.sql` প্রয়োগ করতে হবে। এগুলো বার্তাভিত্তিক status, মানব হস্তান্তর, session-bound website thread এবং Page enrollment যোগ করে।
2. নতুন `marketplace-channel` এবং সংশ্লিষ্ট website/Inbox কোড একই প্রকাশে লাগে। নতুন handover migration চালুর পরে পুরোনো marketplace worker Social reply পাঠাতে পারে না। নতুন worker চালু হলে নতুন অনুমোদিত মেসেজ পাঠানোর পথ খোলে। বিদ্যমান hosted `ai-channel` v77 একই WhatsApp receipt RPC ব্যবহার করে। এই পরিবর্তনের জন্য পুরো পুরোনো receiver checkout দিয়ে সেটি প্রতিস্থাপন করার প্রয়োজন নেই। Meta callback-এর public Edge ingress-এ JWT gateway setting বিদ্যমান Meta-সামঞ্জস্যপূর্ণ অবস্থায় লাগে। webhook-এর নিজের HMAC, operator-এর service credential ও Staff-এর নিজস্ব JWT আলাদাভাবে প্রযোজ্য।
3. Meta-তে এই Page-এর জন্য callback `https://qxuxaymcsrjpzjserwzd.supabase.co/functions/v1/marketplace-channel/page` এবং একই Verify Token লাগে। App ও Page উভয় স্তরে ব্যবহৃত ক্ষেত্র `messages`, `messaging_postbacks`, `message_echoes`, `message_deliveries`, `message_reads`। অন্য এজেন্সির active callback যদি একই app-এ থাকে, অফিসিয়াল Page-এর জন্য উপযুক্ত dedicated app configuration নিতে হবে। [Meta app subscriptions](https://developers.facebook.com/docs/graph-api/reference/app/subscriptions/) · [Page subscribed apps ও প্রয়োজনীয় permission](https://developers.facebook.com/docs/graph-api/reference/page/subscribed_apps/)
4. Page challenge সম্পন্ন হলে server-side operator `POST /functions/v1/marketplace-channel/page-subscription` ব্যবহার করতে পারেন। এটি token-এর app ও Page, `pages_messaging`, `pages_manage_metadata`, active callback এবং subscribed fields মিলিয়ে অফিসিয়াল Page-এর subscription সম্পূর্ণ করে। আগে থেকে থাকা ক্ষেত্র সংরক্ষিত থাকে। Public messaging-এর App Review বা Advanced Access Meta-তে আলাদাভাবে সম্পন্ন করতে হয়। Website-এর public Messenger লিংকটি এই অনুমোদনের পরে চালু করার জন্য রাখা হয়েছে। [Meta Page webhooks](https://developers.facebook.com/docs/graph-api/webhooks/getting-started/webhooks-for-pages/)

Meta API উত্তর গ্রহণ করলে Inbox-এ গ্রহণের অবস্থা দেখা যায়। পরের `sent`, `delivered`, `read` বা `failed` receipt যে মেসেজের, সেই মেসেজেই প্রযোজ্য। ইতিমধ্যে provider-এ পাঠানো মেসেজ Staff takeover-এর পরে প্রত্যাহার করা যায় না।

### Phase 3 ও Phase 4-এর স্থানীয় migration ক্রম

Phase 1-এর communication ও handover migration এবং Phase 2-এর চারটি migration (`20261121004000` থেকে `20261121004300`) পূর্বনির্ভরতা। এর পরের ক্রম নিচে দেওয়া হলো।

1. `20261121005000_phase3_assigned_inquiry_work.sql` — বরাদ্দকৃত Inquiry, কাজের অবস্থা ও ঢাকা-সময়ের Follow-up।
2. `20261121005100_phase3_staff_dispatch.sql` — Staff উত্তর পাঠানোর সময় বরাদ্দ ও অনুমতির শর্ত।
3. `20261121006000_phase4_inquiry_facts.sql` — কাজ সম্পন্ন হওয়ার ইতিহাস, সক্রিয় Follow-up শেষ করা এবং Staff-এর পাঠানো উত্তরের প্রমাণ।
4. `20261121006100_phase4_master_monitor.sql` — Master-এর এজেন্সি রিপোর্ট, একই ফিল্টারের Inquiry তালিকা এবং রোস্টার অনুযায়ী অপেক্ষার কারণ।
5. `20261121006200_phase4_routing_rules.sql` — Staff-এর ধারণক্ষমতা ও নিয়ম পরিবর্তনের ইতিহাস।

Master Dashboard-এর **All agencies** অংশে সময়, এজেন্সি ও চ্যানেল বেছে সংখ্যা খুললে সংশ্লিষ্ট Inquiry পাওয়া যায়। একই ফিল্টার ও রিপোর্টের সময় CSV-তেও ব্যবহৃত হয়। পরবর্তী অনুমোদিত প্রকাশে রিপোর্টের সঙ্গে Staff Inbox, `marketplace-channel` ও `ai-channel`-এর সংশ্লিষ্ট পরিবর্তন প্রয়োজন। পুরোনো রেকর্ডে Staff-এর পাঠানো নিশ্চিত হলেও সঠিক সময় অনুপস্থিত থাকতে পারে। সেগুলো সময়ভিত্তিক প্রথম উত্তরের গড়ে অন্তর্ভুক্ত হয় না। এই ধাপে migration প্রয়োগ বা যাচাই চালানো হয়নি।

## Phase 5 · পরিচয়, নোটিফিকেশন ও বার্তা পুনরুদ্ধার

স্থানীয় কোডে Master Dashboard → All agencies → **চ্যানেলের ব্যর্থ বার্তা ও ইভেন্ট** থেকে ব্যর্থতার কারণ, সময় ও সংশ্লিষ্ট Inquiry খোলা যায়। কোনো inbound ইভেন্ট পাঁচবারেও সফল না হলে Master সেটি আবার প্রক্রিয়া করার সারিতে রাখতে পারেন। জমা দেওয়ার পর Meta-র উত্তর হারিয়ে গেলে একই বার্তা স্বয়ংক্রিয়ভাবে আবার পাঠানো বন্ধ থাকে। আগের পাঠানোর রেকর্ডের সঙ্গে স্বাক্ষরিত রসিদ মিললে অবস্থা বদলায়।

Staff Dashboard-এর ঘণ্টা ও **অনুসন্ধানের নোটিফিকেশন**, এবং Staff Inbox-এ নিজের বরাদ্দ, গ্রাহকের বার্তা, AI হস্তান্তর ও সময় পেরোনো Follow-up দেখা যায়। অপেক্ষমাণ Inquiry-তে নির্দিষ্ট এজেন্সি থাকলে সেই Agency Admin বরাদ্দের অবস্থা ও কারণ খুলতে পারেন। এজেন্সি অনির্ধারিত থাকলে Master-এর বিদ্যমান অপেক্ষমাণ তালিকা প্রযোজ্য।

Phase 4-এর `20261121006200`-এর পরে Central-এ প্রযোজ্য ছয়টি migration নিচের ক্রমে রাখা হয়েছে।

| ক্রম | Migration | কাজ |
|---|---|---|
| ১ | `20261121007000_phase5_inquiry_identity_consent.sql` | যাচাইকৃত পরিচয়, চ্যানেলের সম্মতি, STOP ও বাতিলযোগ্য বার্তা |
| ২ | `20261121007100_phase5_inbox_access.sql` | অনুমোদিত অনুসন্ধান, ব্যক্তিগত নোট ও ইতিহাস, বর্তমান বরাদ্দে উত্তর সংরক্ষণ |
| ৩ | `20261121007200_phase5_signed_event_recovery.sql` | স্বাক্ষরিত event একবার গ্রহণ ও সীমিত পুনঃপ্রক্রিয়াকরণ |
| ৪ | `20261121007300_phase5_channel_failure_review.sql` | অনিশ্চিত উত্তর, রসিদ মিলানো ও Master-এর ব্যর্থতার তালিকা |
| ৫ | `20261121007400_phase5_inquiry_notifications.sql` | দায়িত্বভিত্তিক নোটিফিকেশন ও ব্যবহারকারীভিত্তিক পড়ার রেকর্ড |
| ৬ | `20261121007500_phase5_master_inquiry_history.sql` | Inquiry-র সময়ক্রম, বরাদ্দ, Staff-এর দায়িত্ব গ্রহণ ও উত্তরের অবস্থা |

একই প্রকাশে `supabase/functions/marketplace-channel/`, `supabase/functions/ai-channel/`, বিদ্যমান `/api/cron/marketplace-communication` এবং সংশ্লিষ্ট Website, Staff ও Master কোড লাগে। মূল ফাইলগুলির মধ্যে রয়েছে `MarketplaceInquiryForm.tsx`, `AssignedInbox.tsx`, `InquirySearch.tsx`, `inbox-work.ts`, `work-inbox.ts`, `InquiryNotifications.tsx`, `ChannelFailures.tsx` ও `InquiryTimeline.tsx`।

ছয়টি migration অপ্রয়োগকৃত। মালিকের নির্দেশে Phase 5-এর কোনো পরীক্ষা, QA, অডিট, পরীক্ষামূলক Lead বা মেসেজ, লাইভ যাচাই কিংবা deployment করা হয়নি। আগের প্রকাশের রেকর্ডে অফিসিয়াল Messenger Page-এর credentials, permission ও webhook subscription, SRP-এর অনুমোদিত Staff mapping এবং নতুন কেন্দ্রীয় WhatsApp প্রাপকের live delivery receipt বাকি ছিল।
