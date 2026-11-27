import 'server-only';
import { readMedicalMarketingView } from './marketing-store';
import {
  inOperationalSnapshot,
  ref,
  sourceEvents,
  type OperationalSnapshot,
  type OpsRow,
} from './operations-sources';
import {
  operationsPaths as paths,
  type OperationsActor,
  type OperationsAutomation,
  type OperationsMetric,
  type OperationsPartner,
  type OperationsReport,
} from './operations-report-types';
const retained = 'সংরক্ষিত ইতিহাস';
const current = 'পর্যবেক্ষণের সময়কার অবস্থা';
type Unit = OperationsMetric['unit'];
function metric(
  key: string,
  label: string,
  value: number | null,
  unit: Unit,
  source: string,
  definition: string,
  drilldown: string,
  period = retained,
  numerator: number | null = null,
  denominator: number | null = null,
): OperationsMetric {
  return {
    key,
    label,
    value: value !== null && Number.isFinite(value) ? value : null,
    unit,
    numerator,
    denominator,
    source,
    period,
    definition,
    drilldown,
  };
}
function ratio(
  key: string,
  label: string,
  n: number | null,
  d: number | null,
  source: string,
  definition: string,
  path: string,
) {
  return metric(
    key,
    label,
    n !== null && d !== null && d > 0 ? n / d : null,
    'ratio',
    source,
    definition,
    path,
    retained,
    n,
    d,
  );
}
function sum(rows: OpsRow[], field: string) {
  return rows.reduce((n, r) => n + Number(r[field]), 0);
}
const iso = (date: unknown) => {
  const t = typeof date === 'number' ? date : Date.parse(String(date));
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};
const pickTime = (rows: OpsRow[], field: string) =>
  rows
    .map((r) => iso(r[field]))
    .filter((t): t is string => t !== null)
    .sort()
    .at(-1) ?? null;
