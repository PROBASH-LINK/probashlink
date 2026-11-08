/** Only these existing tables/fields are editable by the AI owner. */
export const collections = {
  jobs: { table: 'ai_jobs', title: 'AI Jobs', description: 'চাকরি, বেতন ও প্রসেসিং খরচের অনুমোদিত তথ্য', fields: { job_title: 180, country: 100, salary: 300, duty_hours: 300, benefit: 3000, requirements: 5000, cost: 1000 }, required: ['job_title', 'country', 'salary', 'duty_hours'], active: true },
  faqs: { table: 'ai_faqs', title: 'FAQs', description: 'গ্রাহকদের সাধারণ প্রশ্নের নির্ভরযোগ্য উত্তর', fields: { question: 1000, answer: 10000 }, required: ['question', 'answer'], active: false },
  info: { table: 'ai_company_info', title: 'Company Info', description: 'কোম্পানি, অফিস ও সেবার তথ্য', fields: { topic: 200, details: 10000 }, required: ['topic', 'details'], active: false },
  moderation: { table: 'ai_bad_words', title: 'Auto Mod', description: 'অনুপযুক্ত শব্দ শনাক্ত করার বর্তমান তালিকা', fields: { word: 300 }, required: ['word'], active: false },
  instructions: { table: 'ai_instructions', title: 'AI Settings', description: 'উত্তর দেওয়ার নিয়ম ও ব্যবসার নির্দেশিকা', fields: { title: 200, content: 14000 }, required: ['title', 'content'], active: true },
} as const;
export type Collection = keyof typeof collections;
export type AiRecord = { id: number; is_active?: boolean | null; [field: string]: string | number | boolean | null | undefined };
export function isCollection(value: string): value is Collection { return Object.hasOwn(collections, value); }
export class AiInputError extends Error {}
export function recordValues(resource: Collection, body: Record<string, unknown>, partial = false) {
  const config = collections[resource];
  const allowed = new Set<string>(Object.keys(config.fields));
  if (config.active) allowed.add('is_active');
  if (!Object.keys(body).length || Object.keys(body).some(key => !allowed.has(key))) throw new AiInputError('INVALID_FIELDS');
  const output: Record<string, string | boolean> = {};
  for (const [key, value] of Object.entries(body)) {
    if (key === 'is_active') { if (typeof value !== 'boolean') throw new AiInputError('INVALID_VALUE'); output[key] = value; continue; }
    const max = (config.fields as Record<string, number>)[key];
    if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new AiInputError('INVALID_VALUE');
    output[key] = value.trim();
  }
  for (const key of config.required) if ((!partial || key in body) && !output[key]) throw new AiInputError('REQUIRED_FIELD');
  return output;
}
export function positiveId(value: unknown) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0) throw new AiInputError('INVALID_ID');
  return value;
}
export const secretKeys = ['gemini_api_key', 'ultramsg_token', 'wa_token', 'wa_verify_token', 'fb_verify_token', 'fb_page_token_1', 'fb_page_token_2', 'wa_app_secret', 'meta_app_secret', 'ultramsg_webhook_relay_secret'] as const;
export type SecretKey = typeof secretKeys[number];
export const publicSettingKeys = ['ai_provider', 'openai_model', 'gemini_model', 'training_mode', 'wa_phone_id', 'wa_business_account_id'] as const;
export function publicSettings(rows: { key: string; value: string }[]) {
  return Object.fromEntries(rows.filter(row => (publicSettingKeys as readonly string[]).includes(row.key)).map(row => [row.key, row.value]));
}
export const fieldLabels: Record<string, string> = { job_title: 'Job title', country: 'Country', salary: 'Salary', duty_hours: 'Duty hours', benefit: 'Benefits', requirements: 'Requirements', cost: 'Processing cost', question: 'Question', answer: 'Answer', topic: 'Topic', details: 'Details', word: 'শব্দ / বাক্যাংশ', title: 'Title', content: 'নির্দেশিকা' };
