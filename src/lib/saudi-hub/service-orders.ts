import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {AccessError} from '@/lib/security/access';
import {internalPriceMinor, priceBook, priceBookVersion, type PriceBookService} from './price-book';

// Per-passport Saudi Hub service orders (owner, 27 Nov 2026). The browser sends only which services were ticked; the
// price comes from the price book on the server and the hosted RPC (Sprint 19 migration) pins it with the version.
export type ServiceChannel = 'internal' | 'b2b';
export type ServiceSelection = {service: PriceBookService; quantity?: number};
export const serviceIds = priceBook.map(entry => entry.service) as readonly PriceBookService[];
const channels: readonly ServiceChannel[] = ['internal', 'b2b'];
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);

/** Items for the RPC: one per distinct service, at the current internal price per unit. */
export function buildServiceItems(selections: unknown): {priceBookVersion: string; items: {service: PriceBookService; quantity: number; unitAmountMinor: number}[]} {
  if (!Array.isArray(selections) || selections.length < 1 || selections.length > serviceIds.length) throw new AccessError(400, 'INVALID_SERVICE_SELECTION');
  const seen = new Set<string>();
  const items = selections.map(raw => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new AccessError(400, 'INVALID_SERVICE_SELECTION');
    const {service, quantity = 1, ...rest} = raw as Record<string, unknown>;
    if (Object.keys(rest).length || !serviceIds.includes(service as PriceBookService) || seen.has(service as string)) throw new AccessError(400, 'INVALID_SERVICE_SELECTION');
    const perDocument = service === 'mofa_attestation';
    if (!Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 20 || (!perDocument && quantity !== 1)) throw new AccessError(400, 'INVALID_SERVICE_SELECTION');
    seen.add(service as string);
    return {service: service as PriceBookService, quantity: Number(quantity), unitAmountMinor: internalPriceMinor(service as PriceBookService)};
  });
  return {priceBookVersion, items};
}

export function parseServiceOrderBody(body: Record<string, unknown>) {
  const keys = ['role', 'agency', 'requestId', 'passportNo', 'passportId', 'channel', 'services'];
  if (Object.keys(body).some(key => !keys.includes(key))) throw new AccessError(400, 'INVALID_SERVICE_ORDER');
  const passportNo = typeof body.passportNo === 'string' ? body.passportNo.trim().toUpperCase() : '';
  if ((body.role !== undefined && typeof body.role !== 'string') || typeof body.agency !== 'string' || !/^[a-z]{3,16}$/.test(body.agency) || !uuid(body.requestId) ||
      !/^[A-Z0-9]{5,20}$/.test(passportNo) || !channels.includes(body.channel as ServiceChannel) ||
      (body.passportId !== undefined && !(Number.isSafeInteger(body.passportId) && Number(body.passportId) > 0))) throw new AccessError(400, 'INVALID_SERVICE_ORDER');
  return {role: body.role ?? null, agency: body.agency, requestId: body.requestId, passportNo, passportId: body.passportId as number | undefined,
    channel: body.channel as ServiceChannel, ...buildServiceItems(body.services)};
}

function rpcFailure(error: {code?: string; message?: string}): never {
  if (error.code === '28000') throw new AccessError(401, 'SIGN_IN_REQUIRED');
  if (error.code === '42501') throw new AccessError(403, 'ACCESS_DENIED');
  if (error.code === 'PGRST202') throw new AccessError(503, 'SAUDI_SERVICES_NOT_INSTALLED');
  if (error.code === '40001') throw new AccessError(409, 'SERVICE_VERSION_CHANGED');
  if (error.code === '22023') throw new AccessError(400, error.message || 'INVALID_SERVICE_COMMAND');
  throw new AccessError(503, 'SAUDI_SERVICES_UNAVAILABLE');
}

export async function recordServiceOrders(client: SupabaseClient, order: ReturnType<typeof parseServiceOrderBody>) {
  const command = {action: 'record', requestId: order.requestId, confirmed: true, passportNo: order.passportNo,
    ...(order.passportId === undefined ? {} : {passportId: order.passportId}), priceBookVersion: order.priceBookVersion, channel: order.channel, items: order.items};
  const {data, error} = await client.rpc('s19_saudi_services_action', {p_role: order.role, p_agency: order.agency, p_command: command});
  if (error) rpcFailure(error);
  return data;
}

export async function readServiceOrders(client: SupabaseClient, role: string, agency: string, passportNo: string | null) {
  const {data, error} = await client.rpc('s19_saudi_services_read', {p_role: role, p_agency: agency, p_passport_no: passportNo, p_limit: 100});
  if (error) rpcFailure(error);
  return data;
}
