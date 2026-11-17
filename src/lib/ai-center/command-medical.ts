import 'server-only';
import { AccessError } from '@/lib/security/access';
import type { CompanyId } from '@/lib/companies/catalog';
import type { MedicalCheckState, MedicalEnqueueResult } from '@/lib/medical-reports/types';
import { validMedicalEnqueue, validMedicalState } from '@/lib/medical-reports/validation';
import { normalizePassportNumber } from '@/lib/tools/passport';
import { commandObject, commandUuid } from './command-validation';

export type MedicalCheckPort = {
  state(): Promise<MedicalCheckState>;
  enqueue(passportNumber?: string): Promise<MedicalEnqueueResult>;
};
export type MedicalCommandResult = { reply: string; state?: MedicalCheckState; queued?: MedicalEnqueueResult };
export const medicalCommandClarification = 'এই বার্তায় Wafid-এ মেডিকেল চেক শুরু করার নির্দেশের সঙ্গে একটি সঠিক পাসপোর্ট নম্বর, অথবা এই কোম্পানির সব Medical Pending পাসপোর্ট বলুন। দৈনিক চেক চালু/বন্ধ করার জন্য নিচের নিয়ন্ত্রণ ব্যবহার করুন।';

function currentInstruction(message: string): string {
  return message.normalize('NFKC').replace(/[০-৯]/g, value => String('০১২৩৪৫৬৭৮৯'.indexOf(value)))
    .replace(/```[\s\S]*?```|`[^`\n]*`|"[^"\n]*"|'[^'\n]*'|“[^”]*”|‘[^’]*’/g, ' ')
    .replace(/^\s*>.*$/gm, ' ').trim();
}

/** Only the current owner's unquoted request grants queueing authority. */
export function medicalCheckIntent(message: string, passportNumber?: string, company?: CompanyId): boolean {
  const text = currentInstruction(message);
  if (/\b(?:do\s+not|don['’]?t|never|must\s+not|should\s+not|how|example|quote|note|history|if|whether)\b|\b(?:did|have|has|was|were|is)\b[^.!?\n]*\b(?:check|checked|run|running|start|started)\b|\b(?:result|report|status|progress)\b[^.!?\n]*\b(?:show|tell|display)\b|\b(?:show|tell|display)\b[^.!?\n]*\b(?:result|report|status|progress)\b|কীভাবে|কিভাবে|উদাহরণ|উদ্ধৃতি|নোট|যদি|হয়েছে\s*কি|হয়েছে\s*কি|হয়েছিল|হয়েছিল|করেছ|করেছে|করেছিল|(?:কর[\p{L}\p{M}]*|চেক|যাচাই|শুরু)\s+(?:না|নয়|নয়)(?![\p{L}\p{M}\p{N}])/iu.test(text)) return false;
  if (/\b(?:all|every)\s+compan(?:y|ies)\b|সব\s*কোম্পানি|সকল\s*কোম্পানি/i.test(text)) return false;
  if (company) {
    const aliases: Record<CompanyId, RegExp> = {
      alislah: /\bal\s*islah\b|আল\s*ইসলাহ/i, thawabet: /\bthawabet\b|থাওয়াবেত|থাওয়াবেত/i,
      srp: /\bs\.?\s*r\.?\s*p\.?\b|এস\s*আর\s*পি/i, mahmuda: /\bmahmuda\b|মাহমুদা/i, ayman: /\b(?:fly\s*)?ayman\b|আয়মান|আয়মান/i,
    };
    if (Object.entries(aliases).some(([key, pattern]) => key !== company && pattern.test(text))) return false;
  }
  if (!/\b(?:medical|wafid)\b|মেডিকেল|ওয়াফিদ|ওয়াফিদ/i.test(text)) return false;
  if (!/\b(?:check|verify|run|start|process)\b|(?:চেক|যাচাই|পরীক্ষা|শুরু)\s*(?:কর(?:ুন|ো|ও|ে\s*(?:দিন|দাও))|করে)/i.test(text)) return false;
  // A model may not silently turn a one-passport request into a company-wide run.
  const numbers = [...text.matchAll(/(?<![\p{L}\p{N}])[a-z0-9]{5,20}(?![\p{L}\p{N}])/giu)]
    .map(match => match[0].toUpperCase()).filter(value => /\d/.test(value));
  if (passportNumber) return numbers.length > 0 && numbers.every(value => value === passportNumber);
  return numbers.length === 0 && /\bpending\b|পেন্ডিং|অপেক্ষমাণ/i.test(text)
    && /\b(?:all|every|entire|whole)\b|সব|সকল|পুরো|সম্পূর্ণ|সবগুলো/i.test(text);
}

export function medicalQueuedReply(result: MedicalEnqueueResult): string {
  if (result.status === 'idle') return 'নতুন মেডিকেল চেকের কাজ যোগ হয়নি। উপযুক্ত Medical Pending পাসপোর্ট নেই, অথবা তাদের চেক ইতিমধ্যে সারিতে আছে।';
  return `${result.queued}টি পাসপোর্টের Wafid মেডিকেল চেক সারিতে যোগ হয়েছে। সার্ভার একে একে চেক করবে; এখনো নতুন FIT বা তথ্য সংরক্ষণের ফল পাওয়া যায়নি। ফল নিচের মেডিকেল চেক প্যানেলে দেখা যাবে।`;
}

export function medicalStatusReply(state: MedicalCheckState): string {
  const count = state.counts;
  return `এই কোম্পানির দৈনিক Wafid চেক ${state.enabled ? 'চালু' : 'বন্ধ'}। সময়: সকাল ১০টা, ঢাকা। জাতীয়তা: বাংলাদেশি।\nসারিতে: ${count.queued}; চলছে: ${count.running}; সংরক্ষিত FIT: ${count.saved}; FIT নয়/অপেক্ষমাণ: ${count.not_fit}; ফল পাওয়া যায়নি: ${count.not_found}; আজ বাদ: ${count.blocked}; ব্যর্থ: ${count.failed}; রেকর্ড বদলেছে: ${count.conflict}।\nCAPTCHA-র নির্ধারিত চেষ্টা শেষ হলে সেই পাসপোর্ট আজ বাদ যাবে। দৈনিক চেক চালু থাকলে পরের দিন নতুন করে চেষ্টা হবে।`;
}

export function createMedicalCommandTools(load: (() => Promise<MedicalCheckPort>) | undefined, message: string, company: CompanyId) {
  let port: Promise<MedicalCheckPort> | undefined;
  const getPort = () => {
    if (!load) throw new AccessError(503, 'MEDICAL_CHECK_UNAVAILABLE');
    return port ??= load();
  };
  return async function run(name: string, raw: unknown): Promise<MedicalCommandResult | { clarification: string }> {
    if (name === 'get_medical_check_status') {
      commandObject(raw, []);
      const state = await (await getPort()).state();
      if (!validMedicalState(state, company)) throw new AccessError(503, 'MEDICAL_CHECK_INVALID_RESPONSE');
      return { state, reply: medicalStatusReply(state) };
    }
    if (name !== 'start_medical_check') throw new AccessError(400, 'AI_TOOL_DENIED');
    const args = commandObject(raw, ['passportNumber']);
    let passportNumber: string | undefined;
    if (Object.hasOwn(args, 'passportNumber')) {
      try { passportNumber = normalizePassportNumber(args.passportNumber); }
      catch { return { clarification: medicalCommandClarification }; }
    }
    if (!medicalCheckIntent(message, passportNumber, company)) return { clarification: medicalCommandClarification };
    const queued = await (await getPort()).enqueue(passportNumber);
    if (!queued || !validMedicalEnqueue(queued, company, queued.requestId)) throw new AccessError(503, 'MEDICAL_CHECK_INVALID_RESPONSE');
    commandUuid(queued.requestId);
    return { queued, reply: medicalQueuedReply(queued) };
  };
}
