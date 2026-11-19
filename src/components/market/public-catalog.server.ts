import 'server-only';
import { companies, companyDetails, isIsolatedCompanyId } from '@/lib/companies/catalog';
import { agencies, countries, works, type Offering } from './catalog';
import { demoOfferings } from './demo-offerings';
import type { PublicCatalog } from './PublicCatalog';

// Input comes from the editorial source, never from the partner inbox, URL or browser.
export type ServicePublication = {
  state: 'draft' | 'pending-review' | 'published' | 'withdrawn';
  visibility: 'private' | 'public';
  source: string;
  publishedAt: string;
  validUntil?: string;
  id: string;
  agency: string;
  country: string;
  work: string;
  bn: string;
  en: string;
};

// No approved agency–destination–service publication has been supplied for this marketplace.
const editorialServices: readonly ServicePublication[] = [];

export function readPublicCatalog(records: readonly ServicePublication[] = editorialServices, now = Date.now()): PublicCatalog {
  const published: Offering[] = [];
  for (const record of records) {
    if (record.state !== 'published' || record.visibility !== 'public' || !record.source.trim()) continue;
    if (!(Date.parse(record.publishedAt) <= now)) continue;
    if (record.validUntil !== undefined && !(Date.parse(record.validUntil) > now)) continue;
    const agency = agencies.find(item => item.id === record.agency);
    const work = works.find(item => item.id === record.work);
    if (!agency || !work || !countries.some(item => item.id === record.country)) continue;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(record.id) || !record.bn.trim() || !record.en.trim()) continue;
    if (published.some(item => item.id === record.id)) continue;
    published.push({
      id: record.id, agency: agency.id, country: record.country, work: work.id,
      bn: record.bn.trim(), en: record.en.trim(), image: work.image,
    });
  }
  return published.length ? { mode: 'published', offerings: published } : { mode: 'demo', offerings: demoOfferings };
}

// Membership comes from the existing public directory. Pending partner applications have no read path here.
export function readPublicAgency(slug: string) {
  const agency = agencies.find(item => item.id === slug);
  if (!agency) return null;
  const company = companies[agency.id];
  const office = isIsolatedCompanyId(agency.id) ? companyDetails[agency.id] : {
    address: 'Ka-09, Kuratoli, Khilkhet, Dhaka, Bangladesh 1229',
    logo: '/images/master-dashboard/alislah-logo-20261018.jpg',
  };
  return { id: agency.id, legalName: company.name, registration: company.license, address: office.address, logo: office.logo };
}
