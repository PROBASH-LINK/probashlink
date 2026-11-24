import { invitationActor, invitationFailure, recipientInvitations } from '@/lib/agency-dashboard/invitations';
import { AccessError, accessFailure } from '@/lib/security/access';
import { privateHeaders, readJson } from '@/lib/security/http';
import { isUuid } from '@/lib/security/policy';
import { agencyRequest } from '@/lib/agency-dashboard/data-http';

export const dynamic = 'force-dynamic';

function checkRequest(request: Request) {
  if (agencyRequest(request,request.method==='POST').size) throw new AccessError(400,'INVALID_INVITATION_REQUEST');
}

export async function GET(request: Request) {
  try {
    checkRequest(request);
    return Response.json(await recipientInvitations(),{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}

export async function POST(request: Request) {
  try {
    checkRequest(request);
    const body = await readJson(request,1024);
    if (Object.keys(body).some(key=>!['id','accept','confirmed'].includes(key)) ||
        !isUuid(body.id) || typeof body.accept !== 'boolean' || body.confirmed !== true) throw new AccessError(400,'INVALID_INVITATION_RESPONSE');
    const { client } = await invitationActor();
    const { data,error } = await client.rpc('s14_answer_invitation',{p_id:body.id,p_accept:body.accept,p_confirmed:true});
    if (error) invitationFailure(error.code);
    if (data?.ok === false && data.code==='FORBIDDEN') throw new AccessError(403,'INVITATION_ACCESS_DENIED');
    if (data?.ok === false && ['STALE_VERSION','INVITATION_EXPIRED','INVITATION_CHANGED'].includes(data.code)) throw new AccessError(409,'INVITATION_CHANGED');
    if (data?.ok !== true || data.code !== 'OK') invitationFailure();
    return Response.json({ok:true},{headers:privateHeaders});
  } catch (error) { return accessFailure(error); }
}
