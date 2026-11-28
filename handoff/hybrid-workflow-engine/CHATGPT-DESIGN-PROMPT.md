# ChatGPT-কে দেওয়ার design prompt · Workflow board redesign (PROBASH LINK Master dashboard)

২৮ নভেম্বর ২০২৬ · Claude (Fable 5.1) · branch `claude/hybrid-workflow-engine`

## কীভাবে ব্যবহার করবেন (owner-এর জন্য)

1. ChatGPT-তে নতুন chat খুলুন — এমন model যাতে ছবি বানানো আর ফাইল/code ("Analyze") দুটো tool-ই আছে; spec-এর পালায় thinking variant নিন।
2. নিচের `PROMPT` অংশটা (রেখার নিচ থেকে শেষ পর্যন্ত) পুরোটা **message হিসেবে paste** করুন (ফাইল attach করবেন না — attach করা লেখা ChatGPT ওপর-ওপর পড়ে)। প্রথম উত্তরে ChatGPT শুধু বুঝেছে-কি-না বলবে, প্রশ্ন করবে আর plan দেবে — ডিজাইন নয়; পরের message-এ প্রশ্নগুলোর উত্তর দিন।
3. `handoff/hybrid-workflow-engine/design-brief-v2/` ফোল্ডারের ৬টা screenshot (`before-01` … `before-06`) একই message-এ attach করুন — prompt-এর শেষে প্রতিটার বর্ণনা আছে। ফাইলগুলো ৮০০ px চওড়া; মাপ ও shell-এর বর্ণনা prompt-এর ৩ নম্বর অংশে লেখা আছে, তাই বড় করে export করার দরকার নেই।
4. এক message-এ এক deliverable, এই ক্রমে:
   - "Go: deliverable A as text, all three directions." → চাইলে "Image for direction 2" (এক message-এ এক ছবি)।
   - "We take direction N, with these changes: … Build wb-02-board-alislah.html, the full file." → download করা ফাইলটা **নিজের browser-এ** খুলুন (শুধু chat-এর preview নয়), দুটো checkbox টিপে দেখুন, বদল লিখে পাঠান। তারপর একইভাবে wb-04, wb-01, wb-03, wb-05, wb-06।
   - "Now wb-copy.md." → "Now wb-spec.md, screen 1 of 3." (তারপর 2 of 3, 3 of 3) → "Now deliverable D."
5. ঠিক করার বাক্য: ফাইল মাঝপথে কেটে গেলে → "continue from line N, no recap"। বানানো field বা feature এলে → "Section 2a is the complete inventory: remove it or mark it NEW DATA." সংখ্যা গোল করলে বা বদলালে → "Use the distribution table and the labelled scenario exactly."
6. ChatGPT-র দেওয়া সব ফাইল (wb-01 … wb-06, wb-copy.md, wb-spec.md) আর শেষ chat-টা আমাকে (Claude) দিন। আমি এই checkout-এ `claude/hybrid-workflow-engine` branch-এ বাস্তবায়ন করবো।
7. (ঐচ্ছিক) ChatGPT-র উত্তর বাংলায় চাইলে PROMPT-এর একদম ওপরে এই লাইনটা বসান: "উত্তর বাংলায় দাও — শুধু file-এর নাম, code আর CSS token ইংরেজিতে থাকবে। নিচের brief ইংরেজিতে লেখা; তবু আমার সঙ্গে বাংলায় কথা বলবে।"
8. মনে রাখুন, আপনার ২৮ নভেম্বরের নিয়ম: Master dashboard / Workflow / Services / agency registry-র **code** শুধু Claude লেখে। তাই prompt-এ ChatGPT-কে শুধু design (HTML mockup, spec, অল্প কয়েকটা ছবি) দিতে বলা হয়েছে — repo-র code নয়।

ChatGPT-র ছবিতে বাংলা হরফ ভুল আসে; তাই prompt-এ মূল deliverable HTML mockup (বাংলা ঠিক আসে, দুই theme আর callout এক ফাইলেই), আর ছবি শুধু ৭A-র তিনটা direction-এ, ইংরেজি লেবেলে। প্রতিটা HTML ফাইল একটা নির্দিষ্ট scaffold থেকে শুরু হবে (prompt-এর ৭ নম্বর অংশে), যাতে token আর font সব ফাইলে এক থাকে।

---

## PROMPT (এখান থেকে copy করুন)

## READ FIRST

You are a senior product designer for operations software. Goal: redesign the three screens of PROBASH LINK's **Workflow board** (Master landing · Organization board · Stage queue) so they are calmer, simpler and more useful, **without changing what the board does or what data it has**. PROBASH LINK is used by Bangladeshi overseas-recruitment agencies that send workers to Saudi Arabia; the board tracks every worker's passport through eight stages: three paid stages (Medical, Takamol, Manpower) whose status comes from fee and service records and is read-only here, and five processing stages that staff move by hand.

Primary deliverable: self-contained HTML + CSS mockups (rules in section 7). Generated images only for the three quick directions in 7A. Work in stages, one deliverable per reply, in the order I ask for them. **In THIS reply do not design anything** — see "Your first reply" at the very end. Hard limits: no application code, no database changes, no new data fields or features (section 2a is the complete inventory), Bengali-first copy, only the design tokens in section 4.

Attached are six screenshots of the current board (described at the end). Read this whole brief before designing. Do not write application code and do not propose changes to the database; another engineer implements your design in an existing Next.js/React codebase with a fixed design-token system described below.

### 1. Who uses it and for what

| User | Daily question | Device |
|---|---|---|
| Master (platform owner, sees all organizations) | "Which organization needs me today? Where is work stuck or overdue?" | Laptop 1280–1440 px, sometimes phone |
| Agency Admin / HR staff (one organization, can edit) | "What must I do today, for whom? Move this passport to the next step. Show me this candidate's whole journey." | Office laptop, and phone (375 px) in the field |
| Agency view-only staff | "Where is this passport now?" | Phone and laptop |

Access today: all three routes are **Master-only**. `/admin/workflow`, `/admin/workflow/{organization}` and `/admin/workflow/{organization}/{stage}` are served inside the Master shell and refuse everyone else (agency staff are redirected to their own dashboard). The Agency Admin/HR and view-only rows above describe the people these same screens will serve in a later phase, inside the agency dashboard, which has a different shell that is not part of this brief. So: draw every screen in the Master shell; do not design an agency shell; but design the organization board and the stage queue so they still work when the Master-only parts are absent (the landing, the Organizations cards, the add-organization form, the backfill panel, the "Master দেখছেন / Viewing as Master" pill), and do not add staff-only features (personal task lists, assignments, notifications) — those need new data and belong in your "needs new data" list. The database and the board already know agency roles, so two role states exist and must appear in your component inventory: **editor** (primary action + "more" menu on each processing-stage row) and **view-only** (the same row with only the History control). Today the board header shows "সম্পাদনা করতে পারেন / Can edit" or "শুধু দেখা / View only" in place of the Master pill, and the queue shows no role indicator at all — decide where it lives on each screen. A **paid-stage queue** (Medical, Takamol, Manpower) is the same table with no action controls for anyone, only History; its subtitle reads "ফি সহ / Paid · এই ধাপের ফি ও status পুরোনো পেজ থেকে আসে / fee and status of this stage come from the legacy page" (AL ISLAH) or "ফি সহ / Paid · status central service order থেকে আসে / status follows the central service order" (other organizations).

