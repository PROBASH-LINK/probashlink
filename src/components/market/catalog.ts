import type { CompanyId } from '@/lib/companies/catalog';

export type Bilingual = { bn: string; en: string };
export type Country = Bilingual & { id: string; image: string; publishedGuide?: boolean };
export type Work = Bilingual & { id: string; image: string };
export type Agency = {
  id: string;
  name: string;
  initial: string;
  logo?: string;
  color: string;
  image: string;
  type: 'recruiting' | 'travel';
};
export type Offering = Bilingual & {
  opportunityType?: 'information' | 'verified_service';
  id: string;
  country: string;
  work: string;
  agency: string;
  serviceId?: string;
  image: string;
};

// Owner decision (26 Nov 2026): only these destinations are shown, in this priority order
// (Saudi Arabia first). Other countries are hidden from the site; stored records are untouched.
// A destination appears publicly only when published information exists for it.
export const countries: Country[] = [
  { id: 'saudi-arabia', bn: 'সৌদি আরব', en: 'Saudi Arabia', image: '/market/saudi-arabia.webp' },
  { id: 'singapore', bn: 'সিঙ্গাপুর', en: 'Singapore', image: '/market/destination-orbit.svg' },
  { id: 'maldives', bn: 'মালদ্বীপ', en: 'Maldives', image: '/market/destination-orbit.svg' },
  { id: 'kuwait', bn: 'কুয়েত', en: 'Kuwait', image: '/market/destination-orbit.svg' },
  { id: 'qatar', bn: 'কাতার', en: 'Qatar', image: '/market/qatar.webp' },
  { id: 'italy', bn: 'ইতালি', en: 'Italy', image: '/market/destination-orbit.svg' },
  { id: 'portugal', bn: 'পর্তুগাল', en: 'Portugal', image: '/market/destination-orbit.svg' },
  { id: 'brunei', bn: 'ব্রুনাই', en: 'Brunei', image: '/market/destination-orbit.svg' },
  { id: 'cyprus', bn: 'সাইপ্রাস', en: 'Cyprus', image: '/market/destination-orbit.svg' },
];
// Hidden by the owner (26 Nov 2026). Still recognised so previously published records load
// safely, but they are never shown, chosen or linked on the public site.
export const hiddenCountries: Country[] = [
  { id: 'malaysia', bn: 'মালয়েশিয়া', en: 'Malaysia', image: '/market/malaysia.webp' },
  { id: 'uae', bn: 'সংযুক্ত আরব আমিরাত', en: 'United Arab Emirates', image: '/market/uae.webp' },
];
export const works: Work[] = [
  { id: 'construction', bn: 'কারিগরি ও নির্মাণ', en: 'Construction & trades', image: '/market/construction.webp' },
  { id: 'driving', bn: 'ড্রাইভিং ও পরিবহন', en: 'Driving & transport', image: '/market/driving.webp' },
  { id: 'hospitality', bn: 'হোটেল ও সেবা', en: 'Hotels & hospitality', image: '/market/hospitality.webp' },
  { id: 'logistics', bn: 'লজিস্টিকস ও গুদাম', en: 'Logistics & warehousing', image: '/market/logistics.webp' },
  { id: 'electrical', bn: 'ইলেকট্রিক্যাল', en: 'Electrical work', image: '/market/technician.webp' },
  { id: 'maintenance', bn: 'রক্ষণাবেক্ষণ', en: 'Maintenance', image: '/market/technician.webp' },
  { id: 'support', bn: 'সেবা ও সাপোর্ট', en: 'Customer support', image: '/market/reception.webp' },
];

// Public display aliases share the existing company IDs. Photographs illustrate sectors.
export const agencies: (Agency & { id: CompanyId })[] = [
  { id: 'alislah', name: 'AL ISLAH INTERNATIONAL', initial: 'A', color: '#0867bd', type: 'recruiting', image: '/market/construction.webp' },
  { id: 'srp', name: 'SRP INTERNATIONAL', initial: 'S', color: '#007e67', type: 'recruiting', image: '/market/driving.webp' },
  { id: 'thawabet', name: 'THAWABET RECRUITING AGENCY', initial: 'T', color: '#6646a4', type: 'recruiting', image: '/market/hospitality.webp' },
  { id: 'mahmuda', name: 'MAHMUDA GLOBAL', initial: 'M', color: '#986008', type: 'recruiting', image: '/market/technician.webp' },
  { id: 'ayman', name: 'FLYAYMAN', initial: 'F', color: '#087a81', type: 'travel', image: '/market/reception.webp' },
];

export type FilterValues = { country?: string; work?: string; agency?: string };
export function matchesOffering(offer: Offering, values: FilterValues) {
  return (!values.country || offer.country === values.country)
    && (!values.work || offer.work === values.work)
    && (!values.agency || offer.agency === values.agency);
}
export function offerContext(offer: Offering, chosenAgency?:string) {
  return { country: offer.country, work: offer.work, agency: offer.opportunityType==='information' ? chosenAgency : offer.agency, service: offer.id };
}

export function catalogWorkOptions(offerings:Offering[]):Work[] {
  const result=new Map<string,Work>();
  for (const row of offerings) {
    if (!result.has(row.work)) result.set(row.work,works.find(w=>w.id===row.work) ??
      {id:row.work,bn:row.bn,en:row.en,image:row.image});
  }
  return [...result.values()];
}

export function inquiryTopicImage(work:string) {
  if (work.startsWith('food-delivery-')) return '/market/delivery.webp';
  if (['warehouse-worker','factory-worker'].includes(work)) return '/market/logistics.webp';
  if (['hotel','restaurant','coffee-shop','cleaner'].some(word=>work.includes(word))) return '/market/hospitality.webp';
  return '/market/guidance.webp';
}
