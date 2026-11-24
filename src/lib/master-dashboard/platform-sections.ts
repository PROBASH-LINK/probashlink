export const platformSections = {
  overview: { bn: 'নির্বাহী সারসংক্ষেপ', en: 'Executive overview' },
  agencies: { bn: 'এজেন্সি ব্যবস্থাপনা', en: 'Agency management' },
  users: { bn: 'ব্যবহারকারী ও অনুমতি', en: 'Users & permissions' },
  approvals: { bn: 'অনুমোদন', en: 'Approvals' },
  audit: { bn: 'অডিট ও নিরাপত্তা', en: 'Audit & security' },
  health: { bn: 'সিস্টেম ও সংযোগ', en: 'System & integrations' },
} as const;

export type PlatformSection = keyof typeof platformSections;
export function isPlatformSection(value: unknown): value is PlatformSection {
  return typeof value === 'string' && Object.hasOwn(platformSections, value);
}
