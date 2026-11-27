import {AccessError,accessFailure} from '@/lib/security/access';
import {authConfiguration} from '@/lib/security/auth-config';
import {privateHeaders,readJson} from '@/lib/security/http';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {workspaceReadOrigin,workspaceSameOrigin} from '@/lib/security/workspace-origin';
import {isSupportedCountry} from '@/lib/finance/country-scope';
import {normalizeTakamolPassport,validTakamolPassport} from '@/lib/takamol/passport-lookup';

export const dynamic='force-dynamic';
const validId=(value:unknown):value is string=>typeof value==='string'&&/^[1-9][0-9]{0,15}$/.test(value);

async function handle(request:Request) {
  try {
    const writing=request.method==='POST';
    if(!(writing?workspaceSameOrigin:workspaceReadOrigin)(request,process.env.APP_ORIGIN))throw new AccessError(403,'INVALID_ORIGIN');
    const config=await authConfiguration();
    if(config.preview||config.url!==ownerPilotOrigin)throw new AccessError(503,'CENTRAL_PROJECT_REQUIRED');
    if(writing&&(previewRuntime(process.env)||process.env.VERCEL_ENV==='preview'))throw new AccessError(403,'PREVIEW_READ_ONLY');
    const actor=await requireMasterOwner(request);
    const query=new URL(request.url).searchParams;
    const lead=query.get('lead');
    if(query.size!==1||!validId(lead))throw new AccessError(400,'INVALID_LEAD');
    let country:string|null=null,passport:string|null=null;
    if(writing){
      const body=await readJson(request,1024);
      if(Object.keys(body).some(field=>!['country','passportNo','confirmed'].includes(field))||
        body.confirmed!==true||!isSupportedCountry(body.country)||typeof body.passportNo!=='string')throw new AccessError(400,'INVALID_CANDIDATE');
      country=body.country;
      passport=normalizeTakamolPassport(body.passportNo);
      if(!validTakamolPassport(passport))throw new AccessError(400,'INVALID_CANDIDATE');
    }
    const {data,error}=await actor.supabase.rpc('app_alislah_lead_candidate',{
      p_org:actor.organizationId,p_lead:lead,p_country:country,p_passport:passport,p_confirmed:writing,
    });
    if(error?.code==='42501')throw new AccessError(403,'CANDIDATE_LINK_DENIED');
    if(error?.code==='22023')throw new AccessError(400,'INVALID_CANDIDATE');
    if(error?.code==='P0002')throw new AccessError(404,'CANDIDATE_NOT_FOUND');
    if(error?.code==='PT409')throw new AccessError(409,error.message==='LEAD_NOT_CONVERTED'?'LEAD_NOT_CONVERTED':'CANDIDATE_ALREADY_LINKED');
    const candidate=data?.candidate;
    if(error||data?.lead!==lead||(writing&&candidate===null)||(candidate!==null&&(!validId(candidate?.passportId)||
      !isSupportedCountry(candidate.country)||(writing&&candidate.country!==country)||!Number.isFinite(Date.parse(candidate.linkedAt)))))
      throw new AccessError(503,'CANDIDATE_LINK_UNAVAILABLE');
    return Response.json({candidate:candidate&&{passportId:candidate.passportId,country:candidate.country,linkedAt:candidate.linkedAt}},{headers:privateHeaders});
  } catch(error) {return accessFailure(error);}
}

export const GET=handle;
export const POST=handle;
