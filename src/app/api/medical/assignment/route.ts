import {AccessError} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {assignmentView,changeAssignment} from '@/lib/medical/assignment-access';
import {AssignmentError} from '@/lib/medical/assignment-types';
import {assignmentRequestHost,PartnerFixtureError} from '@/lib/medical/partner-session';

export const dynamic='force-dynamic';
export const runtime='nodejs';

function failed(error:unknown) {
  const headers=new Headers(privateHeaders);
  if(error instanceof PartnerFixtureError) {
    if(error.status===429) headers.set('Retry-After','60');
    return Response.json({error:error.code},{status:error.status,headers});
  }
  if(error instanceof AssignmentError) {
    const statuses={invalid_input:400,forbidden:403,not_found:404,conflict:409,ineligible:409,invalid_transition:409};
    return Response.json({error:error.code},{status:statuses[error.code],headers});
  }
  if(error instanceof AccessError) return Response.json({error:error.code.toLowerCase()},{status:error.status,headers});
  return Response.json({error:'preview_unavailable'},{status:503,headers});
}

export async function GET(request:Request) {
  try{
    assignmentRequestHost(request);
    const query=new URL(request.url).searchParams;
    if(query.size!==1 || !query.has('view')) throw new AssignmentError('invalid_input');
    return Response.json({assignments:assignmentView(request,query.get('view'))},{headers:privateHeaders});
  }catch(error){return failed(error);}
}
export async function POST(request:Request) {
  try{
    assignmentRequestHost(request);
    if(new URL(request.url).search) throw new AssignmentError('invalid_input');
    const body=await readJson(request,4096);
    return Response.json({assignments:changeAssignment(request,body)},{headers:privateHeaders});
  }catch(error){return failed(error);}
}
