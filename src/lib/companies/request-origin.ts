import {sameOrigin} from '../security/policy';

const thawabetOrigins = new Set(['https://thawabetra.com', 'https://www.thawabetra.com']);

export function companySameOrigin(request: Request, company: string, applicationOrigin?: string): boolean {
  if (sameOrigin(request, applicationOrigin)) return true;
  // The company domain reaches the same deployment, but mutations must still
  // originate on the exact trusted domain serving this request.
  if (company !== 'thawabet' || request.headers.get('sec-fetch-site') === 'cross-site') return false;
  const requestOrigin = new URL(request.url).origin;
  return thawabetOrigins.has(requestOrigin) && request.headers.get('origin') === requestOrigin;
}
