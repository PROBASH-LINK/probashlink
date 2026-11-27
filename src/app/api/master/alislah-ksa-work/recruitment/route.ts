import {AccessError,accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders,readJson,textField} from '@/lib/security/http';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {workspaceReadOrigin,workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {validFlightKey} from '@/lib/ksa-work/flight-ticket';

export const dynamic='force-dynamic';

async function handle(request:Request) {
  try {
    const writing=request.method==='POST';
    if(!(writing?workspaceSameOrigin:workspaceReadOrigin)(request,process.env.APP_ORIGIN))throw new AccessError(403,'INVALID_ORIGIN');
    const config=await authConfiguration();
    if(config.preview||config.url!==ownerPilotOrigin)throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    if(writing&&(previewRuntime(process.env)||process.env.VERCEL_ENV==='preview'))throw new AccessError(403,'PREVIEW_READ_ONLY');
    const actor=await requireMasterOwner(request);
    const query=new URL(request.url).searchParams;
    const key=query.get('key');
    if(query.size!==1||!validFlightKey(key))throw new AccessError(400,'INVALID_FLIGHT_KEY');

    let input:Record<string,unknown>|null=null;
    if(writing) {
      const body=await readJson(request,4096);
      const fields={employer:160,position:120,placementReference:120,joiningReference:120,clearanceReference:120};
      if(body.evidenceVerified!==true||Object.keys(body).some(field=>!Object.hasOwn(fields,field)&&!['joinedAt','evidenceVerified'].includes(field))||
        typeof body.joinedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(body.joinedAt)||
        !Number.isFinite(Date.parse(body.joinedAt))||new Date(body.joinedAt).toISOString()!==body.joinedAt)throw new AccessError(400,'INVALID_RECRUITMENT_INPUT');
      input={...Object.fromEntries(Object.entries(fields).map(([field,max])=>[field,textField(body[field],max)])),
        joinedAt:body.joinedAt,evidenceVerified:true};
    }
    const {data,error}=await actor.supabase.rpc('app_alislah_recruitment_completion',{p_org:actor.organizationId,p_key:key,p_input:input});
    if(error?.code==='42501')throw new AccessError(403,error.message==='AAL2_REQUIRED'?'AAL2_REQUIRED':'RECRUITMENT_ACCESS_DENIED');
    if(error?.code==='22023')throw new AccessError(400,'INVALID_RECRUITMENT_INPUT');
    if(error?.code==='P0002')throw new AccessError(404,'PASSENGER_NOT_FOUND');
    if(error?.code==='PT409')throw new AccessError(409,'RECRUITMENT_STATE_CHANGED');
    if(error||data?.key!==key||typeof data.ready!=='boolean')throw new AccessError(503,'RECRUITMENT_UNAVAILABLE');
    const confirmation=data.confirmation;
    if((writing&&confirmation===null)||(confirmation!==null&&(!data.ready||!confirmation||
      typeof confirmation.employer!=='string'||typeof confirmation.position!=='string'||
      !Number.isFinite(Date.parse(confirmation.joinedAt))||!Number.isFinite(Date.parse(confirmation.verifiedAt)))))
      throw new AccessError(503,'RECRUITMENT_UNAVAILABLE');
    return Response.json({ready:data.ready,confirmation:confirmation&&{employer:confirmation.employer,
      position:confirmation.position,joinedAt:confirmation.joinedAt,verifiedAt:confirmation.verifiedAt}},{headers:privateHeaders});
  } catch(error) {return accessFailure(error);}
}

export const GET=handle;
export const POST=handle;
