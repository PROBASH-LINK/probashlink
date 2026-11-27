export const medicalMarketingApi = '/api/medical/marketing';
export const medicalMarketingPage = '/marketing-dashboard/medical';

export function medicalMarketingEnabled(host: string) {
  return process.env.NODE_ENV === 'development' && process.env.APP_ENV === 'localqa' &&
    process.env.PL_MEDICAL_LOCAL_PREVIEW === '1' && process.env.PROBASHLINK_LOCAL_READ_ONLY === 'true' &&
    ['localhost:3000','127.0.0.1:3000'].includes(host);
}

export const medicalMarketingSections = {
  overview: 'সারসংক্ষেপ',
  'customer-campaigns': 'গ্রাহক ক্যাম্পেইন',
  'partner-campaigns': 'পার্টনার নিয়োগ',
  campaigns: 'ক্যাম্পেইন খসড়া ও অনুমোদন',
  content: 'কনটেন্ট লাইব্রেরি',
  leads: 'লিড ব্যবস্থাপনা',
  geography: 'এলাকার চাহিদা ও কভারেজ',
  budget: 'বাজেট পরিকল্পনা',
  analytics: 'মার্কেটিং বিশ্লেষণ',
  routing: 'AI কথোপকথন রাউটিং',
  automation: 'Official WhatsApp অটোমেশন',
  complaints: 'অভিযোগ ও এসকেলেশন',
} as const;
export type MedicalMarketingSection = keyof typeof medicalMarketingSections;
export function isMedicalMarketingSection(value: unknown): value is MedicalMarketingSection {
  return typeof value === 'string' && Object.hasOwn(medicalMarketingSections,value);
}
