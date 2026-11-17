'use client';
const messages: Record<string, string> = {
  INVALID_COMMAND_ACTION: 'কাজের তথ্য সঠিক নয়। নতুন করে কমান্ড দিয়ে খসড়া তৈরি করুন।',
  COMMAND_RECORD_CHANGED: 'রেকর্ড বা দায়িত্ব পরিবর্তিত হয়েছে। নতুন তথ্য নিয়ে আবার খসড়া তৈরি করুন।',
  COMMAND_NOT_SAVED: 'কাজটি সংরক্ষিত হয়নি। রেকর্ডের বর্তমান অবস্থা যাচাই করুন।',
  INVALID_FOLLOWUP_DATE: 'আজ বা পরের একটি সঠিক follow-up তারিখ দিন।',
  AI_TOOL_DENIED: 'এই কাজের অনুমোদিত tool পাওয়া যায়নি। নির্দিষ্ট তথ্য দিয়ে আবার বলুন।',
  AI_TOOL_LIMIT: 'এই কমান্ডে কাজের সীমা হয়েছে। অনুরোধটি ছোট করে আবার বলুন।',
  AI_KNOWLEDGE_UNAVAILABLE: 'অনুমোদিত ব্যবসার তথ্য এখন পাওয়া যাচ্ছে না। Knowledge-এর অবস্থা যাচাই করুন।',
  AI_COMMAND_INVALID_INPUT: 'প্রশ্নটি ছোট ও স্পষ্ট করে লিখুন।',
  AI_COMMAND_INVALID_HISTORY: 'এই আলোচনা অনেক বড় হয়েছে। নতুন আলোচনা শুরু করে আবার প্রশ্ন করুন।',
  AI_COMMAND_INVALID_RESPONSE: 'AI যাচাইযোগ্য উত্তর তৈরি করতে পারেনি। প্রশ্নটি নির্দিষ্ট করে আবার বলুন।',
  AI_COMMAND_INVALID_DATE: 'আজ থেকে এক বছরের মধ্যে নির্দিষ্ট follow-up তারিখ দিন।',
  AI_COMMAND_INVALID_PHONE: 'সঠিক WhatsApp নম্বর দিন।',
  AI_COMMAND_DATA_UNAVAILABLE: 'বর্তমান রেকর্ড পাওয়া যাচ্ছে না। কিছুক্ষণ পর চেষ্টা করুন।',
  AI_OWNER_REQUIRED: 'এই AI Center পরিচালনার জন্য মালিকের যাচাইকৃত অ্যাকাউন্ট প্রয়োজন।',
  AI_RECORD_CHANGED: 'অন্য জায়গা থেকে এই তথ্য বদলেছে। Refresh করে আবার চেষ্টা করুন।',
  AI_KEY_REQUIRED: 'Connect AI-তে provider key সেট করুন।',
  AI_MODEL_REQUIRED: 'Connect AI-তে উপলব্ধ model নির্বাচন করুন।',
  AI_CREDENTIAL_OR_MODEL_REJECTED: 'Provider key বা model গ্রহণ করেনি। Connect AI থেকে সংযোগ যাচাই করুন।',
  AI_RATE_LIMITED: 'এখন request limit হয়েছে। একটু পরে আবার চেষ্টা করুন।',
  AI_PROVIDER_UNAVAILABLE: 'AI provider এখন উত্তর দিচ্ছে না। একটু পরে চেষ্টা করুন।',
  AI_COLLECTION_LIMIT: 'তালিকাটি প্রদর্শনের সীমার চেয়ে বড়। তথ্য মুছে ফেলবেন না; pagination প্রয়োজন।',
  USE_HOSTING_SECRET_SETTINGS: 'Production key hosting-এর server secret settings থেকে বদলাতে হবে।',
  SIGN_IN_REQUIRED: 'সেশন শেষ হয়েছে। আবার লগইন করুন।',
  REQUIRED_FIELD: 'প্রয়োজনীয় ঘরগুলো পূরণ করুন।',
  AI_CONTEXT_TOO_LARGE: 'সক্রিয় নির্দেশিকা অনেক বড়; নির্দেশিকাগুলো সংক্ষিপ্ত করুন।',
  CHANNEL_NOT_READY: 'Channel identity, webhook signature ও automatic mode যাচাই করে আবার চেষ্টা করুন।',
  AI_CHANNEL_UNAVAILABLE: 'Live channel service পাওয়া যাচ্ছে না। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
  PROVIDER_REJECTED: 'Meta এই token বা app access গ্রহণ করেনি। App secret ও token একই app-এর কি না যাচাই করুন।',
  FACEBOOK_PERMISSIONS_REQUIRED: 'Page token-এ pages_messaging, pages_manage_metadata, pages_read_engagement, pages_read_user_content ও pages_manage_engagement permissions প্রয়োজন।',
  APP_SECRET_MISMATCH: 'Meta app secret ও WhatsApp token একই app-এর নয়।',
  WABA_ID_REQUIRED: 'WhatsApp Business Account ID পাওয়া যায়নি। Meta app-এর account access যাচাই প্রয়োজন।',
  WHATSAPP_SETUP_CREDENTIALS_REQUIRED: 'WhatsApp token, verify token এবং Meta app secret প্রয়োজন।',
  SUBSCRIPTION_READBACK_FAILED: 'Webhook subscription পরিবর্তনের ফল নিশ্চিত হয়নি। Meta app থেকে যাচাই করুন।',
};
export function aiErrorMessage(code:unknown){return typeof code==='string'&&messages[code]?messages[code]:'কাজটি সম্পন্ন হয়নি। তথ্য ও সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';}
export async function aiRequest<T>(resource: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api/ai-center/${resource}`, { method, cache: 'no-store', credentials: 'same-origin', headers: body === undefined ? undefined : { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(aiErrorMessage(data.error));
  return data;
}
export type AiSettings = { settings: Record<string, string>; configured: Record<string, boolean>; editable: boolean; managed: string[] };
