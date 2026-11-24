import {FinanceSessionError, issueFinanceCookie} from '@/lib/medical/finance-session';
import {AccessError} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {validRequestKey} from '@/lib/medical/customer-order';
import {PartnerRegistryError} from '@/lib/medical/partner-registry';
import {partnerStore} from '@/lib/medical/partner-registry-store';
import {currentPartnerSession,endPartnerSession,issueAssignmentCookie,issueDocumentCookie,partnerRequestHost,PartnerFixtureError,
  projectPartnerSession,requirePartnerActor,startPartnerSession} from '@/lib/medical/partner-session';

export const runtime='nodejs';
export const dynamic='force-dynamic';

function json(value:unknown,status=200,cookie?:string|null) {
  const headers=new Headers(privateHeaders);
  if(cookie) headers.set('Set-Cookie',cookie);
  if(status===429) headers.set('Retry-After','60');
  return Response.json(value,{status,headers});
}
function failure(error:unknown) {
  if(error instanceof PartnerFixtureError || error instanceof FinanceSessionError) return json({error:error.code},error.status);
  if(error instanceof PartnerRegistryError) {
    const status={invalid_input:400,forbidden:403,not_found:404,conflict:409,invalid_transition:409,ineligible:409};
    return json({error:error.code},status[error.code]);
  }
  if(error instanceof AccessError) return json({error:error.code.toLowerCase()},error.status);
  return json({error:'preview_unavailable'},503);
}

function fields(body:Record<string,unknown>,...expected:string[]) {
  if(Object.keys(body).length!==expected.length||expected.some(k=>!Object.hasOwn(body,k))) throw new PartnerFixtureError(400,'invalid_input');
}
function id(value:unknown,prefix='APP-'):string {
  if(typeof value!=='string'||!value.startsWith(prefix)||!isUuid(value.slice(prefix.length))) throw new PartnerFixtureError(400,'invalid_input');
  return value;
}
function key(body:Record<string,unknown>):string {
  if(!validRequestKey(body.idempotencyKey)) throw new PartnerFixtureError(400,'invalid_input');
  return body.idempotencyKey;
}

export async function GET(request:Request) {
  try {
    partnerRequestHost(request);
    const query=new URL(request.url).searchParams;
    if(query.size!==1) throw new PartnerFixtureError(400,'invalid_input');
    switch(query.get('view')) {
      case 'session': return json({session:projectPartnerSession(currentPartnerSession(request))});
      case 'profile': {
        const actor=requirePartnerActor(request,'partner'), store=partnerStore();
        const profile=store.profile(actor);
        return json({profile,fixture:store.fixture(actor),tasks:profile?.tasks??[]});
      }
      case 'registry': {
        const actor=requirePartnerActor(request,'manager');
        return json({profiles:partnerStore().list(actor)});
      }
      default: throw new PartnerFixtureError(400,'invalid_input');
    }
  } catch(error){return failure(error);}
}

export async function POST(request:Request) {
  try {
    partnerRequestHost(request);
    if(new URL(request.url).search) throw new PartnerFixtureError(400,'invalid_input');
    const body=await readJson(request,8192);
    if(body.action==='start'||body.action==='manager') {
      const manager=body.action==='manager';
      fields(body,...(manager?['action','code']:['action']));
      const result=startPartnerSession(request,manager?'manager':'partner',body.code);
      return json({session:result.session},200,result.setCookie);
    }
    if(body.action==='finance_access') {
      fields(body,'action');
      return json({ready:true},200,issueFinanceCookie(request,'partner'));
    }
    if(body.action==='document_access') {
      fields(body,...(Object.hasOwn(body,'reviewCode')?['action','reviewCode']:['action']));
      return json({ready:true},200,issueDocumentCookie(request,body.reviewCode));
    }
    if(body.action==='assignment_access') {
      fields(body,'action');
      return json({ready:true},200,issueAssignmentCookie(request));
    }
    if(body.action==='end') {
      fields(body,'action');
      return json({session:projectPartnerSession(null)},200,endPartnerSession(request));
    }
    if(body.action==='review') {
      fields(body,'action','id','review','idempotencyKey');
      const actor=requirePartnerActor(request,'manager');
      return json({profile:partnerStore().review(actor,id(body.id),body.review,key(body))});
    }
    const actor=requirePartnerActor(request,'partner');
    const store=partnerStore();
    switch(body.action) {
      case 'draft':
      case 'submit': {
        fields(body,'action','input','idempotencyKey');
        const profile=body.action==='draft'?store.saveDraft(actor,body.input,key(body)):store.submit(actor,body.input,key(body));
        return json({profile});
      }
      case 'availability':
        fields(body,'action','id','availability','idempotencyKey');
        return json({profile:store.setAvailability(actor,id(body.id),body.availability,key(body))});
      case 'confirm':
        fields(body,'action','id','taskId','idempotencyKey');
        return json({profile:store.confirmTask(actor,id(body.id),id(body.taskId,'TASK-'),key(body))});
      case 'upload':
        throw new PartnerFixtureError(410,'document_verification_required');
      case 'support': {
        fields(body,'action','id','category','idempotencyKey');
        const category=body.category;
        if(category!=='general'&&category!=='assignment'&&category!=='documents'&&category!=='payment'&&category!=='complaint')
          throw new PartnerFixtureError(400,'invalid_input');
        return json({profile:store.openSupport(actor,id(body.id),category,key(body))});
      }
      default: throw new PartnerFixtureError(400,'invalid_input');
    }
  } catch(error){return failure(error);}
}
