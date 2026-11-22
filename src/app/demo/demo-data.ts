import type { CompanyId } from '@/lib/companies/catalog';

export const demoAgencies = [
  { slug: 'alislah', company: 'alislah', label: 'AL ISLAH', code: 'ALI', offset: 0, count: 6 },
  { slug: 'thawabet', company: 'thawabet', label: 'THAWABET', code: 'THW', offset: 3, count: 7 },
  { slug: 'srp', company: 'srp', label: 'SRP', code: 'SRP', offset: 1, count: 5 },
  { slug: 'mahmuda', company: 'mahmuda', label: 'MAHMUDA', code: 'MHM', offset: 2, count: 8 },
  { slug: 'fly-ayman', company: 'ayman', label: 'FLY AYMAN', code: 'FLY', offset: 4, count: 6 },
] as const satisfies readonly {
  slug: string;
  company: CompanyId;
  label: string;
  code: string;
  offset: number;
  count: number;
}[];

export const demoSections = [
  { id: 'overview', label: 'Overview' },
  { id: 'passports', label: 'Passports' },
  { id: 'visa', label: 'Visa' },
  { id: 'medical', label: 'Medical' },
  { id: 'flight', label: 'Flight' },
  { id: 'staff-tasks', label: 'Staff Tasks' },
  { id: 'receipts', label: 'Receipts' },
  { id: 'reports', label: 'Reports' },
] as const;

export type DemoAgency = (typeof demoAgencies)[number];
export type DemoSection = (typeof demoSections)[number]['id'];

export function demoAgencyPath(agency: DemoAgency, section: DemoSection = 'overview') {
  return '/demo/' + agency.slug + (section === 'overview' ? '' : '/' + section);
}

const workflowExamples = [
  { passport: 'Valid', visa: 'Visa Issue', medical: 'FIT', flight: 'Completed' },
  { passport: 'Valid', visa: 'Visa Issue', medical: 'FIT', flight: 'Ticket Issued' },
  { passport: 'Valid', visa: 'Processing', medical: 'FIT', flight: 'Pending' },
  { passport: 'Pending', visa: 'Pending', medical: 'Pending', flight: 'Pending' },
  { passport: 'Valid', visa: 'Pending', medical: 'UNFIT', flight: 'Pending' },
  { passport: 'Valid', visa: 'Processing', medical: 'Pending', flight: 'Pending' },
] as const;

const taskExamples = [
  { title: 'Review passport paperwork', status: 'Pending' },
  { title: 'Check visa processing documents', status: 'In Progress' },
  { title: 'Review medical follow-up', status: 'Completed' },
  { title: 'Confirm flight paperwork', status: 'Overdue' },
] as const;

export const demoAsOf = '2026-11-23';

export function readDemoRecords(agency: DemoAgency) {
  const prefix = 'DEMO-' + agency.code;
  const applicants = Array.from({ length: agency.count }, (_, index) => ({
    id: prefix + '-P' + String(index + 1).padStart(2, '0'),
    name: 'Demo applicant ' + String(index + 1).padStart(2, '0'),
    ...workflowExamples[(agency.offset + index) % workflowExamples.length],
  }));

  const tasks = taskExamples.map((task, index) => ({
    ...task,
    id: prefix + '-T' + (index + 1),
    applicant: applicants[(agency.offset + index) % applicants.length].id,
    assignee: 'Demo staff ' + (index % 2 + 1),
    due: ['2026-11-24', '2026-11-25', '2026-11-22', '2026-11-21'][index],
  }));

  const receipts = applicants.slice(0, agency.count - 2).map((applicant, index) => ({
    id: prefix + '-R' + (index + 1),
    applicant: applicant.id,
    amount: 5000 + agency.offset * 1000 + index * 2500,
    status: index === 1 ? 'Pending' : 'Paid',
  }));

  return { applicants, tasks, receipts };
}

export function summarizeDemo({ applicants, tasks, receipts }: ReturnType<typeof readDemoRecords>) {
  const visaIssued = applicants.filter(item => item.visa === 'Visa Issue').length;
  const medicalFit = applicants.filter(item => item.medical === 'FIT').length;
  const flightsCompleted = applicants.filter(item => item.flight === 'Completed').length;
  const openTasks = tasks.filter(item => item.status !== 'Completed').length;
  const overdueTasks = tasks.filter(item => item.status === 'Overdue').length;
  const paidTotal = receipts.reduce((sum, item) => item.status === 'Paid' ? sum + item.amount : sum, 0);
  const pendingTotal = receipts.reduce((sum, item) => item.status === 'Pending' ? sum + item.amount : sum, 0);
  return { passports: applicants.length, visaIssued, medicalFit, flightsCompleted, openTasks, overdueTasks, paidTotal, pendingTotal };
}
