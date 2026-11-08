import type { CommandAction, CommandResult } from './command-types';

export class CommandActionError extends Error {}
const invalid = (): never => { throw new CommandActionError('INVALID_COMMAND_ACTION'); };
function text(value: unknown, max: number, empty = false): string {
  if (typeof value !== 'string' || value.length > max || (!empty && !value.trim()) || /[\u0000-\u001f\u007f]/.test(value.replace(/\n/g, ''))) invalid();
  return (value as string).trim();
}
export function commandDate(value: unknown): string {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) return invalid();
  const time = Date.parse(`${value}T12:00:00Z`);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== value) return invalid();
  return value;
}
export function commandPhone(value: unknown): string {
  if (typeof value !== 'string' || !/^\+?[\d ()-]{8,25}$/.test(value)) return invalid();
  let number = value.replace(/\D/g, '');
  if (number.startsWith('00')) number = number.slice(2);
  if (/^01[3-9]\d{8}$/.test(number)) number = '88' + number;
  if (!/^[1-9]\d{7,14}$/.test(number) || (number.startsWith('880') && !/^8801[3-9]\d{8}$/.test(number))) return invalid();
  return number;
}
export function parseCommandAction(value: unknown): CommandAction {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  const action = value as Record<string, unknown>;
  if (action.kind === 'followup') {
    if (Object.keys(action).some(k => !['kind','leadId','leadName','assignedTo','currentDate','nextDate','reason'].includes(k)) ||
        !Number.isSafeInteger(action.leadId) || Number(action.leadId) <= 0) return invalid();
    return { kind: 'followup', leadId: Number(action.leadId), leadName: text(action.leadName, 200),
      assignedTo: text(action.assignedTo, 200, true), currentDate: action.currentDate === null ? null : commandDate(action.currentDate),
      nextDate: commandDate(action.nextDate), reason: text(action.reason, 500) };
  }
  if (action.kind === 'whatsapp') {
    if (Object.keys(action).some(k => !['kind','to','conversationId','contactName','text','reason'].includes(k)) ||
        typeof action.conversationId !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(action.conversationId)) return invalid();
    return { kind: 'whatsapp', to: commandPhone(action.to), conversationId: action.conversationId,
      contactName: text(action.contactName, 200), text: text(action.text, 4096), reason: text(action.reason, 500) };
  }
  if (action.kind === 'chat_fallback') {
    if (Object.keys(action).some(k => !['kind','conversationId','contactName','leadId','assignedTo','currentPaused','nextPaused','reason'].includes(k)) ||
        typeof action.conversationId !== 'string' || !/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(action.conversationId) ||
        !Number.isSafeInteger(action.leadId) || Number(action.leadId) <= 0 || typeof action.currentPaused !== 'boolean' || typeof action.nextPaused !== 'boolean' || action.currentPaused === action.nextPaused) return invalid();
    return { kind: 'chat_fallback', conversationId: action.conversationId, contactName: text(action.contactName, 200), leadId: Number(action.leadId),
      assignedTo: text(action.assignedTo, 200), currentPaused: action.currentPaused, nextPaused: action.nextPaused, reason: text(action.reason, 500) };
  }
  return invalid();
}

/** Meta acceptance is never presented as a delivered/read receipt. */
export function commandSendResult(result: Record<string, unknown>): CommandResult {
  const status = typeof result.status === 'string' ? result.status : '';
  const code = typeof result.code === 'string' ? result.code : '';
  const reference = typeof result.wamid === 'string' && result.wamid.length < 250 ? result.wamid : undefined;
  if (result.ok === true) {
    if (status === 'read') return { success: true, status, reference, message: 'Meta delivery status অনুযায়ী মেসেজটি পড়া হয়েছে।' };
    if (status === 'delivered') return { success: true, status, reference, message: 'Meta delivery status অনুযায়ী মেসেজটি পৌঁছেছে।' };
    if (['queued','processing','sending'].includes(status)) return { success: true, status, reference, message: 'অনুরোধটি প্রক্রিয়াধীন। Live Chat-এ মেসেজের পরবর্তী অবস্থা দেখুন।' };
    if (status === 'sent' || status === 'accepted') return { success: true, status, reference, message: 'Meta মেসেজটি গ্রহণ করেছে। পৌঁছানো বা পড়ার অবস্থা Live Chat-এ দেখুন।' };
    return { success: false, status: 'unknown', reference, message: 'পাঠানোর চূড়ান্ত অবস্থা পাওয়া যায়নি। আবার পাঠানোর আগে Live Chat-এ যাচাই করুন।' };
  }
  const errors: Record<string, string> = {
    TEMPLATE_REQUIRED: '২৪ ঘণ্টার reply window বন্ধ। Live Chat থেকে অনুমোদিত template ব্যবহার করুন অথবা নতুন incoming message-এর অপেক্ষা করুন।',
    WINDOW_EXPIRED: 'Reply window বন্ধ। অনুমোদিত template প্রয়োজন।',
    RATE_LIMITED: 'পাঠানোর সীমা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    SEND_OUTCOME_UNKNOWN: 'পাঠানোর ফল নিশ্চিত নয়। নতুন করে পাঠাবেন না; Live Chat-এ যাচাই করুন।',
    IDEMPOTENCY_CONFLICT: 'এই অনুরোধের আগের ফল Live Chat-এ যাচাই করুন।',
    NO_CONVERSATION: 'এই নম্বরের WhatsApp conversation যাচাই করা যায়নি।',
  };
  return { success: false, status: ['TEMPLATE_REQUIRED','WINDOW_EXPIRED'].includes(code) ? 'template_required' : code === 'SEND_OUTCOME_UNKNOWN' || status === 'needs_review' || code === 'IDEMPOTENCY_CONFLICT' ? 'unknown' : 'failed',
    message: errors[code] || 'মেসেজ পাঠানো হয়নি। Live Chat-এর delivery status যাচাই করুন।' };
}
