# handoff/public-site — PROBASH LINK public website: ছবি ও command

তৈরি: ১৯ নভেম্বর ২০২৬ (রাত), Claude। মালিকের সিদ্ধান্ত অনুযায়ী নীতি A।

## এই folder-এ কী আছে

| পথ | কী | কার জন্য |
| --- | --- | --- |
| `wireframes/png/00-flow.png` | গ্রাহকের পথ ও lead-এর প্রবাহ (এক ছবিতে) | engineer, যে কোনো AI agent |
| `wireframes/png/01-home.png` … `06-agency-apply.png` | ছয় পাতার wireframe (390px, রং ছাড়া, বাংলা) | Change 04–09-এর reference |
| `wireframes/html/*.html` | একই wireframe-এর standalone HTML (browser-এ খোলা যায়; লেখা বদলাতে চাইলে) | আপনি / designer |
| `PUBLIC-SITE-SPEC.md` | কী বানাতে হবে—scope, সিদ্ধান্ত, পাতা, data model, WhatsApp handoff, routing, acceptance | coding agent (English) |
| `COMMANDS.md` | ১৩টি command (00–12), একবারে একটি paste করার জন্য; প্রতিটিতে "কী হবে / কী দেখবেন" বাংলায় | আপনি → Codex / Claude Code |
| `COWORK-COMMANDS.md` | Cowork (Claude desktop app) দিয়ে বানাতে চাইলে: শুরুর command, পরের Change, preview, ভুল ঠিক, নতুন chat-এ resume | আপনি → Cowork |
| `DECISIONS.md`, `CHANGELOG.md` | (কাজ শুরু হলে agent তৈরি করবে) আপনার সিদ্ধান্ত ও প্রতিটি Change-এর log | সবার জন্য |

Live উৎস: brief doc (claude.ai artifact "PROBASH LINK — Business Brief") ও wireframe canvas (claude.ai artifact "PROBASH LINK — Wireframe")। PNG-গুলো canvas থেকে export করা—canvas বদলালে PNG পুরোনো হয়ে যাবে।

## কীভাবে শুরু করবেন

1. এই folder repo-তে রাখুন: `probashlink/handoff/public-site/` (এখানেই আছে)।
2. Codex বা Claude Code-এ repo খুলে `COMMANDS.md`-এর **Change 00** paste করুন। এটি কোনো code বদলায় না—শুধু report দেয়।
3. Report-এর "Decisions needed before Change 01" তালিকার উত্তর দিন (ঐ report file-এর নিচে বা SHARED-HANDOFF.md-এ লিখে রাখুন)।
4. তারপর Change 01, 02, 03 … ক্রমে; প্রতিটি শেষে "কী দেখবেন" মিলিয়ে অনুমোদন।
5. Change 11 (routing) শুধু design—apply বা live wiring আপনার আলাদা "go" ছাড়া নয়।

## সিদ্ধান্তের log (১৯ নভেম্বর ২০২৬)

| সময় | সিদ্ধান্ত |
| --- | --- |
| রাত ~০২:৩০ | ৮ প্রশ্নের উত্তর: শুধু WhatsApp; agency আবেদন form; বাংলা+English; agency জমা দেয়, মালিক approve/publish; AL ISLAH অন্যদের মতো; খরচ শুধু WhatsApp-এ; recruiting ও travel একইভাবে। agency-বাছাই: তখন নীতি B (শুধু দেশ-কাজ, সর্বদা round robin)। |
| রাত ~০২:৪০ | নীতি B-তে agency পাতা = শুধু যাচাই—নিশ্চিত। |
| রাত ~০৩:২৫ | Business Brief v2 (PDF) পর্যালোচনার পর **নীতি A**: গ্রাহক চাইলে যোগ্য agency বাছবেন; না বাছলে round robin। agency পাতায়ও WhatsApp button (Ref-এ agency)। wireframe, brief ও এই handoff নীতি A অনুযায়ী। |

এখনও খোলা (v2 থেকে): একই দেশ-কাজে অন্য agency চাইলে নতুন Inquiry না transfer; আয়/commission; সেবার সময়সীমা (প্রথম উত্তর, follow-up)। এগুলো Change 11-এর design-এ প্রশ্ন হিসেবে থাকবে।

## আপনাকে যা দিতে হবে (code-এর আগে বা সঙ্গে)

- কেন্দ্রীয় WhatsApp নম্বর (env `NEXT_PUBLIC_PROBASHLINK_WA_NUMBER`)।
- পাঁচ agency-র লাইসেন্স নম্বর, ইস্যুকারী, মেয়াদ, সরকারি যাচাইয়ের লিংক, অফিস ঠিকানা, logo; কোন agency কোন দেশে কী কাজে পাঠায়।
- "বিদেশ যাওয়ার ধাপ" পাতার বাস্তব ধাপ ও কোন ধাপে টাকা লাগে (অঙ্ক নয়)।
- দালাল-সতর্কতার লেখা; হোমের hero বাক্য (চাইলে wireframe-এর লেখাই)।
- agency আবেদন এলে আপনাকে জানানোর পথ (email / WhatsApp / internal task)।

## নিয়ম (সব command-এ লেখা আছে)

এক change = এক scope · test/lint/build আপনি না বললে নয় · deploy নয় · commit নয় · management/admin/medical/Takamol, AL-only scope, বিদ্যমান data, `.env*`, `lead_routing` (Change 11-এর review-only design ছাড়া) ছোঁয়া নয় · ব্যবসার তথ্য বানানো নয়—`[placeholder]`।
