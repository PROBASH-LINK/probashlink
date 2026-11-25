import type { MedicalRole } from '@/lib/medical/foundation';

export type Language = 'en' | 'bn';
export type TextPair = readonly [string, string];
export const roles = ['manager', 'partner', 'customer', 'master'] as const;
export const personas = {
  manager: {
    name: ['Sector manager', 'সেক্টর ম্যানেজার'],
    scope: [
      'Authorized nationwide medical orders',
      'অনুমোদিত দেশব্যাপী মেডিকেল অর্ডার',
    ],
    home: 'overview',
  },
  partner: {
    name: ['Diagnostic partner', 'ডায়াগনস্টিক পার্টনার'],
    scope: [
      'Your assigned collection tasks',
      'আপনার বরাদ্দকৃত নথি সংগ্রহের কাজ',
    ],
    home: 'orders',
  },
  customer: {
    name: ['Customer', 'গ্রাহক'],
    scope: ['Your own medical orders', 'আপনার নিজস্ব মেডিকেল অর্ডার'],
    home: 'customer',
  },
  master: {
    name: ['Master admin', 'মাস্টার অ্যাডমিন'],
    scope: [
      'Authorized cross-agency oversight',
      'অনুমোদিত আন্তঃএজেন্সি তদারকি',
    ],
    home: 'overview',
  },
} as const;
const managers: readonly MedicalRole[] = ['manager', 'master'];
const customerViews: readonly MedicalRole[] = ['manager', 'customer', 'master'];
export const areas = [
  {
    id: 'overview',
    name: ['Sector dashboard', 'সেক্টর ড্যাশবোর্ড'],
    roles: managers,
    group: 0,
  },
  {
    id: 'customer',
    name: ['Customer portal', 'গ্রাহক পোর্টাল'],
    roles: customerViews,
    group: 0,
  },
  {
    id: 'orders',
    name: ['Order management', 'অর্ডার ব্যবস্থাপনা'],
    roles,
    group: 0,
  },
  {
    id: 'partners',
    name: ['Diagnostic partners', 'ডায়াগনস্টিক পার্টনার'],
    roles: managers,
    group: 1,
  },
  {
    id: 'assignment',
    name: ['Partner assignment', 'পার্টনার বরাদ্দ'],
    roles: managers,
    group: 1,
  },
  {
    id: 'appointments',
    name: ['Appointments & booking', 'অ্যাপয়েন্টমেন্ট ও বুকিং'],
    roles: customerViews,
    group: 1,
  },
  {
    id: 'requirements',
    name: ['Required documents', 'প্রয়োজনীয় নথি'],
    roles: customerViews,
    group: 2,
  },
  {
    id: 'verification',
    name: ['Document verification', 'নথি যাচাই'],
    roles: managers,
    group: 2,
  },
  {
    id: 'results',
    name: ['Processing & results', 'প্রক্রিয়া ও ফলাফল'],
    roles: customerViews,
    group: 2,
  },
  {
    id: 'complaints',
    name: ['Complaints & escalation', 'অভিযোগ ও এস্কেলেশন'],
    roles: customerViews,
    group: 2,
  },
] as const;
export type AreaId = (typeof areas)[number]['id'];
export type Order = { id: string; status: string };
export function medicalPath(
  role: MedicalRole,
  area: AreaId,
  lang: Language,
  order?: string,
) {
  const query = new URLSearchParams({ role, area });
  if (lang === 'bn') query.set('lang', lang);
  if (order) query.set('order', order);
  return '/medical?' + query.toString();
}