const whole = (checked: boolean, n: number) => (checked ? n : null);
function currentVerified(s: OperationalSnapshot) {
  return new Set(
    s.offers
      .filter(
        (f) =>
          f.confirmed &&
          ['passport_scan', 'passport_size_photo', 'guided_camera_photo'].every((k) =>
            s.docs.some(
              (d) =>
                d.offer === f.id &&
                d.ord === f.order_id &&
                d.kind === k &&
                d.current === 1 &&
                d.state === 'verified' &&
                s.reviews.some(
                  (e) => e.revision_id === d.id && e.offer === d.offer && e.action === 'review.verify',
                ),
            ),
          ),
      )
      .map((f) => String(f.order_id)),
  );
}
function deadlineObservations(s: OperationalSnapshot) {
  return s.offers.flatMap((f) => {
    if (!f.confirmed || !f.due) return [];
    const due = Date.parse(String(f.due));
    const finished = s.history
      .filter((h) => h.offer_id === f.id && h.state === 'assignment_closed' && h.reason === 'documents_verified')
      .map((h) => Date.parse(String(h.at)))
      .filter((t) => Number.isFinite(t))
      .sort((a, b) => a - b)
      .at(-1);
    if (!Number.isFinite(due) || (finished === undefined && (!f.active || due >= s.now))) return [];
    return [{ partner: String(f.partner), met: finished !== undefined && finished <= due }];
  });
}
function partnerStats(
  s: OperationalSnapshot,
  complete: Set<string>,
  deadlines: ReturnType<typeof deadlineObservations>,
): OperationsPartner[] {
  return s.profiles.map((p) => {
    const id = String(p.id),
      offers = s.offers.filter((o) => o.partner === id),
      offerIds = new Set(offers.map((o) => o.id));
    const assigned = s.source.orders.filter((o) => offers.some((f) => f.order_id === o.id));
    const scopedReviews = s.reviews.filter((r) => offerIds.has(r.offer) && r.action === 'review.reject');
    const observed = deadlines.filter((d) => d.partner === id);
    // An order may have several historical partners. Link a complaint only
    // when the source explicitly names its partner; the current cases do not.
    return {
      ref: ref(s.org, id),
      district: p.district ? String(p.district) : null,
      available: effective(p, s.now) && p.available === 1,
      capacity: typeof p.capacity === 'number' && p.capacity >= 0 ? p.capacity : null,
      assigned: assigned.length,
      confirmed: new Set(offers.filter((f) => f.confirmed).map((o) => o.order_id)).size,
      completed: assigned.filter(
        (o) =>
          complete.has(o.id) &&
          offers.some(
            (f) =>
              f.order_id === o.id &&
              s.docs.some((d) => d.offer === f.id && d.current === 1 && d.state === 'verified'),
          ),
      ).length,
      rejectedDocuments: scopedReviews.length,
      deadlineMet: observed.filter((d) => d.met).length,
      deadlineObserved: observed.length,
      complaints: null,
      payableRefs: s.payables.filter((item) => item.partner === id).map((item) => ref(s.org, String(item.ref))),
    };
  });
}
function effective(p: OpsRow, at: number) {
  return (
    p.state === 'active' &&
    p.identity === 1 &&
    p.license === 1 &&
    Date.parse(String(p.expires) + 'T00:00:00+06:00') + 86400000 > at
  );
}
function automation(s: OperationalSnapshot): OperationsAutomation[] {
  const well = s.history.filter((h) => h.state === 'assignment_closed' || h.state === 'partner_offered');
  const failed = s.history.filter((h) => h.state === 'manager_review_required');
  const confirmed = s.notices.filter((n) => ['delivered', 'read'].includes(String(n.status)));
  const failures = s.notices.filter((n) => n.failure || n.status === 'failed');
  const latestRef = (rows: OpsRow[], field: string) => {
    const at = pickTime(rows, field),
      r = rows.find((row) => iso(row[field]) === at);
    return r ? ref(s.org, String(r.id)) : null;
  };
  return [
    {
      key: 'assignment',
      label: 'পার্টনার বরাদ্দ',
      state: s.history.length ? 'observed' : 'no_evidence',
      lastSuccess: pickTime(well, 'at'),
      lastFailure: pickTime(failed, 'at'),
      pending: whole(
        s.flags.jobs,
        s.jobs.filter((j) =>
          ['awaiting_eligibility', 'searching', 'awaiting_confirmation', 'reassignment_pending'].includes(
            String(j.state),
          ),
        ).length,
      ),
      retrying: whole(s.flags.jobs, s.jobs.filter((j) => j.state === 'reassignment_pending').length),
      failed: whole(s.flags.jobs, s.jobs.filter((j) => j.state === 'manager_review_required').length),
      auditRef: latestRef(s.history, 'at'),
      drilldown: paths.assignments,
    },
    {
      key: 'communication',
      label: 'Official WhatsApp নমুনা অটোমেশন',
      state: s.notices.length ? 'observed' : 'no_evidence',
      lastSuccess: pickTime(confirmed, 'last'),
      lastFailure: pickTime(failures, 'failure'),
      pending: whole(s.flags.comm, s.notices.filter((n) => ['queued', 'held'].includes(String(n.status))).length),
      retrying: whole(s.flags.comm, s.notices.filter((n) => n.status === 'retry').length),
      failed: whole(s.flags.comm, s.notices.filter((n) => n.status === 'failed').length),
      auditRef: latestRef(s.notices, 'last'),
      drilldown: paths.communication,
    },
  ];
}
export function readMedicalOperationsReport(
  directory: string,
  actor: OperationsActor,
  now = Date.now(),
): OperationsReport {
  return inOperationalSnapshot(directory, actor, now, (db, s) => {
    const m = s.flags.marketing ? readMedicalMarketingView(db, actor, 'analytics', now) : null;
    const financePath = actor.role === 'master' ? paths.masterFinance : paths.finance;
    const confirmed = new Set(s.offers.filter((f) => f.confirmed).map((f) => String(f.order_id)));
    const completed = currentVerified(s),
      deadline = deadlineObservations(s);
    const scopes = s.flags.orders && s.flags.offers && s.flags.jobs;
    const documentEvidence = scopes && s.flags.docs && s.flags.reviews;
    const orderCount = whole(s.flags.orders, s.orders.length);
    const attempts = s.offers.filter((o) => o.confirmed || ['declined', 'expired'].includes(String(o.response)));
    const scopedPartners = scopes && s.flags.apps;
    const partners = partnerStats(s, completed, deadline);
    const inDhaka = (stamp: unknown) => {
      const t = Date.parse(String(stamp));
      return Number.isFinite(t) ? new Date(t + 6 * 3600000).toISOString().slice(0, 10) : null;
    };
    const today = inDhaka(new Date(now).toISOString());
    const geo = s.source.geography.map(
      ({
        district,
        districtBn,
        orders,
        availableSlots,
        recommendation,
        coverageGaps,
        capacityGaps,
        repeatedFailures,
      }) => ({
        district,
        districtBn,
        orders,
        availableSlots,
        recommendation,
        coverageGaps,
        capacityGaps,
        repeatedFailures,
      }),
    );
    const decisions = s.reviews.filter((r) => ['review.verify', 'review.reject'].includes(String(r.action)));
    const closed = s.cases.filter(
      (c) =>
        c.state === 'closed' &&
        typeof c.closed === 'number' &&
        typeof c.created === 'number' &&
        c.closed >= c.created,
    );
    const complaintOrders = new Set(s.cases.filter((c) => c.order_ref).map((c) => c.order_ref));
    const signals = sourceEvents(s);
    const operational = s.exceptions.filter((c) => c.intervention === 1);
    const medicalOrder = 'S22 · order.created';
    const assignments = 'S24 · scoped jobs/offers';
    const documents = 'S25 · বর্তমান revision ও স্বাধীন review';
    const complaints = 'S28 · scoped complaint ও customer confirmation';
    const queue = 'S29 · source-linked exception; simulation controls বাদ';
    const paycount = whole(s.source.hasPayments, s.source.orders.filter((o) => o.paid).length);
    const marketingDenominator = m
      ? Number(
          db
            .prepare(
              "SELECT count(*) n FROM marketing.mm_leads WHERE org=? AND campaign IS NOT NULL AND category='medical_service'",
            )
            .get(actor.organization)?.n ?? 0,
        )
      : null;
    const metrics: OperationsMetric[] = [
      metric(
        'ordersTotal',
        'নিশ্চিত অর্ডার',
        orderCount,
        'count',
        medicalOrder,
        'স্বতন্ত্র অর্ডার, নির্মাতার অডিট ও প্রতিষ্ঠান মিলেছে।',
        paths.assignments,
      ),
      metric(
        'ordersNew',
        'আজকের নতুন অর্ডার',
        whole(s.flags.orders, s.orders.filter((o) => inDhaka(o.at) === today).length),
        'count',
        medicalOrder,
        'তৈরির দিন Asia/Dhaka অনুযায়ী।',
        paths.assignments,
        'আজ · Asia/Dhaka',
      ),
      metric(
        'ordersActive',
        'বাতিল হয়নি এমন অর্ডার',
        whole(
          s.flags.orders,
          s.orders.filter(
            (o) =>
              !o.cancelled &&
              o.status !== 'cancelled' &&
              s.jobs.find((j) => j.order_id === o.id)?.state !== 'cancelled',
          ).length,
        ),
        'count',
        medicalOrder,
        'নিশ্চিত ও বাতিল হয়নি। নথি শেষ হওয়া চিকিৎসাসেবা শেষের প্রমাণ নয়।',
        paths.assignments,
        current,
      ),
      metric(
        'partnerApplications',
        'সকল পার্টনার আবেদন',
        null,
        'count',
        'S23 · application registry',
        'সব আবেদনের প্রতিষ্ঠান-সম্পর্ক উৎসে নেই।',
        paths.partners,
        current,
      ),
      metric(
        'scopedPartnerApplications',
        'যাচাইকৃত পরিসরের আবেদন',
        whole(scopedPartners, s.profiles.filter((p) => p.applied).length),
        'count',
        'S23 + S24 · প্রমাণিত offer',
        'এই প্রতিষ্ঠানের অর্ডারে অফার-সংযুক্ত আবেদন।',
        paths.partners,
      ),
      metric(
        'approvedPartners',
        'পরিসরে অনুমোদনের ইতিহাসসহ পার্টনার',
        whole(scopedPartners, s.profiles.filter((p) => p.approved === 1).length),
        'count',
        'S23/S24 · scoped registry',
        'প্রমাণিত সম্পর্ক ও স্বতন্ত্র অনুমোদন সিদ্ধান্ত আছে।',
        paths.partners,
        current,
      ),
      metric(
        'activePartners',
        'সক্রিয় পার্টনার',
        whole(scopedPartners, s.profiles.filter((p) => effective(p, now)).length),
        'count',
        'S23/S24 · registry',
        'সংযুক্ত পার্টনারের সক্রিয় অবস্থা, পরিচয় ও চলতি লাইসেন্স।',
        paths.partners,
        current,
      ),
      metric(
        'coveredDistricts',
        'যাচাইকৃত খালি সক্ষমতার জেলা',
        whole(scopedPartners, geo.filter((g) => (g.availableSlots ?? 0) > 0).length),
        'count',
        'S23/S24/S28 · scoped coverage',
        '৬৪ জেলার তালিকায় অনুমোদিত সেবা ও অবশিষ্ট স্লট প্রমাণিত জেলা।',
        paths.geography,
        current,
      ),
      metric(
        'assignedOrders',
        'অফার পাওয়া অর্ডার',
        whole(scopes, new Set(s.offers.map((o) => o.order_id)).size),
        'count',
        assignments,
        'কমপক্ষে একটি বৈধ অফার আছে।',
        paths.assignments,
      ),
      ratio(
        'assignmentSuccessRate',
        'বরাদ্দে পার্টনার নিশ্চিতের হার',
        whole(scopes, confirmed.size),
        whole(scopes, s.jobs.length),
        assignments,
        'অন্তত একবার পার্টনার নিশ্চিত করা অর্ডার / রাউটিংয়ে প্রবেশ করা অর্ডার।',
        paths.assignments,
      ),
      ratio(
        'confirmationRate',
        'নিষ্পত্তিকৃত অফারে নিশ্চিতের হার',
        whole(scopes, s.offers.filter((o) => o.confirmed).length),
        whole(scopes, attempts.length),
        assignments,
        'নিশ্চিত অফার / নিশ্চিত, প্রত্যাখ্যাত বা মেয়াদোত্তীর্ণ অফার।',
        paths.assignments,
      ),
      metric(
        'verifiedDocumentTasks',
        'যাচাইকৃত নথির কাজ',
        whole(documentEvidence, completed.size),
        'count',
        documents,
        'একই অফারের তিনটি বর্তমান নথিই স্বাধীনভাবে যাচাইকৃত।',
        paths.documents,
        current,
      ),
      ratio(
        'documentCompletionRate',
        'নথির কাজ সম্পন্নের হার',
        whole(documentEvidence, completed.size),
        whole(scopes, confirmed.size),
        documents,
        'বর্তমান তিন নথি সম্পন্ন অর্ডার / নিশ্চিত পার্টনার পাওয়া অর্ডার।',
        paths.documents,
      ),
      ratio(
        'documentRejectionRate',
        'নথি প্রত্যাখ্যানের হার',
        whole(s.flags.reviews, decisions.filter((r) => r.action === 'review.reject').length),
        whole(s.flags.reviews, decisions.length),
        documents,
        'প্রত্যাখ্যান / অনুমোদন ও প্রত্যাখ্যান সিদ্ধান্ত।',
        paths.documents,
      ),
      ratio(
        'deadlineCompliance',
        'সময়সীমা পালনের হার',
        whole(scopes && s.flags.history, deadline.filter((d) => d.met).length),
        whole(scopes && s.flags.history, deadline.length),
        assignments,
        'সময়ে সম্পন্ন / সময়সীমাসহ সম্পন্ন অথবা এখনো কাজ বাকি ও অতিবাহিত।',
        paths.assignments,
      ),
      metric(
        'verifiedPayments',
        'যাচাইকৃত গ্রাহক পেমেন্ট',
        paycount,
        'count',
        'S22/S26 · receipt + verified audit',
        'অর্ডার সৃষ্টি, রসিদ ও যাচাইকরণ অডিট একই মালিকানায়।',
        financePath,
      ),
      metric(
        'openComplaints',
        'খোলা অভিযোগ',
        whole(s.flags.cases, s.cases.filter((c) => c.state !== 'closed').length),
        'count',
        complaints,
        'বর্তমান non-closed অভিযোগ।',
        paths.complaints,
        current,
      ),
      ratio(
        'complaintRate',
        'অর্ডার-সংযুক্ত অভিযোগের হার',
        whole(s.flags.cases, complaintOrders.size),
        orderCount,
        complaints,
        'অভিযোগসহ স্বতন্ত্র অর্ডার / নিশ্চিত অর্ডার। অর্ডারবিহীন অভিযোগ বাদ।',
        paths.complaints,
      ),
      metric(
        'complaintResolutionMinutes',
        'অভিযোগ নিষ্পত্তির গড় মিনিট',
        closed.length
          ? closed.reduce((n, c) => n + (Number(c.closed) - Number(c.created)) / 60000, 0) / closed.length
          : null,
        'minutes',
        complaints,
        'গ্রাহক-নিশ্চিত সমাপ্তি থেকে তৈরির সময়ের ব্যবধান।',
        paths.complaints,
        retained,
        closed.length ? closed.reduce((n, c) => n + (Number(c.closed) - Number(c.created)) / 60000, 0) : null,
        whole(s.flags.cases, closed.length),
      ),
      metric(
        'customerSatisfaction',
        'গ্রাহকের সন্তুষ্টি',
        null,
        'ratio',
        complaints,
        'রেটিংয়ের উৎস নেই। অভিযোগ বন্ধ করার সম্মতি রেটিং নয়।',
        paths.complaints,
      ),
      metric(
        'criticalExceptions',
        'খোলা গুরুতর ব্যতিক্রম',
        whole(
          s.flags.exceptions,
          s.exceptions.filter(
            (c) => c.level === 3 && !['auto_resolved', 'resolved', 'closed'].includes(String(c.state)),
          ).length,
        ),
        'count',
        queue,
        'সমন্বিত কিউর গুরুতর অমীমাংসিত উৎস-সংযুক্ত বিষয়।',
        paths.operations,
        current,
      ),
      ratio(
        'automationResolutionRate',
        'স্বয়ংক্রিয় সমাধানের হার',
        whole(s.flags.exceptions, s.exceptions.filter((c) => c.state === 'auto_resolved').length),
        whole(s.flags.exceptions, s.exceptions.length),
        queue,
        'স্বয়ংক্রিয়ভাবে মীমাংসিত / গৃহীত স্বতন্ত্র কেস।',
        paths.operations,
      ),
      ratio(
        'managerInterventionRate',
        'কেসে মানবীয় হস্তক্ষেপের হার',
        whole(s.flags.exceptions && s.flags.opsAudit, operational.length),
        whole(s.flags.exceptions, s.exceptions.length),
        queue,
        'নথিভুক্ত claim, পুনরুদ্ধার বা সিদ্ধান্তসহ কেস / গৃহীত সব কেস।',
        paths.operations,
      ),
      metric(
        'conversionRate',
        'অর্ডারে রূপান্তর',
        m?.analytics.conversionRate ?? null,
        'ratio',
        'S28 · attributed leads',
        'ক্যাম্পেইনের আগ্রহ থেকে পরবর্তী যাচাইকৃত অর্ডার।',
        paths.marketing,
        retained,
        m?.analytics.attributedOrders ?? null,
        marketingDenominator,
      ),
    ];
    const received = s.source.orders.filter((o) => o.paid);
    const measured = received.every((o) => o.netReceivedMinor !== null) && s.source.hasPayments;
    const net = measured ? received.reduce((n, o) => n + Number(o.netReceivedMinor), 0) : null;
    const originalOk =
      s.flags.orders &&
      s.orders.every(
        (o) =>
          o.currency === 'BDT' &&
          typeof o.original === 'number' &&
          Number.isSafeInteger(o.original) &&
          o.original > 0,
      );
    const quoted = originalOk ? sum(s.orders, 'original') : null;
    const posted = (kind: string) =>
      s.flags.operations
        ? sum(
            s.operations.filter((r) => r.kind === kind),
            'amount',
          )
        : null;
    const refunds = posted('refund'),
      credit = posted('adjustment');
    const due =
      quoted !== null && credit !== null && refunds !== null && net !== null
        ? quoted - credit - refunds - net
        : null;
    const verifiedSettlements = s.operations.filter(
      (r) =>
        r.kind === 'settlement' &&
        s.payables.some((p) => p.order_id === r.order_id && p.ref === r.reference && p.amount === r.amount),
    );
    const paidRefs = new Set(verifiedSettlements.map((r) => r.reference));
    const money = (
      key: string,
      name: string,
      value: number | null,
      definition: string,
      source = 'S22/S25/S26 · Finance',
    ) => metric(key, name, value, 'bdt_minor', source, definition, financePath);
    const finance = [
      money('confirmedOrderValue', 'নিশ্চিত অর্ডারমূল্য', quoted, 'অর্ডারের গৃহীত ও অপরিবর্তনীয় BDT মূল্য।'),
      money(
        'verifiedCollections',
        'রিফান্ড-পরবর্তী যাচাইকৃত আদায়',
        net,
        'মূল রসিদের যাচাইকৃত আদায় থেকে পোস্ট করা রিফান্ড বাদ।',
      ),
      money(
        'grossCollections',
        'রিফান্ড-পূর্ব যাচাইকৃত আদায়',
        net !== null && refunds !== null ? net + refunds : null,
        'রসিদে গ্রাহকের মূল পরিশোধ।',
      ),
      money(
        'outstandingBalances',
        'গ্রাহকের বকেয়া',
        due !== null && due >= 0 ? due : null,
        'সমন্বিত বিল থেকে নিট আদায় বাদ।',
      ),
      money(
        'medicalExpenses',
        'পোস্ট করা মেডিকেল ব্যয়',
        posted('medical_expense'),
        'স্বতন্ত্র পোস্টিং রেফারেন্সসহ সমাপ্ত ব্যয়।',
      ),
      money(
        'appointmentExpenses',
        'পোস্ট করা অ্যাপয়েন্টমেন্ট ব্যয়',
        posted('appointment_expense'),
        'স্বতন্ত্র পোস্টিং রেফারেন্সসহ সমাপ্ত ব্যয়।',
      ),
      money(
        'estimatedMedicalExpenses',
        'প্রাক্কলিত মেডিকেল ব্যয়',
        originalOk && s.orders.every((o) => typeof o.estmedical === 'number') ? sum(s.orders, 'estmedical') : null,
        'গৃহীত মূল্যের ধারণাগত খরচ।',
      ),
      money(
        'estimatedAppointmentExpenses',
        'প্রাক্কলিত অ্যাপয়েন্টমেন্ট ব্যয়',
        originalOk && s.orders.every((o) => typeof o.estappointment === 'number')
          ? sum(s.orders, 'estappointment')
          : null,
        'গৃহীত মূল্যের ধারণাগত খরচ।',
      ),
      money(
        'partnerPayables',
        'অনিষ্পন্ন পার্টনার প্রাপ্য',
        s.flags.payables && s.flags.operations
          ? sum(
              s.payables.filter((p) => !paidRefs.has(p.ref)),
              'amount',
            )
          : null,
        'মূল কাজের প্রাপ্য থেকে যাচাইকৃত পূর্ণ নিষ্পত্তি বাদ। সংশোধন হোল্ড দায় মুছে দেয় না।',
      ),
      money(
        'settledAmount',
        'যাচাইকৃত নিষ্পত্তি',
        s.flags.operations && s.flags.payables ? sum(verifiedSettlements, 'amount') : null,
        'মূল প্রাপ্য, অর্ডার ও পরিমাণ মিলে এমন পোস্ট করা নিষ্পত্তি।',
      ),
      money('refunds', 'পোস্ট করা রিফান্ড', refunds, 'রসিদ-সংযুক্ত অনুমোদিত পোস্টিং।'),
      money(
        'marketingSpend',
        'নমুনা রিপোর্টে বিজ্ঞাপন ব্যয়',
        m?.analytics.spendMinor ?? null,
        'S28-তে আমদানি করা cumulative synthetic রিপোর্ট।',
        'S28 · reporting fixtures',
      ),
      money('gatewayCharges', 'পেমেন্ট গেটওয়ে চার্জ', null, 'এই স্যান্ডবক্সে যাচাইকৃত সেবাদাতা চার্জ নেই।'),
      metric(
        'paymentExceptions',
        'অর্থসংক্রান্ত ব্যতিক্রম',
        whole(
          s.flags.orders && s.flags.receipts && s.flags.holds,
          signals.filter((x) => x.category === 'payment' && x.status === 'open').length,
        ),
        'count',
        'S25/S26 · holds / verified receipts',
        'প্রাপ্য সংশোধন হোল্ড অথবা রসিদহীন verified status।',
        financePath,
        current,
      ),
    ];
    const marketing = [
      metric(
        'conversionRate',
        'লিড থেকে অর্ডারের হার',
        m?.analytics.conversionRate ?? null,
        'ratio',
        'S28 · marketing attribution',
        'পরবর্তী নিশ্চিত অর্ডার / Medical Service-এর ক্যাম্পেইন-সংযুক্ত লিড।',
        paths.marketing,
        retained,
        m?.analytics.attributedOrders ?? null,
        marketingDenominator,
      ),
      metric(
        'acquisitionCost',
        'নতুন গ্রাহক অর্জনের খরচ',
        m?.analytics.customerAcquisitionCostMinor ?? null,
        'bdt_minor',
        'S28 · measured campaign cohort',
        'নমুনা রিপোর্টের ব্যয় / সংশ্লিষ্ট প্রথম পেমেন্টের স্বতন্ত্র গ্রাহক।',
        paths.marketing,
      ),
      metric(
        'approvedCampaigns',
        'অনুমোদিত ক্যাম্পেইন খসড়া',
        m ? m.campaigns.filter((c) => c.status === 'approved').length : null,
        'count',
        'S28 · reviewed local drafts',
        'স্বতন্ত্র পর্যালোচনায় অনুমোদিত স্থানীয় খসড়া।',
        paths.marketing,
        current,
      ),
      metric(
        'campaignDrafts',
        'পর্যালোচনার অপেক্ষায় খসড়া',
        m ? m.campaigns.filter((c) => c.status === 'draft').length : null,
        'count',
        'S28 · campaign drafts',
        'এখনও approval পায়নি।',
        paths.marketing,
        current,
      ),
      metric(
        'proposedBudget',
        'অনুমোদিত পরিকল্পনার বাজেট',
        m?.budget.totalMinor ?? null,
        'bdt_minor',
        'S28 · latest approved plan',
        'সর্বশেষ অনুমোদিত পরিকল্পনা।',
        paths.marketing,
        current,
      ),
      metric(
        'customerBudgetPercent',
        'গ্রাহক বাজেটের পরিকল্পিত অংশ',
        m ? m.budget.customerPercent / 100 : null,
        'ratio',
        'S28 · configurable plan',
        'অনুমোদিত ভাগ বা প্রাথমিক ৯০:১০ পরিকল্পনা।',
        paths.marketing,
        current,
      ),
      metric(
        'recruitDistricts',
        'নিয়োগের সুপারিশ আছে এমন জেলা',
        whole(scopes, geo.filter((g) => g.recommendation === 'recruit').length),
        'count',
        'S23/S24/S28 · district evidence',
        'চাহিদা, বারবার ব্যর্থ বরাদ্দ বা সীমিত সক্ষমতা।',
        paths.geography,
        current,
      ),
    ];
    return {
      synthetic: true,
      asOf: new Date(now).toISOString(),
      period: retained,
      metrics,
      finance,
      marketing,
      partners,
      geography: geo,
      signals,
      automation: automation(s),
      targets: { routineAutomation: 0.9, customerSatisfaction: 0.95 },
    };
  });
}
