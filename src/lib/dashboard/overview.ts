export type PassportSummary = {
  id: number; status: string | null; medical_status: string | null; police_status: string | null;
  mofa_status: string | null; tasheer_status: string | null; visa_status: string | null;
  bmet_status: string | null; ticket_status: string | null; is_delivered: boolean | null;
  due: string | number | null; amount: string | number | null; paid: string | number | null;
};
export type ReceiptSummary = { id: number; date: string | null; amount: string | number | null; status: string | null };
export type LeadStage = { label: string; count: number };
export type UnavailableProcessingStage = { key: string; label: string; reason: string };
export const unavailableProcessingStages: UnavailableProcessingStage[] = [
  { key: 'advise', label: 'Visa advise', reason: 'আলাদা সম্পন্ন হওয়ার তথ্য নেই; Visa stamping-এর সংখ্যা এখানে পুনরায় গণনা করা হয় না।' },
  { key: 'immigration', label: 'Immigration', reason: 'আলাদা সম্পন্ন হওয়ার তথ্য নেই; Manpower card-এর সংখ্যা এখানে পুনরায় গণনা করা হয় না।' },
];
export type Overview = {
  checkedAt: string; today: string; passports: number; activePassports: number; interviews: number | null;
  staff: number; leads: number; conversations: number; followupsToday: number; followupsOverdue: number;
  pendingReceipts: number; stages: LeadStage[];
  processing: Array<{ key: string; label: string; count: number; href?: string; definition?: string }>;
  processingUnavailable?: UnavailableProcessingStage[];
  finance: { available: boolean; received: string | null; outstanding: string | null; anomalies: number;
    daily: Array<{ day: string; amount: string; receipts: number }>; };
  notices: Array<{ id: number; title: string; message: string }>;
  activity: Array<{ id: number; created_at: string; action_type: string; module: string; username: string }>;
};

