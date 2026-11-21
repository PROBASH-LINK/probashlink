import Link from 'next/link';
import { inboxViews, inboxViewLabels, workStatusLabels as statusLabels, type InboxView, type WorkStatus } from '@/lib/lead-routing/inbox-work';
import { routingReason } from '@/lib/lead-routing/routing-status';
import { channelName, dhakaTime, type HandoverDetail } from './ConversationHistory';

export type Assignment = {
  id: string; staff: string; staff_name?: string | null; version?: string; channel?: string; country?: string | null;
  work?: string | null; topic_bn?: string | null; assigned_at?: string | null; open?: boolean;
  latest_customer_message?: string | null; latest_customer_at?: string | null; latest_customer_kind?: string | null;
  handover?: HandoverDetail | null; status?: WorkStatus; followup?: string | null;
  next_action?: keyof typeof nextActionLabels;
};

const nextActionLabels = {
  completed: 'কাজ সম্পন্ন', reply: 'গ্রাহকের বার্তার উত্তর দিন', overdue: 'সময় পেরিয়েছে, গ্রাহকের সঙ্গে যোগাযোগ করুন',
  followup: 'নির্ধারিত সময়ে যোগাযোগ করুন', takeover: 'কথোপকথনের দায়িত্ব নিন', review: 'অনুসন্ধানটি দেখুন',
};

export function inquiryTitle(lead: Pick<Assignment, 'id' | 'country' | 'work' | 'topic_bn'>) {
  return ['অনুসন্ধান #' + lead.id, lead.country, lead.topic_bn || lead.work].filter(Boolean).join(' · ');
}

const mediaLabels: Record<string, string> = {
  image: 'ছবি', document: 'ডকুমেন্ট', audio: 'অডিও', video: 'ভিডিও', sticker: 'স্টিকার', location: 'লোকেশন',
};
export function AssignmentSummary({lead,showHandover=false}: {lead: Assignment; showHandover?: boolean}) {
  const owner = lead.staff_name || lead.staff;
  return <div className="space-y-1 text-sm">
    <p>{[channelName(lead.channel), owner && 'স্টাফ · ' + owner, lead.status && statusLabels[lead.status],
      lead.open === false && 'কথোপকথন বন্ধ'].filter(Boolean).join(' · ')}</p>
    {lead.assigned_at && <p>বরাদ্দ · <time dateTime={lead.assigned_at}>{dhakaTime(lead.assigned_at)} (ঢাকা)</time></p>}
    {(lead.latest_customer_at || lead.latest_customer_message) && <p className="break-words">
      <strong>সর্বশেষ গ্রাহক বার্তা · </strong>{lead.latest_customer_message ||
        (lead.latest_customer_kind && mediaLabels[lead.latest_customer_kind]) || 'বার্তা'}
      {lead.latest_customer_at && <span> · <time dateTime={lead.latest_customer_at}>{dhakaTime(lead.latest_customer_at)} (ঢাকা)</time></span>}
    </p>}
    {showHandover && lead.handover?.summary && <p className="break-words"><strong>AI হস্তান্তরের সারাংশ · </strong>{lead.handover.summary}</p>}
    {lead.next_action && <p><strong>পরবর্তী করণীয় · </strong>{nextActionLabels[lead.next_action]}</p>}
    {lead.followup && <p>ফলো-আপ · <time dateTime={lead.followup}>{dhakaTime(lead.followup)} (ঢাকা)</time></p>}
  </div>;
}

