import type { CommandAction } from './command-types';
import { commandPhone, resolveCommandDate } from './command-validation';

/** A conservative current-message gate, not a general natural-language proof.
 * Quoted/reference text and previous turns never grant action authority. */
function instructionText(message: string) {
  return message.normalize('NFKC').replace(/[০-৯]/g, digit => String('০১২৩৪৫৬৭৮৯'.indexOf(digit)))
    .replace(/```[\s\S]*?```|`[^`\n]*`|"[^"\n]*"|'[^'\n]*'|“[^”]*”|‘[^’]*’/g, ' ')
    .replace(/^\s*>.*$/gm, ' ').trim();
}
export function hasCurrentCommandIntent(message: string, kind: CommandAction['kind']) {
  const text = instructionText(message);
  // A negative instruction cannot authorize even a review draft. Ambiguous
  // multi-part requests can be restated as a single explicit action.
  if (/\b(?:do\s+not|don['’]?t|never|must\s+not|should\s+not)\b|(?:পাঠা[\p{L}\p{M}]*|কর[\p{L}\p{M}]*|বদলা[\p{L}\p{M}]*|লিখ[\p{L}\p{M}]*)\s+(?:না|নয়|নয়)(?![\p{L}\p{M}\p{N}])/iu.test(text)) return false;
  if (kind === 'chat_fallback') return /(?:AI|এআই)\s*(?:fallback|সহায়তা|সহায়তা)/i.test(text) && /\b(?:pause|resume)\b|(?:বন্ধ|চালু)\s*কর(?:ুন|ো|ে\s*দিন)/i.test(text);
  const subject = kind === 'followup' ? /follow[ -]?up|ফলো[ -]?আপ/i : /whats\s*app|হোয়াটসঅ্যাপ|হোয়াটসঅ্যাপ|হোয়াটসএপ|হোয়াটসএপ/i;
  const request = /\b(?:move|change|update|set|schedule|reschedule|prepare|create|draft|write|send)\b|খসড়া|খসড়া|নির্ধারণ|বদল|পরিবর্তন|সেট\s*(?:কর|করে)|তৈরি|পাঠা(?:ন|ও)|লিখে\s*(?:দিন|দাও)/i;
  return subject.test(text) && request.test(text);
}
export function commandIntentMatches(message: string, action: CommandAction, now = new Date()) {
  if (!hasCurrentCommandIntent(message, action.kind)) return false;
  const text = instructionText(message);
  if (action.kind === 'followup') {
    const ids = [...text.matchAll(/(?:\blead|লিড)\s*#?\s*(\d+)/gi)].map(match => Number(match[1]));
    if (!ids.length || ids.some(id => id !== action.leadId)) return false;
    const dates = [...text.matchAll(/(?<![\p{L}\p{N}])(?:20\d{2}-\d{2}-\d{2}|day after tomorrow|tomorrow|today|আগামীকাল|পরশু|আজকে|আজ)(?![\p{L}\p{N}])/giu)];
    if (!dates.length) return false;
    try { return dates.every(match => resolveCommandDate(match[0], now) === action.nextDate); } catch { return false; }
  }
  const ids = [...text.matchAll(/\b[a-f0-9]{8}-[a-f0-9]{4}-[1-5][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\b/gi)].map(match => match[0].toLowerCase());
  if (action.kind === 'chat_fallback') {
    if (!ids.length || ids.some(id => id !== action.conversationId.toLowerCase())) return false;
    const pause = /\bpause\b|বন্ধ\s*কর/i.test(text), resume = /\bresume\b|চালু\s*কর/i.test(text);
    return pause !== resume && action.nextPaused === pause;
  }
  if (ids.length) return ids.every(id => id === action.conversationId.toLowerCase());
  const phones = [...text.matchAll(/(?<![\p{L}\p{N}])\+?\d[\d ()-]{6,23}\d(?![\p{L}\p{N}])/gu)].flatMap(match => {
    try { return [commandPhone(match[0])]; } catch { return []; }
  });
  return phones.length > 0 && phones.every(phone => phone === action.to);
}

export const commandIntentClarification = (kind: CommandAction['kind']) => kind === 'chat_fallback'
  ? 'এই বার্তায় একটি সঠিক conversation ID এবং AI fallback pause/বন্ধ বা resume/চালু করার নির্দেশ একসঙ্গে দিন। দায়িত্বপ্রাপ্ত স্টাফ বদলাবে না; resume পরবর্তী নতুন customer message-এর জন্য প্রযোজ্য।'
  : kind === 'followup'
  ? 'এই বার্তায় Lead ID, নতুন তারিখ এবং follow-up খসড়া তৈরির নির্দেশ একসঙ্গে লিখুন। পুরোনো আলোচনা, তালিকা বা নোট থেকে পরিবর্তনের অনুমতি নেওয়া হবে না।'
  : 'এই বার্তায় সঠিক WhatsApp নম্বর বা conversation ID, কী লিখতে হবে এবং খসড়া তৈরির নির্দেশ একসঙ্গে দিন। পুরোনো আলোচনা বা রেকর্ডের লেখা প্রাপক বা পাঠানোর অনুমতি নয়।';