### 1a. A working day (so the layout fits the work)

Office, Sunday–Thursday morning: the processing person opens MOFA & Finger, sees today's fingerprint appointments and the ones missed last week, and gathers the batch. Late morning, in the field: the same person stands at the fingerprint centre with a group of workers and a phone, finds each passport by number and marks it done, one after another, one-handed. Afternoon: Visa and Police rows move as the embassy and the police return results; flights are normally booked only after Manpower (BMET) is done. The three paid stages are handled on the fee pages by other staff; on this board they are read-only. The **Staff** on a row is the office person who owns that candidate's file and takes the worker's calls — one per passport, not per stage.

Calls: a worker or his family calls the office several times a week — find him by passport number or name and read the eight statuses and the next date aloud within seconds; the journey must be readable from the search result without a second screen. Search exists only by passport number or candidate name; a "my passports" filter by staff is a server change we can make — ask for it in your spec if the design needs it, do not assume it.


Volumes today: 5 organizations (AL ISLAH INTERNATIONAL · license RL-1628; SRP INTERNATIONAL · RL-33; THAWABET RECRUITING AGENCY · RL-1439; MAHMUDA GLOBAL; FLY AYMAN). More are added through a form, so nothing may be hard-wired to five. AL ISLAH has 522 active passports; the other four have 0 today and will grow. Design for the 522 case, not for 3 sample rows.

### 2. The domain, exactly

Eight stages, shown in this order (keys, Bengali label, English label, kind). The list and the order are data per destination country (today only Saudi Arabia, eight stages), so nothing may be hard-wired to eight any more than to five organizations. The order is for display and for the usual sequence of work; it is **not enforced**: every passport carries one independent status per stage, nothing moves automatically, and statuses are not monotonic. In the real AL ISLAH data Visa is done for 84 passports while OKALA is done for none (on launch day OKALA reads pending for all 522, because the old list has no OKALA column), Police Clearance is done for 175 while Takamol is done for 2, and Takamol is in progress for 221 while Medical is pending for 69. A passport is therefore not "at" one stage: do not design a funnel, a progress bar or a single-position stepper that implies it is, and treat "Visa done, OKALA pending" as normal, never as an error. Eight independent states shown side by side is the honest form. If you need one summary line per passport, use exactly "৫/৮ সম্পন্ন · পরের খোলা ধাপ: ওকালা" / "5/8 done · next open stage: OKALA", where "next open stage" is the first stage in order that is neither done nor not applicable; do not invent any other "current stage":

| # | key | বাংলা | English | kind |
|---|---|---|---|---|
| 1 | medical | মেডিকেল | Medical | paid |
| 2 | takamul | তাকামুল | Takamol | paid |
| 3 | police | পুলিশ ক্লিয়ারেন্স | Police Clearance | processing |
| 4 | mofa | মোফা ও ফিঙ্গার | MOFA & Finger | processing |
| 5 | okala | ওকালা | OKALA | processing |
| 6 | visa | ভিসা | Visa | processing |
| 7 | manpower | ম্যানপাওয়ার (BMET) | Manpower (BMET) | paid |
| 8 | ticket | ফ্লাইট / টিকিট | Flight / Ticket | processing |

Every passport has one status per stage:

| status | বাংলা | English | tone today |
|---|---|---|---|
| pending | অপেক্ষমাণ | Pending | muted |
| scheduled | নির্ধারিত (with a date) | Scheduled | amber |
| in_progress | চলছে | In progress | accent |
| done | সম্পন্ন | Done | green |
| failed | ব্যর্থ | Failed | red |
| not_applicable | প্রযোজ্য নয় | Not applicable | muted |

What these statuses carry on launch day (from the old list): Takamol *in progress* (221 rows) almost always has the note "Trade: WAREHOUSE WORKER" or "Trade: LOAD-UNLOAD WORKER" — the trade is the skill test the worker must pass and this note is the only place it is visible, so the Note column matters in the Takamol queue; Takamol *failed* = the old list's "FAILED…" value (test to be retaken); Takamol *not applicable* (3) = "NON-TAKAMOL (…)" (trade not under skill verification); the one Medical *failed* is UNFIT — the worker cannot travel until a re-medical, and because Medical is a paid stage the row has no action on this board; one MOFA *in progress* row carries "Unreadable schedule: SCHEDULED|…" (a typo in the old list that staff fix by rescheduling); OKALA rows get "Workflow ledger: Processing" when the old accordion moves them. Everywhere else the Note column is mostly empty — design it to collapse, not to reserve a wide empty column.


Derived flags per passport-stage: **overdue** (status is still *scheduled* and the date is before today — a row scheduled for today is "আজ / Today", not overdue, and pending or in-progress rows are never overdue), **stuck** (pending, scheduled or in progress for longer than the stage's stuck limit), **expiring** (done, and the stage's validity ends within 15 days, e.g. a medical certificate), **failed** (the status). The stuck and validity limits are per-stage data and are not set for any stage today, so Stuck and Expiring are 0 everywhere until the Master sets them; design their places anyway, and let them take no space while they are zero. Two consequences to design for: (1) "since" is the moment the status last changed *in this system*, and the backfill moves every row through the engine on one day, so on launch day every row's "since" is the backfill day — a weak signal for months; show it as a quiet secondary value ("২ দিন / 2 d"), not as the main sort key or urgency cue; (2) the office's real worry — a medical done but the visa not stamped inside the medical report's validity (about three months; on launch day 452 medicals done against 84 visas done) — cannot be computed from today's data, because the examination date lives only in the old list. Put "medical examination date → true expiry" at the top of your "needs new data" list and do not draw an "expires on" date for backfilled rows.

Rules that must survive the redesign:

- **Paid stages** (medical, takamul, manpower) are not edited on the board. Their status comes from the paid service order or, for AL ISLAH, from legacy fee pages. The board shows them read-only with a link "fee in legacy page" / "status follows the central service order".
- **Processing stages** are edited **only in the stage queue** (one screen per organization × stage). Each row has **one primary action** for its status and the rest behind a "more" menu:

