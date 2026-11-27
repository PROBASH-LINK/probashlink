export const marketingSections = [
  'overview',
  'customer_campaigns',
  'partner_campaigns',
  'campaigns',
  'content',
  'leads',
  'geography',
  'budget',
  'analytics',
] as const;
export const marketingStreams = ['customer', 'partner'] as const;
export const marketingChannels = [
  'facebook',
  'instagram',
  'click_to_whatsapp',
  'landing_page',
  'organic',
  'authorized_retargeting',
] as const;
export const marketingAssets = [
  'service_promo',
  'customer_awareness',
  'partner_recruitment',
  'celebrity_video',
  'education',
  'website_banner',
  'social_post',
] as const;
export const marketingSources = [
  'website',
  'official_whatsapp',
  'facebook',
  'instagram',
  'organic',
  'referral',
] as const;
export const marketingCategories = [
  'medical_service',
  'partner_application',
  'payment_guidance',
  'general_support',
] as const;
export const marketingConsents = ['unknown', 'granted', 'denied'] as const;
export type MarketingSection = (typeof marketingSections)[number];
export type MarketingStream = (typeof marketingStreams)[number];
export type MarketingChannel = (typeof marketingChannels)[number];
export type MarketingAsset = (typeof marketingAssets)[number];
export type MarketingSource = (typeof marketingSources)[number];
export type MarketingCategory = (typeof marketingCategories)[number];
export type MarketingConsent = (typeof marketingConsents)[number];
export type MarketingActor = Readonly<{
  subject: string;
  organization: string;
  sector: 'medical';
  role: 'manager' | 'master' | 'marketing';
}>;
export type MarketingDecision = 'draft' | 'approved' | 'rejected';
export type MarketingDraft = Readonly<{
  id: string;
  status: MarketingDecision;
  canReview: boolean;
  createdAt: string;
}>;
export type MarketingCampaign = MarketingDraft &
  Readonly<{
    stream: MarketingStream;
    channel: MarketingChannel;
    asset: MarketingAsset;
    district: string | null;
    plannedMinor: number;
    copy: string;
    landingPath: string;
    publication: 'draft_only';
    contentId: string | null;
    destination: 'official_meta_whatsapp' | 'medical_website';
    provider: 'meta_ads' | 'web';
    audience: 'service_area' | 'consent_required';
  }>;
export type MarketingContent = MarketingDraft &
  Readonly<{ asset: MarketingAsset; copy: string; publication: 'unpublished' }>;
export type MarketingLead = Readonly<{
  id: string;
  source: MarketingSource;
  category: MarketingCategory;
  contactRef: string | null;
  campaignId: string | null;
  consent: MarketingConsent;
  followUpEligible: boolean;
  orderId: string | null;
  conversion: 'inquiry' | 'confirmed_order' | 'verified_payment';
  createdAt: string;
}>;
export type BudgetPlan = MarketingDraft &
  Readonly<{ totalMinor: number; customerPercent: number; customerMinor: number; partnerMinor: number }>;
export type MarketingBudget = Readonly<{
  currency: 'BDT';
  customerPercent: number;
  partnerPercent: number;
  totalMinor: number | null;
  customerMinor: number | null;
  partnerMinor: number | null;
  proposals: BudgetPlan[];
}>;
export type MarketingGeo = Readonly<{
  district: string;
  districtBn: string;
  orders: number;
  recentOrders: number;
  previousOrders: number;
  coverageGaps: number;
  capacityGaps: number;
  repeatedFailures: number;
  availableSlots: number | null;
  recommendation: 'recruit' | 'pause' | 'monitor' | 'insufficient_evidence';
  reasons: ('coverage_gap' | 'capacity_gap' | 'repeated_failures' | 'demand_growth' | 'sufficient_capacity')[];
}>;
export type MarketingAnalytics = Readonly<{
  synthetic: true;
  impressions: number | null;
  inquiries: number;
  visits: number | null;
  leads: number;
  applications: number | null;
  confirmedOrders: number | null;
  verifiedPayments: number | null;
  attributedOrders: number;
  attributedPaid: number;
  spendMinor: number | null;
  costPerLeadMinor: number | null;
  customerAcquisitionCostMinor: number | null;
  conversionRate: number | null;
  returnOnAdSpend: number | null;
  partnerCampaigns: number;
  partnerLeads: number;
  partnerApplications: number | null;
}>;
export type MarketingView = Readonly<{
  section: MarketingSection;
  synthetic: true;
  history: { action: string; record: string; at: string }[];
  campaigns: MarketingCampaign[];
  content: MarketingContent[];
  leads: MarketingLead[];
  budget: MarketingBudget;
  geography: MarketingGeo[];
  analytics: MarketingAnalytics;
  contactChoices: string[];
  linkChoices: { contactRef: string; orderId: string }[];
}>;
export class MarketingError extends Error {
  constructor(readonly code: 'invalid_input' | 'forbidden' | 'not_found' | 'conflict') {
    super(code);
  }
}
export const marketingAssetCopy: Record<MarketingAsset, string> = {
  service_promo: 'মেডিকেল সেবার নিয়ম জানুন ও ওয়েবসাইটে আবেদন করুন।',
  customer_awareness: 'সেবার তথ্য ও নথি জমার নির্দেশনা গ্রাহক পোর্টালে দেখুন।',
  partner_recruitment: 'স্থানীয় ডায়াগনস্টিক প্রতিষ্ঠান পার্টনার হতে আবেদন করতে পারে।',
  celebrity_video: 'ভিডিওর খসড়া। শিল্পীর সম্মতি ও ব্যবহারের অধিকার যাচাই বাকি।',
  education: 'অ্যাপয়েন্টমেন্টের প্রস্তুতি ও প্রয়োজনীয় নথি সম্পর্কে জানুন।',
  website_banner: 'PROBASH LINK মেডিকেল সেবার তথ্য',
  social_post: 'আবেদন ও সহায়তার জন্য অফিসিয়াল পোর্টাল দেখুন।',
};
