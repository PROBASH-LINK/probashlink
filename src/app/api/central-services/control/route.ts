import {requireCompanyAccess} from '@/lib/companies/access';
import {AccessError,accessFailure,requirePermission} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {centralServiceAccess,centralRead,centralRpcFailure} from '@/lib/central-services/server';
import {centralCompany} from '@/lib/central-services/contracts';
import {medicalEntryReady} from '@/lib/central-services/legacy-control';
import {previewRuntime} from '@/lib/security/preview-write-policy';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export async function POST(request:Request){
 try{
  const body=await readJson(request,1024);
  if(!centralCompany(body.company)||!['workflow','passport_entry'].includes(String(body.action))||
    Object.keys(body).some(k=>!['company','action','passportNo','operations'].includes(k))||
    (body.operations!==undefined&&body.operations!==true)||
    (body.operations===true&&body.action!=='passport_entry')||
    (body.action==='passport_entry'&&!(typeof body.passportNo==='string'&&/^[A-Z0-9-]{4,24}$/.test(body.passportNo))))throw new AccessError(400,'INVALID_CENTRAL_CONTROL');
  if(body.operations===true){
   // Dedicated boolean preflight; never grants Operations the full central-service command API.
   const actor=body.company==='alislah'?await requirePermission('portal.management',request):await requireCompanyAccess(body.company,request);
   const {data,error}=await actor.supabase.rpc('app_operations_passport_entry_control',{p_company:body.company,p_passport_no:body.passportNo});
   if(error)centralRpcFailure(error);
   if(!data||data.company!==body.company||typeof data.enforced!=='boolean'||typeof data.entryReady!=='boolean')throw new AccessError(503,'CENTRAL_RESPONSE_NOT_VERIFIED');
   return Response.json({...data,enforced:process.env.CENTRAL_SERVICES_ENABLED==='true'&&!previewRuntime(process.env)&&data.enforced},{headers:privateHeaders});
  }
  const actor=await centralServiceAccess(body.company,request);
  // Before activation, existing operations keep their deployed behavior. After
  // activation, a failed read is an error, never permission to bypass the gate.
  if(process.env.CENTRAL_SERVICES_ENABLED!=='true'||previewRuntime(process.env))return Response.json({company:body.company,enforced:false,entryReady:false},{headers:privateHeaders});
  const snapshot=await centralRead(actor,null,{limit:50,service:'medical',search:body.action==='passport_entry'?body.passportNo:''});
  if(Array.isArray(snapshot.config))throw new AccessError(503,'CENTRAL_RESPONSE_NOT_VERIFIED');
  return Response.json({company:body.company,enforced:snapshot.config.enforcementEnabled,
   entryReady:body.action==='passport_entry'&&medicalEntryReady(snapshot.config,snapshot.orders,String(body.passportNo))},{headers:privateHeaders});
 }catch(error){return accessFailure(error);}
}
