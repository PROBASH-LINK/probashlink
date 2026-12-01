import 'server-only';
import { cache } from 'react';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { centralCommunicationEnabled, communicationFixtureOrigin, isLocalReadRelay, localCommunicationDemo } from '@/lib/lead-routing/communication-mode';
import { publicAuthConfiguration } from '@/lib/security/public-auth-config';
import { agencies, countries, hiddenCountries, works, inquiryTopicImage, type Agency, type Offering } from './catalog';
import { readPublicAgency, readPublicCatalog } from './public-catalog.server';

type Profile = { id: string; legalName: string; registration: string; address?: string; logo?: string };
type Directory = { unavailable?: true; central?: boolean; whatsappReady?: boolean; messengerReady?: boolean; agencies: Agency[]; profiles: Profile[]; mode: 'published' | 'demo'; offerings: Offering[] };
type Entry = Record<string, unknown>;

function record(value: unknown): Entry {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('MARKETPLACE_INVALID_CATALOG');
  return value as Entry;
}
function text(value: unknown, max: number, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw Error('MARKETPLACE_INVALID_CATALOG');
  return value.trim();
}
function slug(value: unknown, max: number) {
  const id = text(value, max);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw Error('MARKETPLACE_INVALID_CATALOG');
  return id;
}

// Only approved public fields cross the server/client boundary.
export function centralDirectory(value: unknown): Directory {
  const payload = record(value);
  if (!Array.isArray(payload.agencies) || !Array.isArray(payload.offerings)) throw Error('MARKETPLACE_INVALID_CATALOG');
  const profiles: Profile[] = [];
  const ids = new Set<string>();
  const directory = payload.agencies.map((item: unknown): Agency => {
    const field = record(item);
    const id = slug(field.id, 60);
    const name = text(field.name, 120);
    const registration = text(field.registration, 80, false);
    if (ids.has(id) || !['recruiting','travel'].includes(String(field.type))) throw Error('MARKETPLACE_INVALID_CATALOG');
    ids.add(id);
    const brand = agencies.find(row => row.id === id);
    const existing = readPublicAgency(id);
    profiles.push({ ...existing, id, legalName: name, registration });
    return { id, name, type: field.type as Agency['type'], initial: brand?.initial || name.slice(0,1),
      ...(existing?.logo ? {logo:existing.logo} : {}), color: brand?.color || '#0867bd', image: brand?.image || '/market/reception.webp' };
  });
  const seen = new Set<string>();
  // Records for countries the owner has hidden are skipped, not treated as an invalid catalogue.
  const hidden = new Set((hiddenCountries ?? []).map(row => row.id));
  const offerings = payload.offerings.filter((item: unknown) => !hidden.has(String(record(item).country)))
    .map((item: unknown): Offering => {
    const field = record(item);
    const serviceId = slug(field.serviceId, 80);
    const agency = slug(field.agency, 60);
    const id = serviceId + '~' + agency;
    const workId = slug(field.work,80);
    const work = works.find(row => row.id === workId);
    const country = countries.find(row => row.id === field.country);
    const kind=field.opportunityType??'verified_service';
    if (!ids.has(agency) || !country || seen.has(id) ||
      (kind!=='information' && kind!=='verified_service')) throw Error('MARKETPLACE_INVALID_CATALOG');
    seen.add(id);
    return { id, serviceId, agency, opportunityType:kind, country: country.id, work:workId, image:work?.image??inquiryTopicImage(workId),
      bn: text(field.bn, 180), en: text(field.en, 180) };
  });
  return { central:true, whatsappReady:payload.whatsappReady === true, agencies: directory, profiles, mode:'published', offerings };
}

export const loadMarketplaceDirectory = cache(async (): Promise<Directory> => {
  if (!centralCommunicationEnabled()) {
    const profiles = agencies.map(agency => readPublicAgency(agency.id)!);
    return { ...readPublicCatalog(), agencies: agencies.map((agency,index) => ({...agency,logo:profiles[index].logo})), profiles };
  }
  const {url, key} = publicAuthConfiguration({url:process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, anonKey:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY});
  const localRelay = isLocalReadRelay(url);
  if (url !== ownerPilotOrigin && !localRelay) throw Error('MARKETPLACE_CENTRAL_PROJECT_REQUIRED');
  const demo = !localRelay && localCommunicationDemo();
  const read = (rpc:string)=>fetch((demo ? communicationFixtureOrigin : url) + '/rest/v1/rpc/'+rpc, {
    method:'POST', headers:{apikey:demo ? 'local-communication-fixture' : key,'Content-Type':'application/json'}, body:'{}',
    credentials:'omit', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(10000),
  });
  try {
    const [response,messengerReady] = await Promise.all([read('app_marketplace_catalog'),
      !demo && process.env.PROBASHLINK_MARKETPLACE_PAGE_ENTRY==='enabled'
        ? read('app_marketplace_messenger_entry').then(async r=>r.ok && (await r.json())===true).catch(()=>false)
        : false]);
    if (!response.ok) throw Error('MARKETPLACE_CATALOG_UNAVAILABLE');
    return {...centralDirectory(await response.json()),messengerReady};
  } catch (error) {
    if (!localRelay) throw error;
    return { unavailable: true, central: true, mode: 'published', agencies: [], profiles: [], offerings: [] };
  }
});
