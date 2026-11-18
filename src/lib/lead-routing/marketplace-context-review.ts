import 'server-only';
import type { Binding, Incoming } from '../../../supabase/functions/ai-channel/protocol';
import type { Agency, Country, Offering, Work } from '@/components/market/catalog';

type ReviewCatalog = {
  countries: Pick<Country, 'id' | 'bn' | 'en'>[];
  works: Pick<Work, 'id' | 'bn' | 'en'>[];
  agencies: Pick<Agency, 'id' | 'name'>[];
  offerings: Pick<Offering, 'id' | 'country' | 'work' | 'agency' | 'bn' | 'en'>[];
};

const labels: Record<string, 'country' | 'work' | 'agency' | 'service'> = {
  'দেশ': 'country', 'Country': 'country', 'কাজের ধরন': 'work', 'Work': 'work',
  'পছন্দের এজেন্সি': 'agency', 'Preferred agency': 'agency', 'সেবা': 'service', 'Service': 'service',
};

/**
 * Local review contract after existing signature and provider binding validation.
 * A match only identifies catalogue context for a human to confirm. It never
 * resolves customer identity, opens an agency inbox or creates/transfers an inquiry.
 */
export function reviewMarketplaceContext(
  event: Pick<Incoming, 'account_id' | 'channel' | 'text' | 'message_type'>,
  binding: Binding,
  catalog: ReviewCatalog,
  expectedAccount = process.env.PROBASHLINK_WA_ROUTING_PHONE_ID,
) {
  if (!expectedAccount || binding.account_id !== expectedAccount || event.channel !== 'whatsapp' || binding.channel !== 'whatsapp' ||
      !binding.enabled || !binding.verified_at || !binding.webhook_verified_at ||
      event.account_id !== binding.account_id) return { state: 'unbound' } as const;
  if ((event.message_type && event.message_type !== 'text') || event.text.length > 4000 ||
      !event.text.split('\n', 1)[0].includes('PROBASH LINK')) return { state: 'clarify-context' } as const;

  const values = new Map<string, string>();
  for (const line of event.text.split('\n')) {
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const field = Object.hasOwn(labels, line.slice(0, colon)) ? labels[line.slice(0, colon)] : undefined;
    if (!field) continue;
    if (values.has(field)) return { state: 'clarify-context' } as const;
    values.set(field, line.slice(colon + 1).trim());
  }
  const named = (field: string, item: { bn: string; en: string }) => [item.bn, item.en].includes(values.get(field) || '');
  const country = catalog.countries.find(row => named('country', row));
  const work = catalog.works.find(row => named('work', row));
  const preference = values.get('agency');
  const agency = catalog.agencies.find(row => row.name === preference);
  if (!country || !work || (!agency && !['No preference', 'পছন্দ নির্দিষ্ট করিনি'].includes(preference || '')))
    return { state: 'clarify-context' } as const;
  const matches = catalog.offerings.filter(row => row.country === country.id && row.work === work.id &&
    (!agency || agency.id === row.agency) && (!values.has('service') || named('service', row)));
  if (!matches.length && agency) return { state: 'ask-before-changing-preference', preferredAgency: agency.id } as const;
  if (!matches.length || (values.has('service') && matches.length !== 1)) return { state: 'clarify-context' } as const;
  return {
    state: 'confirm-intent',
    suggestion: { country: country.id, work: work.id, preferredAgency: agency?.id ?? null, service: values.has('service') ? matches[0].id : null },
  } as const;
}
