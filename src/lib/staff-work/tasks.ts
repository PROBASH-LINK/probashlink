import type {CompanyId} from '@/lib/companies/catalog';
import {passportTracking, type TrackingRow} from '@/lib/passports/tracking';

export type TaskState = 'pending' | 'in-progress' | 'completed' | 'overdue' | 'closed' | 'unavailable';
export type TaskPriority = 'urgent' | 'high' | 'normal';
export type TaskLanguage = 'bn' | 'en';
export const taskLabels: Record<TaskState,Record<TaskLanguage,string>> = {
  pending: {en:'Pending',bn:'অপেক্ষমাণ'},
  'in-progress': {en:'In Progress',bn:'কাজ চলছে'},
  completed: {en:'Completed',bn:'সম্পন্ন'},
  overdue: {en:'Overdue',bn:'সময় পেরিয়েছে'},
  closed: {en:'Closed',bn:'বন্ধ'},
  unavailable: {en:'Status unavailable',bn:'অবস্থা অনুপলব্ধ'},
};
export const priorityLabels: Record<TaskPriority,Record<TaskLanguage,string>> = {
  urgent: {en:'Urgent',bn:'জরুরি'}, high:{en:'High',bn:'উচ্চ'}, normal:{en:'Normal',bn:'স্বাভাবিক'},
};
const dhakaDate = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'});
export const dhakaTaskDay = (date: Date) => dhakaDate.format(date);

export function taskDay(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const utc = new Date(value + 'T00:00:00Z');
  return Number.isFinite(utc.getTime()) && utc.toISOString().slice(0,10) === value ? value : null;
}

export function leadTaskState(status: unknown, deadline: unknown, today: string): TaskState {
  if (status === 'Verified') return 'completed';
  if (status === 'Not Interested' || status === 'Recycled') return 'closed';
  if (status !== 'New' && !['Contacted','Interested','Will Visit Office'].includes(String(status))) return 'unavailable';
  const due = taskDay(deadline);
  if (due && due < today) return 'overdue';
  return status === 'New' ? 'pending' : 'in-progress';
}

export function taskPriority(state: TaskState, deadline: unknown, today: string): TaskPriority {
  if (state === 'overdue') return 'urgent';
  return (state === 'pending' || state === 'in-progress') && taskDay(deadline) === today ? 'high' : 'normal';
}

const actions = {
  passport: {en:'Review passport processing',bn:'পাসপোর্টের প্রক্রিয়া যাচাই করুন'},
  visa: {en:'Review visa processing',bn:'ভিসার প্রক্রিয়া যাচাই করুন'},
  handback: {en:'Follow up on passport return from the visa office',bn:'ভিসা অফিস থেকে পাসপোর্ট ফেরত নেওয়ার খোঁজ নিন'},
  medical: {en:'Review the recorded medical result',bn:'নথিভুক্ত মেডিকেল ফল পর্যালোচনা করুন'},
  flight: {en:'Verify the outcome of the scheduled flight',bn:'নির্ধারিত ফ্লাইটের ফল যাচাই করুন'},
  iqama: {en:'Review Iqama progress',bn:'ইকামার অগ্রগতি যাচাই করুন'},
} as const;
type WorkflowStage = keyof typeof actions;
export type WorkflowTask = {
  id: string; reference: string; stage: WorkflowStage; owner: string; state: TaskState;
  priority: TaskPriority; plannedFlightDay: string | null; milestoneAt: string | null; title: Record<TaskLanguage,string>;
};

/** Project work from the authorized record. An event is one agency, record and stage. */
export function workflowTasks(company: CompanyId, rows: TrackingRow[], today: string): WorkflowTask[] {
  const result = new Map<string, WorkflowTask>();
  for (const row of rows) {
    const passport = passportTracking(row, '');
    if (!passport.staff || !/^[1-9]\d{0,15}$/.test(String(row.id)) || !Number.isSafeInteger(Number(row.id))) continue;
    const add = (stage: WorkflowStage, state: TaskState, milestoneAt: string | null = null, flightDay: string | null = null) => {
      const id = JSON.stringify([company, String(row.id), stage]);
      if (result.has(id)) return;
      result.set(id, {id, reference:`#${passport.reference}`, stage, owner:passport.staff, state, milestoneAt,
        plannedFlightDay:flightDay, priority:taskPriority(state,flightDay,today), title:actions[stage]});
    };
    if (passport.passport === 'Pending' || passport.passport === 'Active') add('passport',passport.passport==='Pending'?'pending':'in-progress');
    if (passport.visa) add('visa',passport.visa==='issued'?'completed':'in-progress',passport.visa==='issued'?passport.visaDate:null);
    if (passport.officePassportPending) add('handback','pending');
    if (passport.medical) add('medical',passport.medical==='fit'?'completed':'pending',passport.medicalDate);
    if (passport.flightDate) {
      // A date schedules verification of the outcome. It cannot complete the flight task.
      const flightDay = taskDay(passport.flightDate) ?? dhakaTaskDay(new Date(passport.flightDate));
      add('flight',flightDay<today?'overdue':'pending',null,flightDay);
    }
    if (passport.iqama) add('iqama',passport.iqama==='recorded'?'completed':'pending');
  }
  return [...result.values()];
}

export function taskReminderDraft(reference: string, title: string, state: TaskState, date: string | null, language: TaskLanguage) {
  if (!/^#?\d{1,16}$|^LEAD-\d{1,16}$/.test(reference) || !['pending','in-progress','overdue'].includes(state)) return null;
  const label = state === 'overdue'
    ? language === 'bn'?'এস্কেলেশন খসড়া':'Escalation draft'
    : language === 'bn'?'রিমাইন্ডার খসড়া':'Reminder draft';
  return `${label} · ${reference}\n${title}${taskDay(date) ? `\n${language==='bn'?'নথিভুক্ত তারিখ':'Recorded date'} ${date}` : ''}`;
}

export function eligibleReassignment(
  conversation:{id?: string|null;lead_id?:number|null;assigned_staff?:string|null}, username:string,
  eligible: readonly {username:string}[],
) {
  return !conversation.id || conversation.lead_id != null || !username || conversation.assigned_staff === username ||
    !eligible.some(person=>person.username===username)
    ? null : {id:conversation.id, previous:conversation.assigned_staff??null, username};
}
