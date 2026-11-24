import type { DocumentKind } from '@/lib/medical/task';

export const documentLabels: Record<DocumentKind, { en: string; bn: string }> = {
  passport_scan: { en: 'Passport Scan Copy', bn: 'পাসপোর্টের স্ক্যান কপি' },
  passport_size_photo: { en: 'Passport-size Photo', bn: 'পাসপোর্ট সাইজের ছবি' },
  guided_camera_photo: { en: 'Guided Camera-captured Photo', bn: 'নির্দেশনা অনুসরণ করে ক্যামেরায় তোলা ছবি' },
};
