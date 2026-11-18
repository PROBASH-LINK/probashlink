import type {IsolatedCompanyId} from './catalog';
import {publicAuthConfiguration} from '../security/public-auth-config';

export const companyProjectRefs = {
  thawabet: 'yuiwevtkskpnadgxshoz',
  srp: 'ubeopzisaiymwguqchvm',
  mahmuda: 'pkvklrqjievifymscozs',
  ayman: 'xwrkcgiqbeksczvwqgux',
} as const;

export function companyDataOrigin(company: IsolatedCompanyId) {
  if (!Object.hasOwn(companyProjectRefs, company)) throw Error('COMPANY_DATA_NOT_CONFIGURED');
  return `https://${companyProjectRefs[company]}.supabase.co`;
}

export function businessProject(company: IsolatedCompanyId, write: boolean, env: NodeJS.ProcessEnv) {
  const prefix = company.toUpperCase();
  const origin = companyDataOrigin(company);
  if (env[prefix + '_WORKSPACE_DATA_MODE'] !== 'destination' || env[prefix + '_DATA_URL'] !== origin) {
    throw Error('COMPANY_DATA_NOT_CONFIGURED');
  }
  if (write && env[prefix + '_DATA_WRITES_ENABLED'] !== 'true') throw Error('COMPANY_DATA_WRITES_DISABLED');
  const config = publicAuthConfiguration({url: origin, publishableKey: env[prefix + '_DATA_PUBLIC_KEY']});
  if (config.key === env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || config.key === env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    throw Error('COMPANY_DATA_NOT_CONFIGURED');
  }
  return config;
}


// Set this only after the destination issuer acceptance and its authenticated ACLs
// have been independently reviewed. The separately restricted gateway needs no issuer enrollment.
export function nativeCentralIssuerConfigured(company: IsolatedCompanyId, env: NodeJS.ProcessEnv) {
  return env[company.toUpperCase() + '_VERIFIED_CENTRAL_ISSUER'] === 'https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1';
}
