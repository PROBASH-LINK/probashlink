import {createHash} from 'node:crypto';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {medicalPaymentId,requireMedicalPaymentActor} from '@/lib/medical-payments/server';
export async function POST(request:Request){try{
 const a=await requireMedicalPaymentActor('all',request),v=await readJson(request,1024);
 if(v.action==='revoke'&&Object.keys(v).length===1){const r=await a.supabase.rpc('app_medical_representative_revoke');if(r.error)throw Error();return Response.json({revoked:true},{headers:privateHeaders});}
 if(v.action!=='create'||Object.keys(v).some(k=>!['action','token','requestId'].includes(k))||typeof v.token!=='string'||!/^[a-f0-9]{64}$/.test(v.token))throw new AccessError(400,'INVALID_REPRESENTATIVE_INPUT');
 const r=await a.supabase.rpc('app_medical_representative_link',{p_hash:createHash('sha256').update(v.token).digest('hex'),p_request:medicalPaymentId(v.requestId)});
 if(r.error||!r.data?.id||!r.data?.expiresAt)throw new AccessError(503,'REPRESENTATIVE_LINK_UNAVAILABLE');
 return Response.json({id:r.data.id,expiresAt:r.data.expiresAt},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
