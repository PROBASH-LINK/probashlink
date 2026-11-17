import { isSupportedCountry } from '@/lib/finance/country-scope';
import { leadCountryFilter } from '@/lib/reports/country-report';

/** Read-only view of the canonical leads table; assignment and workflow stay unchanged. */
export const leadInboxPageSize = 30;
export const leadInboxStatuses = ['New', 'Contacted', 'Interested', 'Will Visit Office', 'Not Interested', 'Verified'] as const;
export const leadInboxColumns = 'id,name,mobile,assigned_to,status,source,created_at,trade,target_country,country,city,notes,next_followup_date,visit_date';

export type LeadInboxFilters = {
  page: number;
  status: 'new' | 'all' | 'today' | 'overdue';
  leadStatus?: (typeof leadInboxStatuses)[number];
  today: string;
  id?: string;
  search?: string;
  country?: string;
};

export function isLeadCountryFilter(value: unknown): value is string | undefined {
  return value === undefined || value === '' || value === 'All' || isSupportedCountry(value);
}

/** A country filter narrows records; it never substitutes for company or staff access. */
export function appendLeadCountryFilter(query: URLSearchParams, country?: string) {
  if (!isLeadCountryFilter(country)) throw new Error('INVALID_COUNTRY_FILTER');
  if (country && country !== 'All') query.append('or', `(${leadCountryFilter(country)})`);
}

export function leadInboxQuery(filters: LeadInboxFilters): URLSearchParams {
  if (!isLeadCountryFilter(filters.country)) throw new Error('INVALID_COUNTRY_FILTER');
  const query = new URLSearchParams({
    select: leadInboxColumns,
    order: 'created_at.desc,id.desc',
    limit: String(filters.id ? 1 : leadInboxPageSize),
    offset: String(filters.id ? 0 : filters.page * leadInboxPageSize),
  });

  // A notification's exact ID must remain reachable after contact/follow-up.
  // createDashboardReader still applies the verified staff's assignment scope.
  if (filters.id) {
    query.set('id', `eq.${filters.id}`);
    return query;
  }
  if (filters.status === 'new') query.set('status', 'eq.New');
  if (filters.status === 'today') {
    query.set('next_followup_date', `eq.${filters.today}`);
    query.set('status', 'not.in.(Not Interested,Recycled)');
  }
  if (filters.status === 'overdue') {
    query.set('next_followup_date', `lt.${filters.today}`);
    query.set('status', 'in.(New,Contacted,Interested,Will Visit Office)');
    query.set('order', 'next_followup_date.asc,id.asc');
  }
  if (filters.leadStatus) query.append('status', `eq.${filters.leadStatus}`);
  if (filters.search) {
    const pattern = JSON.stringify(`%${filters.search.replace(/[\\%_*]/g, '\\$&')}%`);
    query.append('or', `(name.ilike.${pattern},mobile.ilike.${pattern},city.ilike.${pattern})`);
  }
  appendLeadCountryFilter(query, filters.country);
  return query;
}
