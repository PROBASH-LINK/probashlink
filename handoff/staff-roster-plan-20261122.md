# Staff roster + 1:1 staff chat — পরিকল্পনা (খসড়া, অনুমোদনের অপেক্ষায়)

তারিখ: 2026-11-22 · লেখক: Claude (Fable 5.1) · অবস্থা: A+B code লেখা হয়েছে (owner অনুমোদন 05:00), শুধু local mock-এ যাচাই; migration apply/edge deploy হয়নি

## লক্ষ্য
Customer Chat পেজের "স্টাফ গ্রুপ" channel-এ WhatsApp-এর মতো: বাম কলামে একই agency-র staff-দের তালিকা (+ "স্টাফ গ্রুপ"),
কোনো staff-এ click করলে ডানে তার সাথে 1:1 thread ও উপরের header-এ তার নাম/initial/পদ। মোবাইলে list → thread → back।

## এখন যা আছে (যাচাই করা)
- Group chat: `mahmuda_private.staff_group_messages`; client → `/api/companies/{company}/read-model?view=group` ও
  `/api/companies/{company}/group` (POST) → company "workspace" edge function (`business.edgeUrl('workspace')?view=group`)।
- Roster-এর উৎস: `mahmuda_private.memberships` (auth_user_id, access_role, active, verified_at) ⟂ `mahmuda.staff_list` (name, username)।
  Staff-এর জন্য roster পড়ার কোনো RPC/view নেই; `app_master_staff_directory` শুধু master-এর জন্য।
- 1:1 staff chat: কোনো টেবিল/RPC নেই।
- UI: `CustomerChat.tsx` এখন বিদ্যমান `StaffGroup` component embed করে; `OfficialMetaHistory`-র list/thread/composer design প্রস্তুত।

## প্রস্তাব (ধাপে ধাপে, প্রতিটি আলাদা অনুমোদনযোগ্য)

### ধাপ A — Roster (read-only, migration ১টি)
- নতুন RPC `public.app_company_staff_roster(p_company text)` (security definer, caller = সেই company-র active+verified membership, নইলে empty):
  ফেরত দেয় `user_id, name, username, role, last_seen_at(null আপাতত)`; শুধু same-company, active, verified সদস্য; owner/master লুকানো থাকবে কি না → owner সিদ্ধান্ত।
  কোনো phone/email/salary নয়।
- UI: Staff Group channel-এ বাম list = ["স্টাফ গ্রুপ"] + roster; click → header-এ নাম/initial/পদ; thread এখনো group (1:1 নেই)।
- Rollback: `drop function`। কোনো টেবিল বদল নেই।

### ধাপ B — 1:1 staff chat (migration ১টি + edge/API)
- টেবিল `mahmuda_private.staff_direct_messages(id, company, sender_user_id, recipient_user_id, body, created_at, read_at)`,
  index (company, least/greatest pair, created_at)। RLS: sender বা recipient নিজে, এবং দুজনই active membership।
- RPC/edge view: `view=direct&peer=<user_id>` list/send/read (group-এর `workspace` edge function-এর মতো)।
- Realtime: company schema-র postgres_changes, filter recipient = me।
- UI: `OfficialMetaHistory`-র bubble/composer visual দিয়ে নতুন ছোট `StaffDirectThread` component (data logic আলাদা file-এ)।
- Rollback: drop table/function; feature flag `COMPANY_DIRECT_CHAT_ENABLED`।

### ধাপ C — Polish
unread count, "last message" preview list-এ, typing/online নয় (data নেই)।

## ঝুঁকি / শর্ত
- Agency isolation: সব query company-bound; cross-company roster ফাঁস হলে গুরুতর, তাই RPC-তে company check বাধ্যতামূলক + test।
- Production migration = আলাদা অনুমোদন; প্রথমে local/preview, তারপর worklist-এ entry, go-live শুধু owner-এর "go live"-এ।
- Codex session একই checkout-এ `CustomerChat.tsx` ও release (PR #11/#12) নিয়ে কাজ করছে; একসাথে লিখলে পরিবর্তন হারাতে পারে।
  শুরুর আগে কে কোন file ধরবে ঠিক করা দরকার।

## অনুমানিক আকার
A: migration ~৬০ লাইন + UI ~১২০ লাইন (১ session)। B: migration ~১২০ লাইন + edge/API ~১৫০ + UI ~২০০ (২ session)। C: ছোট।

## owner-এর কাছে প্রশ্ন
1. ধাপ A দিয়ে শুরু ঠিক আছে? owner/master কি roster-এ দেখাবে?
2. 1:1 chat (ধাপ B) এখনই লাগবে, নাকি আগে roster + group?
3. roster কোন company-তে: শুধু mahmuda, নাকি সব isolated company?

## অগ্রগতি (05:10)
- Migration + rollback: `supabase/migrations/20261122053000_mahmuda_staff_roster_direct.sql`, `supabase/rollbacks/…` (Central-এ apply হয়নি)।
- Edge: `supabase/functions/mahmuda-workspace/workspace.ts` → views `staff-roster`, `direct` (GET) + `handleCompanyDirect` (POST); redeploy বাকি।
- Next API: `thawabet/read-model` (peer, views), নতুন `thawabet/direct`, router-এ `direct`।
- UI: `StaffDirectory.tsx`, `staff-directory.ts`; `CustomerChat.tsx` group channel → StaffDirectory।
- Mock: `src/app/api/customer-chat/mahmuda/mock/route.ts`-এ in-memory roster/direct (dev only)।
- বাকি: Central migration apply (আলাদা অনুমোদন), edge deploy, destination projection, অন্য company, real-data test, release।

## Deploy (05:35, owner অনুমোদনে)
- Central migration `mahmuda_staff_roster_direct` applied (তালিকায় আছে); RPC ACL `{postgres,service_role}`; টেবিল RLS on, grant নেই।
- Edge deploy: `mahmuda-workspace` v17, `central-mahmuda-workspace` v8 — live bundle-এর উপর শুধু roster/direct অংশ যোগ (repo-র unreleased drift deploy হয়নি)। v17-এ দুটি emoji escape literal-এ normalize হয়েছে (আচরণ এক)।
- SQL smoke test: staff actor → roster ১১ জন (নাম সহ); direct_read দুই staff-এর মধ্যে খালি thread, peer নাম/role ঠিক।
- Local TESTER account mahmuda company workspace route-এ আগে থেকেই 403 (group view-ও), তাই browser থেকে live roster দেখা যায়নি; আসল staff login দরকার।
