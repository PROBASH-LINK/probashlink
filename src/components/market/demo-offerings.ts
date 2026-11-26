import type { Offering } from './catalog';

// Local design fixtures only. Each row is one explicit country/work/agency relationship.
export const demoOfferings: Offering[] = [
  { id: 'driving', country: 'saudi-arabia', work: 'driving', agency: 'alislah', bn: 'ড্রাইভিং ও পরিবহন', en: 'Driving & transport', image: '/market/driving.webp' },
  { id: 'qatar-construction', country: 'qatar', work: 'construction', agency: 'srp', bn: 'নির্মাণ ও সাইটের কাজ', en: 'Construction & site work', image: '/market/construction.webp' },
  { id: 'kuwait-delivery', country: 'kuwait', work: 'logistics', agency: 'thawabet', bn: 'ডেলিভারি সহায়তা', en: 'Delivery support', image: '/market/delivery.webp' },
  { id: 'singapore-transport', country: 'singapore', work: 'driving', agency: 'ayman', bn: 'যাত্রী পরিবহন', en: 'Passenger transport', image: '/market/bus.webp' },
  { id: 'saudi-trades', country: 'saudi-arabia', work: 'construction', agency: 'srp', bn: 'কারিগরি ও নির্মাণ', en: 'Construction & trades', image: '/market/technician.webp' },
  { id: 'saudi-hospitality', country: 'saudi-arabia', work: 'hospitality', agency: 'thawabet', bn: 'হোটেল ও অতিথিসেবা', en: 'Hotel guest services', image: '/market/hospitality.webp' },
  { id: 'qatar-maintenance', country: 'qatar', work: 'maintenance', agency: 'mahmuda', bn: 'রক্ষণাবেক্ষণ সেবা', en: 'Maintenance services', image: '/market/technician.webp' },
  { id: 'maldives-hospitality', country: 'maldives', work: 'hospitality', agency: 'alislah', bn: 'হোটেল ও সেবা', en: 'Hotels & hospitality', image: '/market/hospitality.webp' },
  { id: 'kuwait-support', country: 'kuwait', work: 'support', agency: 'ayman', bn: 'গ্রাহকসেবা', en: 'Customer support', image: '/market/reception.webp' },
  { id: 'singapore-electrical', country: 'singapore', work: 'electrical', agency: 'alislah', bn: 'ইলেকট্রিক্যাল কাজ', en: 'Electrical services', image: '/market/technician.webp' },
  { id: 'qatar-warehouse', country: 'qatar', work: 'logistics', agency: 'mahmuda', bn: 'গুদাম ও বিতরণ', en: 'Warehousing & distribution', image: '/market/logistics.webp' },
];