type StaffDuty = {
  staff: string; staff_name: string | null; on_duty: boolean; on_leave: boolean; open_leads: number;
  max_open: number | null; remaining: number | null; gap: string | null;
};
export type QueueData = {
  assignments?: Assignment[]; nextBefore?: string | null; counts?: Record<InboxView, number>;
  roster?: StaffDuty[]; staffOptions?: Pick<StaffDuty, 'staff' | 'staff_name'>[] | null; staffGap?: string | null;
};
const dutyReasons: Record<string, string> = {
  staff_mapping_missing: 'অনুমোদিত স্টাফের সঙ্গে রোস্টারের সংযোগ বাকি।',
  staff_identity_missing: 'এজেন্সির অনুমোদিত স্টাফ পরিচয় পাওয়া যায়নি।',
  verified_membership_missing: 'এজেন্সিতে সক্রিয় ও যাচাইকৃত স্টাফ সদস্যপদ প্রয়োজন।',
  staff_lead_permission_missing: 'লিড নেওয়ার অনুমতি বাকি।',
  staff_on_leave: 'যোগ্য স্টাফ ছুটিতে আছেন।', staff_off_duty: 'যোগ্য স্টাফ এখন ডিউটিতে নেই।',
  staff_crm_unavailable: 'CRM রোস্টার অনুযায়ী স্টাফ এখন লিড নিতে পারছেন না।',
  staff_topic_not_qualified: 'এই বিষয়ে বরাদ্দ নেওয়ার অনুমোদন বাকি।',
  staff_capacity_full: 'খোলা লিডের সীমা পূর্ণ হয়েছে।',
};
const num = (value: number) => value.toLocaleString('bn-BD');
function Roster({ roster, gap, agencyView }: { roster: StaffDuty[]; gap?: string | null; agencyView: boolean }) {
  return <section className="space-y-2 rounded-lg border p-3" aria-label="স্টাফ রোস্টার">
    <h3 className="font-semibold">{agencyView ? 'স্টাফের ডিউটি ও কাজের চাপ' : 'আমার ডিউটি ও কাজের চাপ'}</h3>
    {gap && <p>নতুন বরাদ্দ অপেক্ষায় · {dutyReasons[gap] ?? routingReason(gap)}</p>}
    {!roster.length && !gap && <p>এই রোস্টারে কোনো স্টাফের তথ্য নেই।</p>}
    {!!roster.length && <ul className="divide-y">{roster.map(person => <li key={person.staff} className="py-2">
      <p><strong>{person.staff_name || person.staff}</strong> · {person.on_leave ? 'ছুটিতে' : person.on_duty ? 'ডিউটিতে' : 'ডিউটির বাইরে'}</p>
      <p className="text-sm">খোলা লিড {num(person.open_leads)} · {person.max_open == null ? 'ধারণক্ষমতার সীমা নির্ধারিত নেই'
        : 'মোট ধারণক্ষমতা ' + num(person.max_open) + ' · অবশিষ্ট ' + (person.remaining == null ? '—' : num(person.remaining))}</p>
      {person.gap && <p className="text-sm">{dutyReasons[person.gap] ?? routingReason(person.gap)}</p>}
    </li>)}</ul>}
  </section>;
}

type Props = {
  data: QueueData; agencyView: boolean; central: boolean; view: string; staff: string; status: string; before: string;
  href: (changes: Record<string, string>) => string; filter: (changes: Record<string, string>) => void;
};

export default function InquiryQueue({ data, agencyView, central, view, staff, status, before, href, filter }: Props) {
  const staffChoices = data.staffOptions ?? data.roster ?? [];
  return <div className="space-y-4">
    {central && <>
      <div className="flex flex-wrap gap-3">
        {agencyView && <label>দায়িত্বপ্রাপ্ত স্টাফ
          <select className="ml-2 rounded border p-1" value={staff}
            onChange={event => filter({ staff: event.target.value, before: '' })}>
            <option value="">সব স্টাফ</option>
            {staff && !staffChoices.some(r => r.staff === staff) && <option value={staff}>{staff}</option>}
            {staffChoices.map(r => <option key={r.staff} value={r.staff}>{r.staff_name || r.staff}</option>)}
          </select>
        </label>}
        <label>লিডের অবস্থা
          <select className="ml-2 rounded border p-1" value={status}
            onChange={event => filter({ status: event.target.value, before: '' })}>
            <option value="">সব অবস্থা</option>
            {Object.entries(statusLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
      </div>
      <nav aria-label="অনুসন্ধানের তালিকা" className="flex flex-wrap gap-2">
        {inboxViews.map(key => {
          const active = (view || 'all') === key;
          const count = data.counts?.[key];
          return <Link prefetch={false} key={key} aria-current={active ? 'page' : undefined}
            href={href({ view: key === 'all' ? '' : key, before: '' })}
            className={'rounded-lg border px-3 py-2 text-sm ' + (active ? 'bg-slate-800 text-white' : '')}>
            {inboxViewLabels[key].bn}{count != null && ' · ' + num(count)}
          </Link>;
        })}
      </nav>
    </>}
    <section aria-label="অনুসন্ধান" className="space-y-2">
      {!data.assignments?.length && <p>{agencyView ? 'এই তালিকায় এজেন্সির কোনো অনুসন্ধান নেই।' : 'এই তালিকায় আপনার বরাদ্দকৃত কোনো অনুসন্ধান নেই।'}</p>}
      {data.assignments?.map(lead => <article key={lead.id} className="space-y-1 rounded-lg border p-3">
        <h3><Link prefetch={false} className="font-semibold underline" href={href({ id: lead.id })}>{inquiryTitle(lead)}</Link></h3>
        <AssignmentSummary lead={lead} showHandover/>
      </article>)}
      <div className="flex gap-4">
        {before && <Link className="underline" prefetch={false} href={href({ before: '' })}>প্রথম পাতা</Link>}
        {data.nextBefore && <Link className="underline" prefetch={false} href={href({ before: data.nextBefore })}>পরের পাতা</Link>}
      </div>
    </section>
    {data.roster && <Roster roster={data.roster} gap={data.staffGap} agencyView={agencyView}/>}
  </div>;
}
