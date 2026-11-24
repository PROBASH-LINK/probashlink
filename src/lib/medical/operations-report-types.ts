export type OperationsActor = Readonly<{
  subject: string;
  organization: string;
  role: 'manager' | 'master';
  sector: 'medical';
}>;
export type OperationsMetric = Readonly<{
  key: string;
  label: string;
  value: number | null;
  unit: 'count' | 'ratio' | 'minutes' | 'bdt_minor';
  numerator: number | null;
  denominator: number | null;
  source: string;
  period: string;
  definition: string;
  drilldown: string;
}>;
export type OperationalSource = Readonly<{
  sourceRef: string;
  recordRef: string;
  category: 'assignment' | 'capacity' | 'documents' | 'payment' | 'complaint' | 'communication' | 'routine';
  kind: string;
  level: 1 | 2 | 3;
  status: 'open' | 'resolved';
  observedAt: string;
  drilldown: string;
}>;
export type OperationsPartner = Readonly<{
  ref: string;
  district: string | null;
  available: boolean;
  capacity: number | null;
  assigned: number;
  confirmed: number;
  completed: number;
  rejectedDocuments: number;
  deadlineMet: number;
  deadlineObserved: number;
  complaints: number | null;
  payableRefs: string[];
}>;
export type OperationsDistrict = Readonly<{
  district: string;
  districtBn: string;
  orders: number;
  availableSlots: number | null;
  recommendation: 'recruit' | 'pause' | 'monitor' | 'insufficient_evidence';
  coverageGaps: number;
  capacityGaps: number;
  repeatedFailures: number;
}>;
export type OperationsAutomation = Readonly<{
  key: string;
  label: string;
  state: 'observed' | 'no_evidence';
  lastSuccess: string | null;
  lastFailure: string | null;
  pending: number | null;
  retrying: number | null;
  failed: number | null;
  auditRef: string | null;
  drilldown: string;
}>;
export type OperationsReport = Readonly<{
  synthetic: true;
  asOf: string;
  period: string;
  metrics: OperationsMetric[];
  finance: OperationsMetric[];
  marketing: OperationsMetric[];
  partners: OperationsPartner[];
  geography: OperationsDistrict[];
  signals: OperationalSource[];
  automation: OperationsAutomation[];
  targets: { routineAutomation: 0.9; customerSatisfaction: 0.95 };
}>;
export const operationsPaths = {
  operations: '/medical/operations',
  assignments: '/medical/partners/manager/assignments',
  documents: '/medical/partners/manager/documents',
  partners: '/medical/partners/manager',
  finance: '/medical/finance/manager',
  masterFinance: '/medical/finance/master',
  marketing: '/marketing-dashboard/medical/analytics',
  geography: '/marketing-dashboard/medical/geography',
  complaints: '/marketing-dashboard/medical/complaints',
  communication: '/marketing-dashboard/medical/automation',
} as const;
export class OperationsReportError extends Error {
  readonly code = 'forbidden';
  readonly status = 403;
  constructor() {
    super('forbidden');
  }
}
