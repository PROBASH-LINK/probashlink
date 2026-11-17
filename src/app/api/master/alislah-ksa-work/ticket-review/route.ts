import {createHash} from 'node:crypto';
import {AccessError,accessFailure} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {sameOrigin} from '@/lib/security/policy';
import {privateHeaders,readJson} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {authConfiguration} from '@/lib/security/auth-config';
import {passportReaderService} from '@/lib/passport-reader/server';
import {validateVisaPdfBytes} from '@/lib/okala-visa/notice-pdf';
import {validFlightKey,flightTicketFolder,FLIGHT_TICKET_BUCKET,FLIGHT_TICKET_LIMIT} from '@/lib/ksa-work/flight-ticket';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=60;

export async function POST(request:Request){
  try{
    if(!sameOrigin(request))throw new AccessError(403,'ORIGIN_REQUIRED');
    if(previewRuntime(process.env)||process.env.VERCEL_ENV==='preview'||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
    const actor=await requireMasterOwner(request),input=await readJson(request,2048);
    if(!validFlightKey(input.key)||typeof input.approved!=='boolean'||!Number.isSafeInteger(input.version)||typeof input.path!=='string')throw new AccessError(400,'INVALID_REVIEW');
    const result=await actor.supabase.rpc('alislah_ksa_work_read');
    if(result.error||result.data?.company!=='alislah'||!Array.isArray(result.data.flights))throw new AccessError(403,'REVIEW_DENIED');
    const flight=result.data.flights.find((f:{key:string})=>f.key===input.key);
    if(!flight||flight.assignmentVersion!==input.version||flight.ticketPath!==input.path||!input.path.startsWith(flightTicketFolder(input.key)+'/'))throw new AccessError(409,'FLIGHT_CHANGED');
    const obj=await passportReaderService().storage.from(FLIGHT_TICKET_BUCKET).download(input.path);
    if(obj.error||!obj.data||!obj.data.size||obj.data.size>FLIGHT_TICKET_LIMIT)throw new AccessError(404,'TICKET_UNAVAILABLE');
    const bytes=new Uint8Array(await obj.data.arrayBuffer());await validateVisaPdfBytes(bytes,bytes.length);
    const save=await actor.supabase.rpc('alislah_ksa_ticket_review',{p_key:input.key,p_version:input.version,p_ticket_path:input.path,p_sha256:createHash('sha256').update(bytes).digest('hex'),p_original_allowed:input.approved});
    if(save.error||save.data?.ok!==true)throw new AccessError(409,'REVIEW_CHANGED');
    return Response.json({ok:true},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
