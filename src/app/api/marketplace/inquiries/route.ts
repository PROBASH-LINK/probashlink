import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { after } from 'next/server';
import { drainCommunicationAgent } from '@/lib/lead-routing/communication-worker';
import { ownerPilotOrigin } from '@/lib/security/owner-pilot';
import { AccessError, accessFailure } from '@/lib/security/access';
import { isUuid } from '@/lib/security/policy';
import { privateHeaders, readJson, textField } from '@/lib/security/http';
import { previewRuntime } from '@/lib/security/preview-write-policy';
import { workspaceHostMatches } from '@/lib/security/workspace-origin';
import { serviceHeaders } from '@/lib/lead-routing/project-refs.mjs';
import { centralCommunicationEnabled, communicationWritesEnabled, communicationFixtureOrigin, localCommunicationDemo } from '@/lib/lead-routing/communication-mode';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const cookieName = '__Host-probashlink-inquiry';
const selection = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const safeStates = new Set(['assigned', 'pending', 'consent_required', 'review']);

function field(value: unknown) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string' || !selection.test(value)) throw new AccessError(400, 'INVALID_SELECTION');
  return value;
}

function guard(request: Request) {
  if (!centralCommunicationEnabled() || previewRuntime(process.env))
    throw new AccessError(404, 'INQUIRY_UNAVAILABLE');
  const url = new URL(request.url);
  const expectedOrigin = localCommunicationDemo() ? 'http://localhost:3000' : 'https://probashlink.com';
  if (url.origin !== expectedOrigin || !workspaceHostMatches(request) ||
      request.headers.get('sec-fetch-site') === 'cross-site' ||
      ((request.method === 'POST' || request.headers.has('origin')) && request.headers.get('origin') !== url.origin))
    throw new AccessError(403, 'INVALID_ORIGIN');
  if (!localCommunicationDemo() && (process.env.NEXT_PUBLIC_SUPABASE_URL !== ownerPilotOrigin || !process.env.SUPABASE_SERVICE_ROLE_KEY))
    throw new AccessError(503, 'INQUIRY_UNAVAILABLE');
}

async function call(name: string, args: Record<string, unknown>) {
  const demo = localCommunicationDemo();
  const response = await fetch((demo ? communicationFixtureOrigin : ownerPilotOrigin) + '/rest/v1/rpc/' + name, {
    method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
    headers: serviceHeaders(demo ? 'local-communication-fixture' : process.env.SUPABASE_SERVICE_ROLE_KEY!), body: JSON.stringify(args),
  });
  const data = await response.json();
  if (!response.ok) {
    if (data?.code === 'PT409' && data.message === 'CHOOSE_INQUIRY')
      throw new AccessError(409,'CHOOSE_INQUIRY');
    const status = data?.code === '22023' ? 400 : ['23505','55000'].includes(data?.code) ? 409 : data?.code === 'PT429' ? 429 : 503;
    throw new AccessError(status, status === 400 ? 'INVALID_SELECTION' : status === 409 ? 'CONFIRM_INQUIRY' :
      status === 429 ? 'RATE_LIMITED' : 'INQUIRY_UNAVAILABLE');
  }
  return data;
}

async function session(create: boolean) {
  const jar = await cookies();
  let token = jar.get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) {
    if (!create) throw new AccessError(409, 'SESSION_REQUIRED');
    token = randomBytes(32).toString('hex');
    jar.set(cookieName, token, {httpOnly:true, secure:true, sameSite:'strict', path:'/', maxAge:86400*30});
  }
  return createHash('sha256').update('marketplace-web-v1:' + token).digest('hex');
}