| current status | primary action | other actions (menu) |
|---|---|---|
| pending | শুরু করুন / Start → in_progress | তারিখ দিন / Schedule (needs date) · সম্পন্ন / Mark done · ব্যর্থ / Mark failed (needs reason) · প্রযোজ্য নয় / Not applicable (needs reason) |
| scheduled | সম্পন্ন / Mark done (keeps the date) | শুরু করুন / Start · তারিখ বদলান / Reschedule (date, pre-filled with the current one) · তারিখ বাতিল / Cancel date → pending (reason) · Mark failed (reason) · Not applicable (reason) |
| in_progress | সম্পন্ন / Mark done | Schedule (date) · Mark failed (reason) · Not applicable (reason) |
| done | — | আবার খুলুন / Reopen → in_progress (reason) · ব্যর্থ / Mark failed (reason) |
| failed | আবার চেষ্টা / Retry → in_progress | অপেক্ষমাণ / Back to pending · Schedule (date) · Not applicable (reason) |
| not_applicable | ফিরিয়ে আনুন / Reopen → pending | — |

  The database requires a reason (note) when leaving *done*, when marking *failed* or *not applicable*, and when cancelling a date (scheduled → pending); it requires a date for Schedule and Reschedule (the editor opens with the row's current date filled in). Every other action may carry an optional note. Actions that need neither (Start; Mark done from scheduled or in progress; Retry; Back to pending; Reopen from not applicable) save on **one tap, with no confirmation dialog and no undo**, and the row updates in place — design for that (the row shows its new state at once; the reverse move is one tap away in the menu; the list keeps its scroll position and lets a row leave the Open list gracefully). There is no bulk "mark all done": each row is one change with its own history entry (you may propose bulk marking under "needs new data / new feature"). If someone else changed the row first, the save is refused with "এই row ইতিমধ্যে বদলেছে। পাতাটি আবার লোড করুন। / This row changed meanwhile. Reload the page." Keep the labels exactly, including that two different Bengali labels (আবার খুলুন, ফিরিয়ে আনুন) share the English word Reopen. These rules are enforced by the database; the design only has to make them obvious and quick.
- Every change is recorded in an **append-only history**: when, from → to, old date → new date, note, the source (নিবন্ধন / Intake, বোর্ড / Board, সার্ভিস অর্ডার / Service order, পুরোনো পেজ / Legacy page, ব্যাকফিল / Backfill, প্রভিশন / Provision) and who — today "who" is a user ID shown as its first 8 characters (for example `3f9a1c2e`), empty for some legacy entries; a readable name does not exist in the data (design the slot for a short name and put "actor display name" in your "needs new data" list). Two name fields are easy to confuse: **Staff** (queue column) is the office person responsible for the candidate's file, recorded at intake — not the person who made the last change; the **actor** of a history entry is that user ID. Do not draw staff names or avatars in history. History must stay reachable from the queue.
- Organizations are strictly separated. The Master sees all and gets a visible "Master দেখছেন / Viewing as Master" indicator; agency staff see only their organization. An organization can be *active*, *inactive* or *suspended*.
- AL ISLAH only, Master only: a **"Backfill from the legacy list"** panel on its board: button "Report দেখুন (dry run)" → report table (stage × status counts, plus a list of anomalies) → checkbox "I have read the report and approve bringing the Active passports into the engine" → "Apply". Keep this flow; you may restyle it.
- The Master can add an organization with a form (fields: ID slug, name, license, kind recruiting/travel, logo URL, colour). It may move to a better place, but it stays one simple form.
- The queue loads 50 rows at a time ("আরও দেখান / Load more"); search matches the passport number or the candidate name (applied on "দেখান / Show" or Enter); the status filter is fixed: **Open** (pending + scheduled + in progress — the default when the page opens), All, or one single status. Today rows come oldest-first by insertion, which after the backfill is simply the order of the old list: with the Open filter the MOFA & Finger queue shows 314 rows (seven pages), today's appointments buried among 298 pending, and its 208 done rows appear only under All or Done. Ordering is a server change we can make — specify in your spec the order you want for each filter; our default proposal: overdue (oldest date first) → scheduled today → scheduled later (by date) → in progress → pending, then by candidate name. A "Today" view is a presentation of the same data (scheduled rows with a date on or before today), not a new filter or field.
- Only some changes reach the old AL ISLAH page: Police done, pending or not applicable; MOFA & Finger done, scheduled, pending or not applicable; Visa done, pending or not applicable; Flight / Ticket done, pending or not applicable. OKALA, every failed or in-progress state, Visa scheduled and the paid stages are saved here only. The answer after a save is "সংরক্ষিত। / Saved." or, when the old page was updated as well, "সংরক্ষিত; AL ISLAH-এর পুরোনো পেজও হালনাগাদ হয়েছে। / Saved; the AL ISLAH legacy page is updated too." — never an error for a change that stays here.

Realistic AL ISLAH distribution to design with (522 passports):

| stage | pending | scheduled | in progress | done | failed | n/a |
|---|---|---|---|---|---|---|
| Medical | 69 | 0 | 0 | 452 | 1 | 0 |
| Takamol | 296 | 0 | 221 | 2 | 0 | 3 |
| Police Clearance | 347 | 0 | 0 | 175 | 0 | 0 |
| MOFA & Finger | 312 | 1 | 1 | 208 | 0 | 0 |
| OKALA | 522 | 0 | 0 | 0 | 0 | 0 |
| Visa | 408 | 0 | 30 | 84 | 0 | 0 |
| Manpower (BMET) | 512 | 0 | 9 | 1 | 0 | 0 |
| Flight / Ticket | 522 | 0 | 0 | 0 | 0 | 0 |

Notice what this real distribution lacks: Overdue is 0 everywhere (no scheduled date has passed), Stuck and Expiring are 0 everywhere (their per-stage limits are not set), the only Failed is 1 Medical (a paid stage) and the only Scheduled is 1 MOFA row with a future date. Design with **two scenarios, both required**:

| | overdue | stuck | expiring | failed | scheduled |
|---|---|---|---|---|---|
| **Launch day** (real: the table above, the week the backfill runs) | 0 | 0 (limit off) | 0 (limit off) | 1 (Medical, UNFIT) | 1 (MOFA, future date) |
| **Busy week** (fictional; label it "invented for illustration" in the files and the spec) | 3 (MOFA) | 0 | 0 | 3 (1 Medical, 2 Takamol) | 14 (MOFA: 3 overdue, 4 today, 7 later) |

For the busy week set MOFA & Finger to pending 298 · scheduled 14 · in progress 2 · done 208 (still 522) and Takamol to pending 294 · failed 2 (the rest unchanged); keep every other row as in the table, so each stage still sums to 522. Rule: when an exception count is zero, nothing red or amber appears anywhere on that screen, and a "Today" area collapses to one plain sentence ("আজ কোনো অ্যাপয়েন্টমেন্ট নেই / No appointments today") plus the next useful action. The other four organizations have 0 passports: show their real empty state; never fill them with sample numbers. Stuck and expiring appear only as state samples in the component inventory, never as page data.


Use fictional but realistic Bangladeshi candidate names (e.g. মোঃ রফিকুল ইসলাম, সুমন মিয়া) and passport numbers in the Bangladeshi format (two letters + seven digits, e.g. EB1234567). Never use real people.

### 2a. The only data you may show

Per passport: passport number · candidate name · destination country · staff (the office person who owns this candidate's file) · date added · (AL ISLAH) the old list's row id. Per passport-stage: status · one calendar date (see 2b) · since when it has this status · one free-text note (up to 500 characters) · (paid stages) the service order it follows. Per history entry: stage · from → to · old date → new date · note · who (a user ID, see above) · source · time. Per organization: name · license · mark (initials or logo, in its colour) · active / inactive · suspended · the flags "No engine config", "Rates not set: …", "Fees in legacy pages: …" · passports · per-stage counts (pending, scheduled, in progress, done, failed, not applicable, open, overdue, stuck, expiring); the form's kind (recruiting / travel) is stored but displayed nowhere today. Per stage: position · name · kind · the same counts. That is everything.

Not in the data (draw any of these only with a dashed outline and the tag "NEW DATA", and list them under "Needs new data"; never present them as existing): candidate photo, phone / WhatsApp number, trade or profession (visible only inside a Takamol note), Saudi employer / sponsor, visa number, batch or group, passport expiry, date of birth, appointment time of day, fingerprint centre, fee amounts, documents, per-stage staff, assignee, priority, SLA, comments.

### 2b. Dates and "today"

Every date is a calendar date in Asia/Dhaka with no time of day; there are no time slots (when staff know an appointment time they type it into the note — "needs new data" if you want a real field). What the date means depends on the stage: Medical — the medical-centre appointment (read-only here); MOFA & Finger — the fingerprint (Tasheer) appointment, the only stage that is routinely scheduled; Visa, when done — the visa issue date; Flight / Ticket, when done — the flight date; everything else normally has no date. Label the column per stage in the copy table ("ফিঙ্গার অ্যাপয়েন্টমেন্ট / Fingerprint appointment", "ভিসা ইস্যু / Visa issued", "ফ্লাইট / Flight", otherwise "তারিখ / Date"). "Today" is today's date in Dhaka; the office week is Sunday–Thursday, so use Sunday–Thursday dates in every sample.

### 2c. Sample data to use (fictional; all dates Asia/Dhaka)

Today in every mockup is Sunday 29 November 2026 (রবিবার, ২৯ নভেম্বর ২০২৬); the backfill ran on Thursday 26 November. Staff (fictional): রাকিব, তানভীর, নাসরিন. Use these as the first 12 rows of the MOFA & Finger queue (busy week, Open filter, in the proposed order):

| passport | candidate | status | date | note | staff | since |
|---|---|---|---|---|---|---|
| EB4471920 | মোঃ রফিকুল ইসলাম | নির্ধারিত · তারিখ পার | বুধ ২৫ নভে | Tasheer Dhaka, সকাল ৯:৩০ · ব্যাচ ১ | রাকিব | ২৬ নভে |
| EC2039184 | সুমন মিয়া | নির্ধারিত · তারিখ পার | বৃহঃ ২৬ নভে | Tasheer Dhaka, বেলা ১১:০০ | রাকিব | ২৬ নভে |
| EE7810236 | মোঃ জাহাঙ্গীর আলম | নির্ধারিত · তারিখ পার | বৃহঃ ২৬ নভে | — | তানভীর | ২৬ নভে |
| EF1192837 | শাহীন আহমেদ | নির্ধারিত · আজ | রবি ২৯ নভে | Tasheer Dhaka, সকাল ৯:০০ · ব্যাচ ২ | রাকিব | ২৬ নভে |
| EG5520371 | মোঃ নূর হোসেন | নির্ধারিত · আজ | রবি ২৯ নভে | ব্যাচ ২ | রাকিব | ২৬ নভে |
| EH3384710 | রুবেল হোসেন | নির্ধারিত · আজ | রবি ২৯ নভে | ব্যাচ ২ | রাকিব | ২৬ নভে |
| EJ9047125 | মোঃ সাইফুল ইসলাম | নির্ধারিত · আজ | রবি ২৯ নভে | — | তানভীর | ২৬ নভে |
| EB8827364 | আবু তাহের | নির্ধারিত | মঙ্গল ১ ডিসে | Tasheer Dhaka, সকাল ১০:০০ | তানভীর | ২৯ নভে |
| EC6613098 | মোঃ মিজানুর রহমান | নির্ধারিত | বুধ ২ ডিসে | — | নাসরিন | ২৯ নভে |
| EE2298471 | জসিম উদ্দিন | নির্ধারিত | বৃহঃ ৩ ডিসে | — | নাসরিন | ২৯ নভে |
| EF7730915 | মোঃ কামরুল হাসান | চলছে | — | Unreadable schedule: SCHEDULED\|202266-07-12 | রাকিব | ২৬ নভে |
| EG1104628 | হাবিবুর রহমান | অপেক্ষমাণ | — | — | নাসরিন | ২৬ নভে |

Rows 13 onward: pending, no date, no note, each with a new fictional name and a unique passport number. English mode shows the same rows with names transliterated (Md. Rafiqul Islam, Sumon Mia, …) and "Overdue / Today".

Journey, normal case — EF1192837 শাহীন আহমেদ: মেডিকেল সম্পন্ন · তাকামুল চলছে (Trade: WAREHOUSE WORKER) · পুলিশ ক্লিয়ারেন্স সম্পন্ন · মোফা ও ফিঙ্গার নির্ধারিত রবি ২৯ নভে · ওকালা অপেক্ষমাণ · ভিসা অপেক্ষমাণ · ম্যানপাওয়ার (BMET) অপেক্ষমাণ · ফ্লাইট / টিকিট অপেক্ষমাণ → "২/৮ সম্পন্ন · পরের খোলা ধাপ: তাকামুল".

Journey, non-monotonic case — EK3310572 মোঃ শহিদুল ইসলাম: মেডিকেল সম্পন্ন · তাকামুল সম্পন্ন · পুলিশ ক্লিয়ারেন্স সম্পন্ন · মোফা ও ফিঙ্গার সম্পন্ন · ওকালা অপেক্ষমাণ · ভিসা সম্পন্ন (ইস্যু বৃহঃ ১৯ নভে) · ম্যানপাওয়ার (BMET) চলছে · ফ্লাইট / টিকিট অপেক্ষমাণ → "৫/৮ সম্পন্ন · পরের খোলা ধাপ: ওকালা".

History for EF1192837 after today's visit (newest first): রবি ২৯ নভে · মোফা ও ফিঙ্গার: নির্ধারিত (২৯ নভে) → সম্পন্ন · বোর্ড · 3f9a1c2e — then the backfill block, all dated বৃহঃ ২৬ নভে, source ব্যাকফিল: মোফা ও ফিঙ্গার অপেক্ষমাণ → নির্ধারিত (২৯ নভে); তাকামুল অপেক্ষমাণ → চলছে · Trade: WAREHOUSE WORKER; পুলিশ ক্লিয়ারেন্স অপেক্ষমাণ → সম্পন্ন; মেডিকেল অপেক্ষমাণ → সম্পন্ন; and eight lines "— → অপেক্ষমাণ" (one per stage, written when the passport was created). Every backfilled passport's history begins with such a same-day block of 8–14 lines; group them visually (for example one collapsed line "ব্যাকফিল · ২৬ নভে · ৮ ধাপ / Backfill · 26 Nov · 8 stages") so the human entries stand out.


### 3. What exists now (see screenshots)

Routes: `/admin/workflow` (Master landing), `/admin/workflow/{organization}` (one organization's board), `/admin/workflow/{organization}/{stage}` (the stage queue). All three live inside the Master shell, which you reproduce but do not redesign; the attached screenshots are small (800 px wide), so build the shell from these numbers. At 1280 px: a 210 px navy sidebar (220 px from 1351 px up) with the brand block (logo + PROBASH LINK) at the top, five 11 px group captions — Master operations · Organizations & people · Customers & operations · Finance & reporting · Automation & system — with 13 px, 44 px-tall items, the current item "Recruitment & visa" highlighted; a 60 px top bar on the surface colour with a 1 px line below: hamburger · breadcrumb "Master / Workflow board" (board: "Master / Workflow board · AL ISLAH INTERNATIONAL"; queue: "Master / MOFA & Finger · AL ISLAH INTERNATIONAL") · a segmented বাংলা | English toggle · three display buttons (light / dark / system) · a bell · the avatar "M"; the content area starts 20 px from the sidebar and from the right edge, so the content column is **1030 px** wide; panels stack with 12 px gaps; a one-line footer "Agency records and ownership stay separate · PROBASHLINK · Master". At 375 px: no sidebar; a 62 px top bar with hamburger, logo, bell and avatar (language and theme live in the "More" drawer); content 347 px wide (14 px gutters, 17 px top); a fixed bottom tab bar, 65 px plus the safe area, with four tabs নিয়ন্ত্রণ / Control · কাজ / Work (active) · প্রতিষ্ঠান / Organizations · আরও / More, 20 px icons and 10 px labels; content needs 84 px of bottom clearance. Ignore the black "N" button at the bottom right of the screenshots: it is a developer tool, not part of the product.

**Screen 1 · Master landing.** Four KPI tiles (Active organizations, Passports, Open stage items, Overdue) → panel "Stages × organizations": a table with 8 stage rows, one column per organization (initials mark + short name), the open count in each cell and a small red overdue count, a Total column and a bottom Passports row (the matrix and the "Active organizations" tile count only *active* organizations; the Organizations cards below list all of them); clicking a cell opens that queue → panel "Organizations": cards with mark, name, license, three numbers (passports / open / overdue), status pills (Inactive, Suspended, No engine config, Rates not set, Fees in legacy pages) and an "Open board" button → panel "New organization" with the form.

**Screen 2 · Organization board.** Header with mark, name, license, a status pill (Active, Inactive or Suspended), an access pill ("Master দেখছেন / Viewing as Master"; for agency users later "সম্পাদনা করতে পারেন / Can edit" or "শুধু দেখা / View only") and a link "All organizations"; four KPI tiles (Passports, Open stage items, Overdue, Done); when something is unconfigured, one red sentence under the tiles: "rate ঠিক করা হয়নি: takamul, manpower · কেন্দ্রীয় সার্ভিসে ঠিক করুন / Rates not set: takamul, manpower · Set them in Central services" or "Engine config নেই: প্রভিশন আবার চালান। / No engine config: run provisioning again." → panel "Stages": one row per stage with a position circle, the name and its kind ("Paid · fee in legacy page" on AL ISLAH, "Paid" on any other organization, or "Processing"), four numbers (Pending, Scheduled, In progress, Done), an Exceptions column with red/amber pills (Overdue, Stuck, Expiring, Failed) or "—", and a chevron; the row opens the queue → (AL ISLAH, Master) the Backfill panel → panel "Fee stages" with link buttons to the legacy pages.

**Screen 3 · Stage queue.** Title "Stage · Organization", a subtitle with the kind and "Back to the board" → toolbar: status select, search box, "Show" button, row count → table: Passport (number bold, candidate name under it), Status pill (+ Overdue pill), Date, Note (truncated), Staff, Since, and on the right a History icon button, the primary accent button and a "more" chevron menu → when an action needs a date or reason, an inline editor opens below the table → History opens a drawer under the table with two lists: "All stages" (stage, status pill, date, note) and "History" (date, stage, from → to, source, actor, note).

**Screen 3 · states and messages that exist today** (there is no screenshot of a populated queue; this list stands in for it):

- Row anatomy: Passport cell = number 13 px bold over candidate name 11 px muted · Status cell = status pill 10 px, plus a red "তারিখ পার / Overdue" pill when the date has passed · Date · Note cut at 48 characters with the full text on hover · Staff · Since (the date the current status began) · actions cell = History icon button (the only icon-only control), the accent primary button, and a chevron "more" button opening a 190 px menu with the other actions. View-only users and paid stages get the History button alone.
- A primary action that needs no date or reason applies on one tap (see the rules in section 2). Actions that need a date or a reason, and every action out of *done*, open the **editor**: a soft-background block rendered **below the whole table and below "Load more"** (for row 3 of 50 it is off-screen), titled "EB1234567 · তারিখ দিন / Schedule", with a required Date input (pre-filled with the row's current date for Reschedule), a textarea labelled "কারণ (বাধ্যতামূলক) / Reason (required)" or "নোট (ঐচ্ছিক) / Note (optional)" (500 characters), and "বাতিল / Cancel" + accent "সংরক্ষণ / Save".
- Saving: during any save every primary button in the table, "Show", "Load more" and "Save" are disabled together (one global busy flag); the only motion is a spinning icon on "Show"; there is no skeleton. Feedback is one line of text **between the toolbar and the table**: "সংরক্ষিত। / Saved." or "সংরক্ষিত; AL ISLAH-এর পুরোনো পেজও হালনাগাদ হয়েছে। / Saved; the AL ISLAH legacy page is updated too."
- Errors use the same line in red: "এই row ইতিমধ্যে বদলেছে। পাতাটি আবার লোড করুন। / This row changed meanwhile. Reload the page." (someone else moved it first — design this as a row-level state if you can) · "এই পরিবর্তনের কারণ লিখুন। / Write why for this change." · "তারিখ দিন। / A date is required." · "এই অবস্থা থেকে ওখানে যাওয়া যায় না। / That move is not allowed from this status." · "এখানে লেখার অনুমতি নেই। / You cannot edit here." · "প্রতিষ্ঠানটি স্থগিত। / This organization is suspended." · "আবার সাইন ইন করুন। / Sign in again." · "রেকর্ড লোড হয়নি। / Records did not load." · "ইতিহাস লোড হয়নি। / History did not load."
- History drawer: opens below the table (same place as the editor) with a header "EB1234567 · candidate name" and "বন্ধ / Close"; left list "সব ধাপ / All stages" (eight rows: stage, status pill, date, note); right list "ইতিহাস (কে, কখন, কী থেকে কী) / History (who, when, from what to what)" (newest first, the latest 60 events: date, stage, from → to, date in brackets, source, actor ID, note). On phones the two lists stack.
- Toolbar: the status select applies on change (options "খোলা (অপেক্ষমাণ, নির্ধারিত, চলছে) / Open (pending, scheduled, in progress)", "সব / All", then each status); the search box (placeholder "পাসপোর্ট নম্বর বা নাম / Passport number or name") applies only on "দেখান / Show" or Enter; the counter reads "৫০ টি / 50 rows" with a "+" when more pages exist; "আরও দেখান / Load more" appends 50 rows.
- Queue empty state: one line, "এই ফিল্টারে কোনো পাসপোর্ট নেই। / No passports match this filter.", no action. Landing failure state: warning icon + "রেকর্ড এখনো লোড হয়নি। / Records have not loaded yet." + "আবার চেষ্টা / Retry".

**Facts for the information architecture:**

- The add-organization form already exists a second time on the Organizations view (`/admin?view=companies&scope=all`). The landing copy is a duplicate: you may remove it from the landing and link there, or keep one and say which.
- A suspended organization keeps its matrix column while it is active; on its board the Master sees the red "স্থগিত / Suspended" pill in the header and nothing else changes. Inactive organizations drop out of the matrix and the tiles but keep their card, with the red "নিষ্ক্রিয় / Inactive" pill.
- The backfill panel is always rendered for the Master on AL ISLAH, before and after the backfill. Before: title "পুরোনো তালিকা থেকে ব্যাকফিল / Backfill from the legacy list", an explanatory sentence, the button "Report দেখুন (dry run) / Show report (dry run)". After: an extra line "Engine-এ এখন: ৫২২ পাসপোর্ট। আবার apply করলে শুধু বদলানো status event হিসেবে উঠবে। / In the engine now: 522 passports. Applying again only records what changed." Design the before state (on an empty board it is the main call to action) and the after state (secondary). The dry-run report = the line "এটা শুধু report; কিছু লেখা হয়নি। / Report only; nothing was written.", a pill "Dry run" (later "Applied"), a line "Active পাসপোর্ট / Active passports: ৫২২ · ব্যতিক্রম / Anomalies: N", a stage × six-status table, an anomaly list "ব্যতিক্রম (passport id · ধাপ · কারণ) / Anomalies (passport id · stage · reason)" capped at 100 rows with "+N", then the approval checkbox and the accent "Apply করুন / Apply". Anomaly notes come in three kinds: "Skipped: passport number or name outside the engine format" (0 today), "Unreadable schedule: SCHEDULED|…" (1 today), "Scheduled date passed: 2026-10-02" (0 today) — design the list for 1 and for 40. After apply: "ব্যাকফিল সম্পন্ন। পাতাটি আবার লোড হচ্ছে। / Backfill done. Reloading the page."


**What is wrong with it (our own critique; you may disagree with reasons):**

1. Everything is a table of numbers; nothing shows where work piles up or which stage is furthest behind, so the Master cannot see at a glance *where* to look. (The stages are not a sequence — see section 2 — so the answer is not a funnel.)
2. Before the backfill the screens are a wall of zeros; the empty state does not say what to do next.
3. The same four KPI tiles repeat on two screens and say little ("Open stage items").
4. In the queue the candidate is secondary to the passport number and the action sits at the far right; the person's whole journey is hidden behind an icon.
5. Exceptions are tiny pills in a narrow column; overdue work does not stand out.
6. On phones (≤ 900 px) the stage rows hide the four numbers and the Exceptions pills, so overdue and failed work is invisible on a phone board; the hero numbers shrink to 28 px; the matrix needs horizontal scrolling with only the stage column pinned.
7. Two screens of explanatory sentences under titles do work the layout should do.

### 4. Hard constraints (keep every one)

**Design tokens (CSS variables; use these roles and values, no others):**

| role | light | dark |
|---|---|---|
| canvas (page) | `#f3f6fa` | `#0a1128` |
| surface (panel) | `#ffffff` | `#111b3a` |
| soft (one inset level inside a panel; also KPI background) | `#e9eff6` | `#182452` |
| line (1 px borders only) | `#dce4ee` | `#233061` |
| ink (text) | `#0b1533` | `#f5f8fc` |
| muted (labels, captions, table heads) | `#4b5b75` | `#b9c7da` |
| accent (one primary action per panel, active nav, links) | `#103f88` | `#00c8e8` |
| accent-soft | `#e6f4fc` | `#0e2a4a` |
| red / red-soft | `#b91c32` / `#fdecec` | `#f87171` / `#4a1518` |
| amber / amber-soft | `#9a4f00` / `#fff3d6` | `#fbbf24` / `#3d2a0a` |
| green / green-soft | `#047857` / `#dcf5ea` | `#34d399` / `#0b3b2e` |
| sidebar | background `#0b1533`, lines `#1f2d5c`, muted text `#a6bed1`, active mark `#00c8e8` | background `#060c22`, lines `#1a2650`, muted text `#a6bed1`, active mark `#00c8e8` |
| text on accent (button label, active segment, avatar) | `#ffffff` | `#0b1533` — never white on cyan |
| accent-hover | `#0b5cb8` | `#5eeaff` |
| focus ring (2 px outline, 3 px offset) | `#0b6dd1` | `#00c8e8` |

Known defect, do not copy it: today's dark-mode primary button on the board is white text on `#00c8e8` (about 2:1, failing AA). In dark mode every accent-filled control uses navy `#0b1533` text, as the shell's own avatar already does. The shell canvas and chrome are flat token colours today; keep them flat.

Font: the product sets one stack on everything, `'Hind Siliguri', 'Plus Jakarta Sans', sans-serif` (both loaded as local files), and Hind Siliguri carries Latin glyphs, so today Latin letters and digits render in Hind Siliguri too; Plus Jakarta Sans is only a fallback. Design with Hind Siliguri for both scripts so the mockups match the product; if you want Plus Jakarta Sans for Latin, show it as a separately labelled option — it is a font-stack change for the engineer, not a given. Status colours only for real states, never decoration. Organization colours appear only in the small logo mark. The accent appears on **one** primary action per panel. No gradients, no illustrations, no emoji, no icon-only buttons except History.

**Scales:** radius 6 px (chips, inputs, small buttons) · 8 px (cards, panels, rows) · 12 px (page-level containers, dialogs) · 999 px (pills); nothing else. Type sizes: 10 px captions and table heads (Latin text uppercase with +0.3 px tracking; Bengali has no case, so Bengali captions are plain 10 px — if 10 px Hind Siliguri fails legibility in your mockups you may set Bengali captions at 11 px and list that as a deviation; nothing else on the scale may change) · 11 px secondary · 12 px body · 13 px emphasized body · 15 px panel title · 17 px section title · 22 px page title · 38 px hero number. Space: 4 · 8 · 12 · 16 · 24; panel padding 16 (12 on mobile); grid gap 12. Bengali and English share a line only at 12 px+ with line-height ≥ 1.5.

**Page rules:** one page answers one question; at most four hero numbers per page; no empty furniture (never a disabled or "unavailable" control; a panel with nothing to show is not rendered); empty state = one plain sentence that says what is happening + one action; no card inside a card; tables and lists are compact by default; everything must work at 1280 px and at 375 px; light and dark both first-class; WCAG AA contrast; visible keyboard focus; touch targets ≥ 40 px on phones.

**Language:** every string is a Bengali / English pair, Bengali first. Counts and durations use Bengali digits in Bengali mode (৫২২, ৩ দিন). Identifiers never change script: passport numbers (EB4471920), licence numbers (RL-1628), organization IDs and old-list status texts stay in Latin letters and digits in both languages; a candidate's name is Bengali or Latin as entered. Dates are Asia/Dhaka calendar dates, never with a time; today the board renders "২৯ নভে, ২০২৬" / "29 Nov 2026" — you may change the format (for example weekday + date for appointments, "রবি ২৯ নভে" / "Sun 29 Nov", the year only when it is not the current one, and a relative chip "আজ / Today", "কাল / Tomorrow", "৩ দিন পার / 3 days overdue") and state it in the spec. No developer words in the UI (no "payload", "snapshot", "engine config", "legacy" — say "পুরোনো পেজ / old page"). Plain meanings for the words you must rename: "No engine config" = the organization's service-settings record is missing because provisioning did not finish (something like "সেটআপ অসম্পূর্ণ / Setup incomplete"); "Rates not set: medical, takamul" = no fee rate is entered in Central services for those paid stages, so no paid order can be created for them (it links to Central services); "Fees in legacy pages: medical, takamul, manpower" = this organization still settles those fees on its old pages and their status flows from there; "Open" = pending + scheduled + in progress; "Since" = the date the current status began; "Backfill" = the one-time import of AL ISLAH's Active passport list into the new board.

**Behaviour that must stay:** the queue is the only place a processing stage changes; one primary action per row; date and reason requirements above; history always one tap away; organization separation and the "Viewing as Master" indicator; the backfill flow; the add-organization form; paging and search in the queue.

### 5. What "better" means here (how your work will be judged)

- **Beautiful:** calm and consistent; one memorable element per screen; nothing decorative; equal care in light and dark.
- **Simple:** fewer things on each screen; the daily task reachable in at most two clicks or taps; nothing explained in a sentence that a layout could show; the three screens feel like one product.
- **Functional:** the Master sees where work is stuck across organizations in one glance; staff see today's work first; a passport's whole eight-stage journey is visible without leaving the queue; overdue / failed / expiring work is impossible to miss; the queue works one-handed on a phone with 522 passports.

How we judge, concretely (when these conflict: Functional > Simple > Beautiful):

1. Landing at 1280 × 800, first screenful without scrolling: every active organization, its largest open stage, every non-zero overdue and failed count, and one click to any board or queue.
2. Organization board: the stage with the most open work and every overdue / failed count visible without scrolling, at 1280 and at 375 — and on launch day (zero exceptions) the same screen reads calm, not broken.
3. From the board, a staff member reaches a row's primary action in at most two taps.
4. Queue at 375 × 812: at least six rows visible, the first row's primary action inside the lower half of the screen (thumb reach), and a passport's eight-stage journey visible without leaving the queue.
5. Every screen holds at 1280 and 375, light and dark, with nothing outside the token and scale tables.


### 6. Ideas you may use, improve or reject

- A per-organization **pipeline strip** (eight segments with counts) instead of, or in front of, the big matrix; keep the matrix as a secondary table view. Remember the segments are independent statuses, not a funnel: one stage's counts sum to the passports, and counts do not flow from one stage to the next.
- A **"Today" list** at the top of the organization board: scheduled today, overdue, failed.
- Queue rows that lead with the **candidate**, with a compact eight-dot journey indicator; the primary action within thumb reach on phones.
- The passport's journey as a **horizontal stepper** in a side panel or sheet that opens from the row, with history below it — eight independent states side by side, not a single current position.
- One set of hero numbers that answers the page's question instead of repeating Passports / Open / Overdue / Done.
- An empty state that says the next step ("Bring the Active passports in from the legacy list" for AL ISLAH; "Add the first passport" elsewhere).
- Move "Organizations" cards and the add-organization form to their own place if the landing becomes clearer.

Test every idea against both scenarios in section 2: on launch day the Today list holds no appointments, four organizations are empty, and most stages are mostly pending; in the busy week it holds seven appointments, three of them overdue. An idea that only looks good with invented exceptions is rejected — say so when you reject one.


### 7. Deliverables

**A. Three directions** (quick, divergent) — first as text only: for each direction five lines (the idea, what is removed, what is new, the biggest risk, who it serves best) plus a 6–8 line text wireframe of the organization board. Keep them genuinely different: at least one direction uses none of the ideas in section 6, and one keeps the matrix as the landing's main element; read section 6 only after sketching. Where you disagree with a point in "What is wrong with it", say so and keep that part. Then, only when I write "image for direction N", one generated image per reply: landscape 3:2, English labels only (never Bengali script in a generated image), a simplified shell is fine; layout and mood matter, not legible numbers. Images never stand in for B.

**B. The recommended direction, full fidelity, as HTML files (format below), one file per reply:**
1. `wb-01-master-landing.html` — Master landing, 1280 frame, launch-day data (the real distribution; four empty organizations).
2. `wb-02-board-alislah.html` — Organization board, AL ISLAH, busy-week scenario; `wb-03-board-alislah-backfill.html` — the same board in its before-backfill state (zeros) with the dry-run report open.
3. `wb-04-queue-mofa.html` — Stage queue, MOFA & Finger, Open filter, the first page of 50 rows (busy week, starting with the 12 sample rows of 2c), the journey/history panel open for one row.
4. `wb-05-board-mobile.html` and `wb-06-queue-mobile.html` — the board (launch day) and the queue (busy week) in the 375 frame with the mobile top bar and bottom tabs.

Every file carries both themes and its own numbered callouts through the scaffold's toggles, so there are no separate light or annotated copies.

**Format of B — HTML mockups (primary).** Rules for every file: starts with `<!doctype html>`; all CSS inline in one `<style>`; the only external resource is the Google Fonts link in the scaffold; **no `<script>` at all** (menus with `<details>` if needed; render the state I ask for statically, e.g. panel open, inline editor open); both themes in every file through the CSS variables and the checkbox toggle in the scaffold, dark by default; numbered callouts in the same file, hidden until the "Callouts" checkbox is on, with a legend list under the frame; a fixed, non-responsive frame (desktop `.frame{width:1280px;min-height:800px}`, mobile `.frame{width:375px;min-height:812px}`) containing the shell described in section 3; colours only through `var(--…)`; Bengali UI by default with the English strings in the copy table. These are design artifacts, not production code. Delivery: save the file with your file tool and give me the download link, and also show it in one code block. If a file is cut off I will write "continue from line N": resume exactly there, no recap. Do not change the token values. Start every file from this scaffold:

```html
<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>wb-02 · Organization board · AL ISLAH</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
<style>
:root{--canvas:#0a1128;--surface:#111b3a;--soft:#182452;--line:#233061;--ink:#f5f8fc;--muted:#b9c7da;--accent:#00c8e8;--accent-hover:#5eeaff;--on-accent:#0b1533;--accent-soft:#0e2a4a;--focus:#00c8e8;--red:#f87171;--red-soft:#4a1518;--amber:#fbbf24;--amber-soft:#3d2a0a;--green:#34d399;--green-soft:#0b3b2e;--sidebar:#060c22;--sidebar-line:#1a2650;--sidebar-muted:#a6bed1}
html:has(#theme:checked){--canvas:#f3f6fa;--surface:#ffffff;--soft:#e9eff6;--line:#dce4ee;--ink:#0b1533;--muted:#4b5b75;--accent:#103f88;--accent-hover:#0b5cb8;--on-accent:#ffffff;--accent-soft:#e6f4fc;--focus:#0b6dd1;--red:#b91c32;--red-soft:#fdecec;--amber:#9a4f00;--amber-soft:#fff3d6;--green:#047857;--green-soft:#dcf5ea;--sidebar:#0b1533;--sidebar-line:#1f2d5c;--sidebar-muted:#a6bed1}
*{box-sizing:border-box}
body{margin:0;background:var(--canvas);color:var(--ink);font:12px/1.5 "Hind Siliguri","Plus Jakarta Sans",sans-serif}
:focus-visible{outline:2px solid var(--focus);outline-offset:3px}
.mockbar{position:sticky;top:0;z-index:9;display:flex;gap:16px;padding:8px 16px;background:#000;color:#fff;font-size:12px}
.callout{display:none;place-items:center;width:18px;height:18px;border-radius:999px;background:#ff3d00;color:#fff;font-size:11px;font-weight:700}
html:has(#callouts:checked) .callout{display:inline-grid}
.legend{display:none;max-width:1280px;margin:16px auto}html:has(#callouts:checked) .legend{display:block}
.frame{width:1280px;min-height:800px;margin:0 auto;display:flex;background:var(--canvas)}
/* screen CSS below: tokens only; radius 6/8/12/999; type 10–38 as in section 4 */
</style></head><body>
<div class="mockbar"><label><input type="checkbox" id="theme"> Light theme</label><label><input type="checkbox" id="callouts"> Callouts</label><span>wb-02 · 1280×800</span></div>
<div class="frame"><!-- sidebar · main (top bar + content) --></div>
<ol class="legend"><!-- 1. decision and its reason … --></ol>
</body></html>
```

**C. Design spec** — `wb-spec.md`, written after the HTML files and matching them, delivered in three replies (one screen each, then the shared parts), so that an engineer can implement it without asking you anything. Fixed headings per screen: Purpose (the one question it answers) · Layout grid at 1280 / 900 / 640 / 375 · Components used (name → anatomy; states default / hover / focus / loading / empty / error; a state that cannot occur is omitted, never shown disabled) · Interactions (trigger → what changes on screen → how an error reads) · Dark-mode notes · Accessibility (focus order, labels, the contrast pairs used). Shared parts: Component inventory · Needs new data · Trade-offs (what this design makes harder).

**Copy table** — its own reply, `wb-copy.md`: one Markdown table in a code block, columns `id | screen | element | বাংলা | English | note`. Reuse every string from sections 2 and 3 verbatim (stage names, statuses, actions, sources, messages); mark new strings `NEW` in the note. Bengali digits inside Bengali strings (৫২২, ২৫ নভে), Latin digits in English; identifiers stay Latin in both; no transliteration; button labels at most 20 characters per language. Before sending, check that every visible string in the HTML files is in the table and no row is unused; list mismatches under the table instead of silently changing one side.

**D. "কী বদলালো, কেন" — a list of at most 12 bullets in Bengali for the owner**, each one change and its reason in one sentence.

**Rules for your output:** section 2 is the complete inventory of stages, statuses, actions, data (2a) and messages — keep every name and string exactly as written, and draw anything not in 2a dashed with the tag NEW DATA; density is part of the design: wb-04 shows the first page of 50 rows of the Open filter (counter "৫০ টি +", 314 open items in MOFA & Finger) with 50 different fictional names and unique passport numbers, the Stages × organizations table shows all five organizations, and every count on every screen matches the scenario it is labelled with (each stage sums to 522 — no rounded, repeated or invented numbers); no emoji, no gradients, no decorative illustration, no lorem ipsum; no production code; explain trade-offs honestly, including what your design makes harder.

### 8. The attached screenshots

- `before-01-matrix-desktop-dark.jpg` — Master landing at 1280, dark: KPI tiles, the Stages × organizations table, the start of the Organizations cards.
- `before-02-agency-board-desktop-dark.jpg` — AL ISLAH board at 1280, dark: header, KPI tiles, the Stages rows (all zeros because the backfill has not run yet).
- `before-03-stage-queue-desktop.jpg` — MOFA & Finger queue at 1280, dark: title, toolbar, empty state ("No passports match this filter"). There is no light screenshot of the queue; use before-06 for the light palette.
- `before-04-matrix-mobile-dark.jpg` — Master landing at 375, dark: tiles in two columns, the table needs horizontal scrolling, bottom tab bar.
- `before-05-agency-board-mobile-dark.jpg` — AL ISLAH board at 375, dark: header, tiles, stage rows with numbers hidden.
- `before-06-matrix-desktop-light.jpg` — Master landing at 1280, light theme, for the light palette in context.

The numbers in the screenshots are zeros because the data migration into the new engine has not been applied yet; design with the distribution and the two scenarios in section 2. The screenshots are scrolled views, not whole pages (before-01 cuts the Organizations cards and the New organization form, which follow below), and the desktop files are only 800 px wide; use them for the shell and the current layout, and take every measurement from section 3.

## Your first reply (this turn only)

1. Restate in at most 10 lines what you will design, for whom, and what must not change.
2. List every question you need answered; assume nothing.
3. Propose the order of the mockups and a one-line idea per screen. No images, no HTML yet.

Then stop and wait for my go-ahead.
