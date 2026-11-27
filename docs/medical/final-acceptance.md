# Batch 03 · চূড়ান্ত গ্রহণযোগ্যতা

**Sprint 30 — Local Integration & QA Complete.**

**Batch 03 — Authorized Local Scope Complete / Medical Processing Backend Deferred by Owner.**

| Sprint | স্থানীয় গ্রহণযোগ্যতা | প্রমাণ |
|---|---|---|
| 21 · Foundation | scoped Medical architecture, চার দায়িত্বের প্রবেশপথ ও তিন নথির নিয়ম | [Sprint 21](sprint-21.md) |
| 22 · Customer | তিন ধাপের আবেদন, location, service, একই Order ID, retry, support এবং নিজস্ব রেকর্ড | [Sprint 22](sprint-22.md) |
| 23 · Partner | স্বাধীন যাচাই, license, coverage ও availability, scoped Partner registry | [Sprint 23](sprint-23.md) |
| 24 · Assignment | ছয় ভৌগোলিক স্তর, capacity, confirm/expiry, পুনর্বণ্টন, পূর্ব Partner access প্রত্যাহার | [Sprint 24](sprint-24.md) |
| 25 · Documents | তিন mandatory slot, camera ও gallery, private revisions, correction এবং স্বয়ংক্রিয় completion | [Sprint 25](sprint-25.md) |
| 26 · Finance | versioned quote, fixed-precision BDT, একই Order ID, receipt, payable, settlement, refund ও পৃথক actor | [Sprint 26](sprint-26.md) |
| 27 · Frontend | Frontend Complete / Backend Deferred by Owner | [Sprint 27](sprint-27.md) |
| 28 · Marketing/Meta | খসড়া, scoped attribution, সম্মতি ও opt-out, স্থানীয় Official Meta proof | [Sprint 28](sprint-28.md) |
| 29 · Management | Manager/Master, ব্যতিক্রম ও অভিযোগ, customer confirmation, expiry, audit | [Sprint 29](sprint-29.md) |
| 30 · Integration | locally verified exact application and synchronized VS Code source | [Sprint 30](sprint-30.md) |
| UI/UX Enhancement | গৃহীত লোকাল UI/UX প্রমাণ ও নতুন targeted recheck | [UI/UX](ui-ux-enhancement.md) |

গ্রাহকের অনুমোদিত চারটি ধাপ **আবেদন সম্পন্ন**, **মেডিকেল প্রক্রিয়াধীন**, **ফলাফলের অপেক্ষায়**, **ফলাফল প্রকাশিত**। স্বয়ংক্রিয় সময়সূচি, clinical processing, provider integration, sample collection, clinical result publication ও agency conversion-এর বিস্তারিত backend স্থগিত। দেশব্যাপী geography dataset প্রকৃত সক্রিয় Partner coverage মাপে না।

## লোকাল প্রবেশপথ

| উদ্দেশ্য | URL |
|---|---|
| Foundation · গ্রাহকের আবেদন, অর্ডার ও সহায়তা | [Medical](http://localhost:3000/medical) · [Customer](http://localhost:3000/medical/customer) · [আবেদন](http://localhost:3000/medical/customer?view=apply) · [অর্ডার](http://localhost:3000/medical/customer?view=orders) |
| Partner · নথি, Camera ও Manager review | [আবেদন](http://localhost:3000/medical/partners/apply) · [Dashboard](http://localhost:3000/medical/partners/dashboard) · [নথি](http://localhost:3000/medical/partners/documents) · [Guided Photo](http://localhost:3000/medical/partners/documents/camera) · [বরাদ্দ](http://localhost:3000/medical/partners/manager/assignments) · [নথি review](http://localhost:3000/medical/partners/manager/documents) |
| Finance · receipt, settlement ও Maker/Checker/Poster | [গ্রাহক](http://localhost:3000/medical/finance/customer) · [Partner](http://localhost:3000/medical/finance/partner) · [Operations](http://localhost:3000/medical/finance/operations) · [Manager](http://localhost:3000/medical/finance/manager) · [Master](http://localhost:3000/medical/finance/master) |
| Marketing · AI ও Official Meta | [Marketing](http://localhost:3000/marketing-dashboard/medical) · [Analytics](http://localhost:3000/marketing-dashboard/medical/analytics) · [Coverage](http://localhost:3000/marketing-dashboard/medical/geography) · [AI routing](http://localhost:3000/marketing-dashboard/medical/routing) · [Notifications](http://localhost:3000/marketing-dashboard/medical/automation) · [অভিযোগ](http://localhost:3000/marketing-dashboard/medical/complaints) |
| Manager ও Master | [Manager](http://localhost:3000/medical/operations) · [আজকের অর্ডার](http://localhost:3000/medical/operations/orders) · [Action Center](http://localhost:3000/medical/operations/review) · [ব্যতিক্রম](http://localhost:3000/medical/operations/exceptions) · [Audit](http://localhost:3000/medical/operations/audit) · [Master](http://localhost:3000/admin/medical) · [Configuration](http://localhost:3000/admin/medical/configuration) |

## Release সীমা

Gate A **VERIFIED LOCAL**। B **BLOCKED**। C **PENDING**। D **DEFERRED BY OWNER**। E **PENDING**। Production domain-এর বর্তমান deployment source read-only মিলেছে। বাস্তব Medical identity, Storage, RLS, payment, provider, Business ও clinical approval আলাদা। Exact release PR, commit/tree, SQL list and hash, rollout window, sole operator ও targeted rollback চূড়ান্ত হলে নতুন Owner approval নিতে হবে। [Release readiness](release-readiness.md) · [Rollback](rollback-plan.md)
