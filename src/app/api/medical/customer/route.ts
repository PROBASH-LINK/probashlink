import {getLocalCustomerOffer} from '@/lib/medical/customer-pricing';
import {FinanceSessionError, issueFinanceCookie} from '@/lib/medical/finance-session';
import { AccessError } from '@/lib/security/access';
import { privateHeaders, readJson } from '@/lib/security/http';
import { isUuid } from '@/lib/security/policy';
import {customerResultPreview} from '@/lib/medical/result-preview';
import { documentStore } from '@/lib/medical/document-store';
import { assignmentStore } from '@/lib/medical/assignment-store';
import { type CustomerOrderView, type CustomerOwner, OrderError, supportCategories, validRequestKey, type SupportCategory } from '@/lib/medical/customer-order';
import {
  chooseOrderPayment, createCustomerOrder, getCustomerOrder, listCustomerOrders, openCustomerSupport, readOrderDraft, saveOrderDraft,
} from '@/lib/medical/customer-order-store';
import {
  activeCustomerOwner, customerRequestHost, CustomerSessionError, endCustomerSession,
  publicSession, readCustomerSession, startCustomerSession,
} from '@/lib/medical/customer-session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function json(value: unknown, status = 200, cookie?: string | null) {
  const headers = new Headers(privateHeaders);
  if (cookie) headers.set('Set-Cookie', cookie);
  if (status === 429) headers.set('Retry-After', '60');
  return Response.json(value, { status, headers });
}

function failure(error: unknown) {
  if (error instanceof CustomerSessionError || error instanceof FinanceSessionError) return json({error:error.code}, error.status);
  if (error instanceof OrderError) {
    const statuses = {invalid_input:400, unavailable:409, price_changed:409, retry_conflict:409, not_found:404};
    return json({error:error.code}, statuses[error.code]);
  }
  if (error instanceof AccessError) return json({error:error.code.toLowerCase()}, error.status);
  return json({error:'preview_unavailable'}, 503);
}

function orderId(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('MED-') || !isUuid(value.slice(4)))
    throw new OrderError('invalid_input');
  return value;
}

function only(body: Record<string, unknown>, ...fields: string[]) {
  if (Object.keys(body).length !== fields.length || fields.some(field => !Object.hasOwn(body, field))) throw new OrderError('invalid_input');
}

function requestKey(value: unknown): string {
  if (!validRequestKey(value)) throw new OrderError('invalid_input');
  return value;
}

function trackedOrder(owner: CustomerOwner, order: CustomerOrderView): CustomerOrderView {
  return {...order,
    assignmentProgress: assignmentStore().customerStatus(owner, order.id),
    collectionProgress: documentStore().customerProgress(owner, order.id),
  };
}

export async function GET(request: Request) {
  try {
    customerRequestHost(request);
    const query = new URL(request.url).searchParams;
    const view = query.get('view');
    if (!view || query.getAll('view').length !== 1 ||
      (view === 'order' && (query.size !== 2 || !query.has('id'))) ||
      (view === 'result' && (!query.has('id') || query.size !== (query.has('sample') ? 3 : 2))) ||
      (view !== 'order' && view !== 'result' && query.size !== 1)) throw new OrderError('invalid_input');
    switch (view) {
      case 'session': return json({session:publicSession(readCustomerSession(request))});
      case 'catalog': return json({catalog:getLocalCustomerOffer()});
      case 'orders': {
        const owner = activeCustomerOwner(request);
        return json({orders:listCustomerOrders(owner).map(order => trackedOrder(owner, order))});
      }
      case 'draft': return json({draft:readOrderDraft(activeCustomerOwner(request))});
      case 'order': {
        const owner = activeCustomerOwner(request);
        return json({order:trackedOrder(owner, getCustomerOrder(owner, orderId(query.get('id'))))});
      }
      case 'result': {
        const session = readCustomerSession(request);
        if (!session) throw new CustomerSessionError(401, 'session_required');
        const order = getCustomerOrder(session.owner, orderId(query.get('id')));
        if (query.get('sample') !== 'published') throw new OrderError('not_found');
        return json({result:customerResultPreview(session, order)});
      }
      default: throw new OrderError('invalid_input');
    }
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    customerRequestHost(request);
    if (new URL(request.url).search) throw new OrderError('invalid_input');
    const body = await readJson(request, 4096);
    // Recheck the session after the bounded body read. All subsequent local operations are synchronous.
    switch (body.action) {
      case 'finance_access':
        only(body,'action');
        return json({ready:true},200,issueFinanceCookie(request,'customer'));
      case 'start': {
        only(body,'action');
        const {session,setCookie} = startCustomerSession(request);
        return json({session:publicSession(session)},200,setCookie);
      }
      case 'end':
        only(body,'action');
        return json({session:publicSession(null)},200,endCustomerSession(request));
      case 'draft':
        only(body,'action','draft');
        return json({draft:saveOrderDraft(activeCustomerOwner(request,'draft'),body.draft)});
      case 'create': {
        only(body,'action','input','idempotencyKey');
        const owner = activeCustomerOwner(request,'create');
        const order = createCustomerOrder(owner, body.input, requestKey(body.idempotencyKey));
        try {
          const assignment = assignmentStore();
          assignment.syncOrder(owner, order.id);
          return json({order:trackedOrder(owner, order)});
        } catch {
          // The Customer Order is already committed. The authorized worker
          // reconciles it from the source if the routing store is unavailable.
          return json({order});
        }
      }
      case 'payment': {
        only(body,'action','id','choice','idempotencyKey');
        const owner = activeCustomerOwner(request,'payment');
        if (body.choice !== 'pay_now' && body.choice !== 'pay_later') throw new OrderError('invalid_input');
        return json({order:trackedOrder(owner, chooseOrderPayment(owner,orderId(body.id),body.choice,requestKey(body.idempotencyKey)))});
      }
      case 'support': {
        only(body,'action','id','category','idempotencyKey');
        const owner = activeCustomerOwner(request,'support');
        if (!supportCategories.includes(body.category as SupportCategory)) throw new OrderError('invalid_input');
        return json({support:openCustomerSupport(owner,body.id === null ? null : orderId(body.id),body.category as SupportCategory,requestKey(body.idempotencyKey))});
      }
      default: throw new OrderError('invalid_input');
    }
  } catch (error) { return failure(error); }
}
