# Staff Customer Chat: ছবি/PDF · লোকেশন · ভয়েস — পরিকল্পনা (খসড়া, অনুমোদনের অপেক্ষায়)

তারিখ: 2026-11-22 · লেখক: Claude (Fable 5.1) · অবস্থা: owner অনুমোদন (1+2+3 একসাথে); code লেখা হয়েছে, local mock-এ যাচাই; migration apply ও edge deploy এখনো হয়নি

## লক্ষ্য
Customer Chat-এর তিনটি জায়গায় (WhatsApp Cloud API/Messenger thread, স্টাফ গ্রুপ, Staff 1:1) composer-এ
📎 ছবি/PDF · 📍 লোকেশন · 🎤 ভয়েস পাঠানো, আর thread-এ সেগুলো WhatsApp-এর মতো দেখা (thumbnail, PDF card, map card, play-able audio)।

## এখন যা আছে (যাচাই করা)
- Official Meta queue: `lead_routing.official_meta_reply` (শুধু `body` text ১–১৯০০), `official_meta_queue_reply` (টেক্সট), `official_meta_queue_catalog` (অনুমোদিত catalog item: template/image/video/audio/document, Meta media id আগে থেকে আছে)।
- Dispatcher: edge `official-meta-inbox/send.ts` → Graph API `messages` (text / template / media-by-id)। Messenger: `messengerAttachmentPayload`।
- Inbound attachment: `official_meta_staff_attachment` → Graph media URL → Next route `/api/customer-chat/{company}/attachment/{id}` (download)।
- স্টাফ গ্রুপ: ছবি upload আছে (JPG/PNG/WebP, `group-image-*`), PDF/ভয়েস/লোকেশন নেই।
- পুরোনো AL ISLAH live chat-এ reusable: `ComposerTools.tsx`, `CameraCapture.tsx`, `attachment-delivery`, `location-delivery.ts` (WhatsApp native location / Messenger map link), `assistance-voice.ts` (ogg/webm যাচাই)।
- Staff 1:1 (`mahmuda_private.staff_direct_messages`): শুধু টেক্সট।

## নকশা (সংক্ষেপে)

### ধাপ 1 — Customer thread: queue-তে media/location/audio (Central migration + edge)
- `official_meta_reply` → নতুন nullable কলাম: `kind` (`text|image|document|audio|location`, default text), `media_path` (private bucket object), `media_mime`, `media_size`, `location jsonb` {lat,lng,name,address}; `body` nullable হয় যখন kind≠text (check constraint)।
- নতুন private bucket `official-meta-outbound/{agency}/{thread}/{request_id}.{ext}`; RLS নেই, শুধু service_role; RPC `official_meta_queue_media(p_agency,p_thread,p_key,p_kind,p_path,p_mime,p_size)` ও `official_meta_queue_location(…)`: একই consent/ownership/২৪-ঘণ্টা window check যা `official_meta_queue_reply` করে।
- Upload path: Next route `POST /api/customer-chat/{company}/upload` (Staff session, size ≤ ৪MB ছবি/PDF, ≤ ২MB অডিও, MIME sniff) → signed upload → RPC queue।
- Dispatcher `send.ts`: kind=image/document/audio → Graph `/{phone_id}/media` upload (ফাইল bucket থেকে পড়ে) → `messages` with media id; location → WhatsApp `type:'location'`, Messenger → map link text; ব্যর্থ হলে বিদ্যমান retry/uncertain নিয়ম।
- Rollback: কলাম drop নয়; RPC revoke + feature flag `OFFICIAL_META_MEDIA_SEND_ENABLED`।

### ধাপ 2 — UI (4টি file + নতুন ছোট component)
- Composer toolbar: 📎 (file picker + camera), 📍 (GPS বা lat/lng/label), 🎤 (press-and-hold MediaRecorder, waveform preview, cancel)। pending/error state আগের মতো।
- Thread: outbound ছবি thumbnail (lightbox), PDF card (নাম, size, download), map card (static preview + "Open in Maps"), audio bubble (play/pause, duration)।
- Inbound দেখা: বিদ্যমান attachment card → ছবি/অডিও inline, PDF card। সব bn/en, dark mode।

### ধাপ 3 — স্টাফ গ্রুপ ও Staff 1:1
- গ্রুপ: বিদ্যমান image pipeline-এ PDF ও audio MIME যোগ (policy + server), লোকেশন = টেক্সট map link। (`live-chat/*` file, আলাদা অনুমতি)
- 1:1: `staff_direct_messages`-এ `attachment_path/mime/size/kind` কলাম + bucket `staff-direct/{company}/…` + RPC বদল; edge `direct` view-তে upload ticket।

### ধাপ 4 — Mock ও যাচাই
- Mock proxy-তে media/location/audio echo (dev only) যাতে পেজে দেখানো যায়; তারপর real Central preview, worklist entry, release অনুমোদন।

