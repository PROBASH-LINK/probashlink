/** Presentation only. This never decides whether a workflow action is allowed. */
export type WorkflowStatusTone =
  | 'neutral' | 'orange' | 'yellow' | 'violet' | 'blue' | 'cyan' | 'red'
  | 'green' | 'teal' | 'lime' | 'sky' | 'amber' | 'indigo' | 'emerald'
  | 'pink' | 'fuchsia' | 'stone';

const tones: Readonly<Record<string, WorkflowStatusTone>> = {
  pending: 'orange',
  fit: 'green',
  unfit: 'red',
  new: 'violet',
  paid: 'teal',
  unpaid: 'orange',
  processing: 'sky',
  done: 'emerald',
  completed: 'emerald',
  'takamol completed': 'emerald',
  valid: 'green',
  expired: 'red',

  'payment pending': 'orange',
  'verification pending': 'yellow',
  'account pending': 'violet',
  'schedule pending': 'blue',
  'exam pending': 'cyan',
  failed: 'red',
  'certificate pending': 'green',
  'mofa finger pending': 'teal',

  ready: 'lime',
  send: 'sky',
  return: 'amber',
  submit: 'violet',
  'visa issue': 'teal',
  'mp ready': 'indigo',
  'mp done': 'emerald',
  'pp collected': 'pink',
  'pp delivery': 'fuchsia',
  'ticket issued': 'cyan',
  flight: 'blue',
  'iqama issued': 'green',
  'kafela done': 'stone',
  'visa expired': 'red',
};

export function workflowStatusTone(value: unknown): WorkflowStatusTone {
  if (typeof value !== 'string') return 'neutral';
  const key = value.trim().toLowerCase().replace(/[\s_]+/g, ' ');
  return Object.hasOwn(tones, key) ? tones[key] : 'neutral';
}
