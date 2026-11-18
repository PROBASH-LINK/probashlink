import 'server-only';
import {AccessError} from '@/lib/security/access';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {companyBusinessService} from '@/lib/companies/business-service';
import {companies, type CompanyId} from '@/lib/companies/catalog';
import {merchantOrigin, normalizePaymentKey} from './provider';

export async function companyMerchant(company: CompanyId, module: 'paid_services' | 'finance') {
  const env = process.env;
  const pending = () => new AccessError(503, 'PAYMENT_SETUP_PENDING');
  if (previewRuntime(env) || env.VERCEL_ENV === 'preview') throw pending();
  const prefix = company.toUpperCase();
  const keyFor = (id: string) => env[id === 'alislah' ? 'UDDOKTAPAY_API_KEY' : id.toUpperCase() + '_UDDOKTAPAY_API_KEY']?.trim();
  const rawKey = keyFor(company);
  if (!rawKey) throw pending();
  let key: string;
  try { key = normalizePaymentKey(rawKey); } catch { throw pending(); }
  if (company === 'alislah') return {origin:merchantOrigin, key};
  if (env[prefix + '_ONLINE_PAYMENTS_ENABLED'] !== 'true' || Object.keys(companies).some(id => id !== company && keyFor(id) === key)) throw pending();
  const origin = env[prefix + '_PAYMENT_ORIGIN'];
  if (!origin || !/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/.test(origin)) throw pending();
  // The destination and server must agree before a provider receives a checkout or an invoice.
  const service = companyBusinessService(company, false);
  const {data,error} = await service.rpc('company_payment_merchant', {p_company:company, p_module:module});
  if (error || data?.company !== company || data.module !== module || data.origin !== origin) throw pending();
  return {origin, key};
}

export async function availablePaymentOrigin(company: CompanyId, module: 'paid_services' | 'finance') {
  try { return (await companyMerchant(company,module)).origin; }
  catch (error) {
    if (!(error instanceof AccessError) || !['PAYMENT_SETUP_PENDING','COMPANY_SERVICE_NOT_CONFIGURED'].includes(error.message)) throw error;
    return null;
  }
}