export function dhakaDay(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function dayBefore(day: string, days: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
}

// Financial display uses exact decimal minor units, preserving signed historical
// values. Invalid precision is reported as unavailable, never silently rounded.
export function storedMinor(value: string | number | null): bigint {
  if (value === null) throw Error('STORED_MONEY_REQUIRES_REVIEW');
  const match = /^(-?)(\d{1,13})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) throw Error('STORED_MONEY_REQUIRES_REVIEW');
  const amount = BigInt(match[2]) * 100n + BigInt((match[3] || '').padEnd(2, '0'));
  return match[1] ? -amount : amount;
}
export function decimal(minor: bigint): string {
  const absolute = minor < 0n ? -minor : minor;
  return `${minor < 0n ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}

export function summarizeRecords(passports: PassportSummary[], receipts: ReceiptSummary[], today: string) {
  const count = (predicate: (row: PassportSummary) => boolean) => passports.filter(predicate).length;
  const root = '/management/dashboard';
  const processing = [
    { key: 'medical', label: 'Medical FIT', count: count(p => p.medical_status === 'FIT'), href: `${root}/medical-center` },
    { key: 'police', label: 'Police clearance', count: count(p => p.police_status === 'YES') },
    { key: 'biometric', label: 'Biometric', count: count(p => p.tasheer_status === 'DONE') },
    { key: 'mofa', label: 'MOFA attestation', count: count(p => p.mofa_status === 'DONE') },
    { key: 'visa', label: 'Visa stamping', definition: 'বর্তমানে Visa DONE থাকা পাসপোর্ট; এই সময়সীমায় সম্পন্ন হওয়ার ইতিহাস নয়।', count: count(p => p.visa_status === 'DONE'), href: `${root}/visa-apply` },
    { key: 'work', label: 'Work permit', count: count(p => p.status === 'Work Permit'), href: `${root}/work-management` },
    { key: 'permission', label: 'BMET permission', count: count(p => p.bmet_status === 'Processing'), href: `${root}/bmet-center` },
    { key: 'manpower', label: 'Manpower card', definition: 'বর্তমানে Manpower COMPLETE থাকা পাসপোর্ট; Immigration সম্পন্ন হওয়ার প্রমাণ নয়।', count: count(p => p.bmet_status === 'COMPLETE'), href: `${root}/bmet-center` },
    { key: 'scheduled', label: 'Flight scheduled', count: count(p => p.ticket_status === 'BOOKING') },
    { key: 'ticket', label: 'Ticket issued', count: count(p => p.ticket_status === 'ISSUE') },
    { key: 'flight', label: 'Flight confirmed', count: count(p => p.status === 'Flight Confirmed') },
    { key: 'cleared', label: 'Account cleared', count: count(p => Number(p.due) <= 0 && Number(p.amount) > 0), href: `${root}/money-receipt` },
    { key: 'submitted', label: 'Submitted SEV', count: count(p => p.status === 'Submitted') },
    { key: 'received', label: 'SEV received', count: count(p => p.status === 'Received') },
    { key: 'orientation', label: 'Orientation', count: count(p => p.status === 'Orientation') },
    { key: 'completed', label: 'Completed', count: count(p => p.status === 'Completed') },
  ];
  const activePassports = count(p => !p.is_delivered && !['Delivered', 'Completed', 'Returned'].includes(p.status || ''));
  const pendingReceipts = receipts.filter(r => r.status === 'Pending').length;
  let finance: Overview['finance'];
  try {
    const approved = receipts.filter(r => r.status === 'Approved');
    const received = approved.reduce((sum, row) => sum + storedMinor(row.amount), 0n);
    const outstanding = passports.reduce((sum, row) => { const due = storedMinor(row.due); return sum + (due > 0n ? due : 0n); }, 0n);
    const anomalies = passports.filter(p => storedMinor(p.paid) < 0n || storedMinor(p.due) < 0n || storedMinor(p.amount) - storedMinor(p.paid) !== storedMinor(p.due)).length;
    const daily = Array.from({ length: 30 }, (_, i) => {
      const day = dayBefore(today, 29 - i);
      const rows = approved.filter(r => r.date === day);
      return { day, amount: decimal(rows.reduce((sum, r) => sum + storedMinor(r.amount), 0n)), receipts: rows.length };
    });
    finance = { available: true, received: decimal(received), outstanding: decimal(outstanding), anomalies, daily };
  } catch {
    finance = { available: false, received: null, outstanding: null, anomalies: 0, daily: [] };
  }
  return { passports: passports.length, activePassports, pendingReceipts, processing, processingUnavailable: unavailableProcessingStages, finance };
}

export type Insight = { key: string; title: string; detail: string; href: string; tone: 'amber' | 'teal' | 'slate' };
export function insightsFor(data: Overview): Insight[] {
  const root = '/management/dashboard';
  const insights: Insight[] = [];
  if (data.followupsOverdue) insights.push({ key: 'overdue', title: `${data.followupsOverdue.toLocaleString('en-US')}টি follow-up বাকি`, detail: 'নির্ধারিত তারিখ পেরিয়েছে; বন্ধ বা recycled lead বাদ দেওয়া হয়েছে।', href: `${root}/follow-ups`, tone: 'amber' });
  if (data.pendingReceipts) insights.push({ key: 'receipts', title: `${data.pendingReceipts.toLocaleString('en-US')}টি রসিদ পর্যালোচনার অপেক্ষায়`, detail: 'Pending রসিদগুলি যাচাই করুন। এই প্রিভিউ থেকে অনুমোদন দেওয়া হয় না।', href: `${root}/money-receipt`, tone: 'amber' });
  const fresh = data.stages.find(s => s.label === 'New')?.count || 0;
  if (fresh) insights.push({ key: 'new', title: `${fresh.toLocaleString('en-US')}টি নতুন lead`, detail: 'Lead list খুলে দায়িত্ব ও পরবর্তী যোগাযোগ দেখুন।', href: `${root}/whatsapp-chat?view=leads`, tone: 'teal' });
  if (data.finance.anomalies) insights.push({ key: 'finance', title: `${data.finance.anomalies}টি হিসাব যাচাই প্রয়োজন`, detail: 'নথিভুক্ত amount, paid ও due-এ অমিল বা ঋণাত্মক মান আছে; ইতিহাস পরিবর্তন করা হয়নি।', href: `${root}/passports`, tone: 'amber' });
  if (data.followupsToday) insights.push({ key: 'today', title: `আজ ${data.followupsToday.toLocaleString('en-US')}টি follow-up`, detail: 'নির্ধারিত যোগাযোগের তালিকা দেখুন।', href: `${root}/follow-ups`, tone: 'teal' });
  return insights;
}
