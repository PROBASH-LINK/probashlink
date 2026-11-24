import { authConfiguration } from '@/lib/security/auth-config';
import { readJson } from '@/lib/security/http';
import { normalizePhone } from '@/lib/phone';
import {workspaceSameOrigin} from '@/lib/security/workspace-origin';
import { whatsappLoginAvailable } from '@/lib/security/whatsapp-login';
export async function POST(request:Request){
 try{
  if(!workspaceSameOrigin(request,process.env.APP_ORIGIN))return Response.json({error:'INVALID_ORIGIN'},{status:403});
  const config=await authConfiguration();
  if(!whatsappLoginAvailable(config))return Response.json({error:'WHATSAPP_UNAVAILABLE'},{status:503,headers:{'Cache-Control':'no-store'}});
  const body=await readJson(request,512);const phone=normalizePhone(typeof body.phone==='string'?body.phone:'');
  if(!/^8801[3-9][0-9]{8}$/.test(phone))return Response.json({error:'INVALID_PHONE'},{status:400});
  const response=await fetch(`${config.url}/functions/v1/ai-channel/staff-otp`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phone}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)});
  return Response.json(await response.json(),{status:response.status,headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({error:'WHATSAPP_UNAVAILABLE'},{status:503});}
}