export async function GET(request: Request) {
  try {
    guard(request);
    const query = new URL(request.url).searchParams;
    if (query.get('threads') === 'open') {
      const before=query.get('before');
      if ([...query.keys()].some(key=>!['threads','before'].includes(key)) || query.getAll('threads').length!==1 ||
          query.getAll('before').length>1 || (before!==null && !isUuid(before))) throw new AccessError(400,'INVALID_RECEIPT');
      const page=await call('app_marketplace_web_open_threads',{p_session:await session(true),p_before:before});
      if (!Array.isArray(page?.items) || (page.next!=null && !isUuid(page.next))) throw new AccessError(503,'INQUIRY_UNAVAILABLE');
      return Response.json({items:page.items,next:page.next},{headers:privateHeaders});
    }
    if ([...query.keys()].some(key=>key !== 'receipt') || query.getAll('receipt').length>1)
      throw new AccessError(400,'INVALID_RECEIPT');
    const receipt = query.get('receipt');
    if (receipt === null) {
      await session(true);
      return Response.json({ ready:true }, { headers:privateHeaders });
    }
    if (!isUuid(receipt)) throw new AccessError(400,'INVALID_RECEIPT');
    const args = {p_session:await session(false),p_receipt:receipt};
    const thread = await call('app_marketplace_web_thread',args);
    if (!thread) return Response.json({replies:[]},{headers:privateHeaders});
    if (!safeStates.has(thread.state) || !thread.interest || !Array.isArray(thread.replies))
      throw new AccessError(503,'INQUIRY_UNAVAILABLE');
    const {country,work,service,agency}=thread.interest;
    const replies=thread.replies.map((row:{body:string;created_at:string;source:string})=>({
      body:row.body,created_at:row.created_at,source:row.source,
    }));
    return Response.json({state:thread.state,closed:thread.closed===true,assignedAgency:thread.assignedAgency??null,
      contactStopped: typeof thread.contactStopped==='boolean' ? thread.contactStopped : undefined,
      requestedAgency:thread.requestedAgency??null,waitReason:thread.waitReason??null,
      interest:{country,work,service,agency},replies},{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}

export async function POST(request: Request) {
  try {
    guard(request);
    if (!localCommunicationDemo() && !communicationWritesEnabled()) throw new AccessError(503,'INQUIRY_WRITES_PAUSED');
    const b = await readJson(request,8000);
    if (b.action === 'website_contact_preference') {
      if (Object.keys(b).some(key=>!['action','receipt','request','stop'].includes(key)) ||
          !isUuid(b.receipt) || !isUuid(b.request) || typeof b.stop!=='boolean')
        throw new AccessError(400,'INVALID_CONSENT');
      const contactStopped=await call('app_marketplace_web_preference',{
        p_session:await session(false),p_receipt:b.receipt,p_request:b.request,p_stop:b.stop,
      });
      if (typeof contactStopped!=='boolean') throw new AccessError(503,'INQUIRY_UNAVAILABLE');
      return Response.json({contactStopped},{headers:privateHeaders});
    }
    if (b.action === 'whatsapp_consent') {
      if (Object.keys(b).some(k=>!['action','receipt','confirm'].includes(k)) || !isUuid(b.receipt) || b.confirm!==true)
        throw new AccessError(400,'INVALID_CONSENT');
      const result=await call('app_marketplace_web_contact_token',{p_session:await session(false),p_receipt:b.receipt,p_confirmed:true});
      if(typeof result?.token!=='string' || !/^[a-f0-9]{64}$/.test(result.token) || result.expiresIn!==600)
        throw new AccessError(503,'INQUIRY_UNAVAILABLE');
      return Response.json({token:result.token,expiresIn:result.expiresIn},{headers:privateHeaders});
    }
    if (b.action === 'transfer') {
      if (Object.keys(b).some(k=>!['action','receipt','request','agency','confirm'].includes(k)) ||
        !isUuid(b.receipt) || !isUuid(b.request) || typeof b.agency!=='string' || !selection.test(b.agency) || b.confirm!==true)
        throw new AccessError(400,'INVALID_TRANSFER');
      const result=await call('app_marketplace_web_transfer',{p_session:await session(false),p_receipt:b.receipt,
        p_request:b.request,p_agency:b.agency,p_confirmed:true});
      if(result?.request!==b.request || !['pending','approved','declined'].includes(result.state) ||
        (result.state==='approved' && !safeStates.has(result.inquiryState))) throw new AccessError(503,'INQUIRY_UNAVAILABLE');
      return Response.json({request:result.request,state:result.state,inquiryState:result.inquiryState},{headers:privateHeaders});
    }
    const allowed = ['request','country','work','service','agency','text','parent','confirmPreferenceChange','newInquiry','confirm','replyOnly'];
    if (Object.keys(b).some(k=>!allowed.includes(k)) || !isUuid(b.request) || b.confirm !== true ||
        (b.parent != null && !isUuid(b.parent)) || (b.confirmPreferenceChange !== undefined && typeof b.confirmPreferenceChange !== 'boolean') ||
        (b.newInquiry !== undefined && typeof b.newInquiry !== 'boolean') || (b.newInquiry && (b.parent || b.confirmPreferenceChange)) ||
        (b.replyOnly !== undefined && typeof b.replyOnly !== 'boolean') ||
        (b.replyOnly && (!b.parent || b.newInquiry || b.confirmPreferenceChange || [b.country,b.work,b.service,b.agency].some(v=>v!=null))))
      throw new AccessError(400,'INVALID_INQUIRY');
    const common={p_session:await session(false),p_request:b.request,p_text:textField(b.text,2000),p_parent:b.parent??null};
    const result = b.replyOnly ? await call('app_marketplace_web_followup',common) : await call('app_marketplace_web_inquiry',{
      ...common,p_country:field(b.country),p_work:field(b.work),
      p_service:field(b.service),p_agency:field(b.agency),
      p_change_preference:b.confirmPreferenceChange===true,p_new_inquiry:b.newInquiry===true,
    });
    if (result?.receipt !== b.request || !safeStates.has(result.state)) throw new AccessError(503,'INQUIRY_UNAVAILABLE');
    if (!localCommunicationDemo() && process.env.PROBASHLINK_MARKETPLACE_AGENT_MODE==='enabled') {
      after(async()=>{
        // A durable pending job survives a worker error; the customer's receipt is already valid.
        try { await drainCommunicationAgent(); }
        catch { /* The scheduled worker can resume pending jobs. */ }
      });
    }
    return Response.json({ receipt:result.receipt,threadReceipt:result.threadReceipt??b.parent??result.receipt,state:result.state },{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