## নিয়ম/ঝুঁকি
- Meta নিয়ম: free-form media শুধু ২৪-ঘণ্টা customer window-এ; বাইরে template ছাড়া পাঠানো যাবে না (UI-তে পরিষ্কার বার্তা)।
- Private bucket, signed URL ≤ ৫ মিনিট, কোনো public link নয়; ফাইল MIME sniff (PDF/JPEG/PNG/WebP/OGG/WebM)।
- Production migration + bucket = আলাদা অনুমোদন; `official-meta-inbox` edge redeploy লাগবে (এটি live পাঠানোর path, তাই প্রথমে preview-only flag)।
- Codex একই checkout-এ কাজ করছে; `send.ts`/`OfficialMetaHistory.tsx` ধরার আগে সমন্বয়।

## আকার
ধাপ 1: migration ~১৫০ লাইন + edge ~১২০ + Next route ~৮০ (১ session)। ধাপ 2: UI ~৩৫০ লাইন (১ session)। ধাপ 3: ~২০০ (১ session)। ধাপ 4: ছোট।

## owner-এর সিদ্ধান্ত
1. ধাপ 1+2 (customer thread) আগে, নাকি 1+2+3 একসাথে?
2. ভয়েস সর্বোচ্চ দৈর্ঘ্য (প্রস্তাব ২ মিনিট) ও ফাইল সীমা (ছবি/PDF ৪MB) ঠিক আছে?
3. লোকেশন: শুধু ফোনের GPS, নাকি অফিসের saved ঠিকানা তালিকাও?

## অগ্রগতি (06:30)
- Central migrations (apply হয়নি): `20261122063000_official_meta_staff_media.sql` (reply queue kind/media/location কলাম, bucket `official-meta-outbound`, RPC reserve/queue_media/queue_location, claim/staff_messages extended, outbound lookup) + rollback; `20261122070000_mahmuda_staff_direct_attachments.sql` (1:1 attachments, bucket `staff-direct-files`, write/read/file RPC) + rollback।
- Edge (deploy হয়নি): `official-meta-inbox/send.ts` (Graph media upload → messages, native location, Messenger attachment), `mahmuda-workspace/workspace.ts` (direct multipart upload, send_location, `direct-file` signed URL)।
- Next: `api/customer-chat/[company]/media` (upload, env `OFFICIAL_META_MEDIA_SEND_ENABLED`), `api/customer-chat/[company]/outbound/[id]` (stream), `thawabet/direct` multipart forward, `read-model` direct-file।
- UI: `ComposerAttachments.tsx` (📎 📍 🎤, draft preview, audio player, image lightbox, location card), customer thread ও 1:1 integration, group: ছবি+লোকেশন bar।
- Mock proxy: media/location/outbound/direct-media/direct-location/direct-file (memory only)।
- Defaults: ভয়েস ≤ ২ মিনিট/২MB, ছবি/PDF ≤ ৪MB, লোকেশন GPS + manual। Group PDF/ভয়েস নেই (bucket policy repo-তে নেই)।
- যাচাই: local mock-এ customer thread ও 1:1-এ ছবি/PDF/ভয়েস/লোকেশন bubble; ভয়েস রেকর্ডিং UI pane-এ mic blocked, আসল ডিভাইসে পরীক্ষা বাকি।

## Apply/Deploy (07:05, owner অনুমোদনে)
- `20261122070000_mahmuda_staff_direct_attachments` Central-এ applied: bucket `staff-direct-files` (private), write RPC এখন ৭-arg (p_payload), read RPC media/location ফেরত দেয়, `mahmuda_company_staff_direct_file` যোগ। পুরোনো ৬-arg write drop; live v17 gateway-র কল named-args হওয়ায় চলতে থাকে।
- `20261122063000_official_meta_staff_media` apply হয়নি: guard `OFFICIAL_META_INBOX_DEPENDENCY_MISSING` — Central-এ এখনো কোনো official_meta_* migration applied নেই (Codex-এর Official Meta rollout Protected Preview পর্যায়ে)। এটি সেই rollout-এর সাথে ক্রমানুসারে apply হবে; এর আগে customer thread-এ media/location backend live নয়।
- `official-meta-inbox` edge function Central-এ deployed নেই (Codex-এর activation বাকি), তাই deploy করিনি; repo source-এ `send.ts` আপডেট আছে।
- `central-mahmuda-workspace` (আমার v8) এখন Central-এ নেই — কেউ (সম্ভবত Codex cleanup) মুছেছে; central-srp/ayman/company আছে। owner-কে জানানো হয়েছে।
- `mahmuda-workspace` v18 deploy (live v17 + নতুন direct handler, direct-file view) agent দিয়ে চলছে।
