import {createHash} from 'node:crypto';
import {isMedicalCenterId} from '@/lib/medical-payments/centers';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {medicalPaymentId,requireMedicalPaymentActor} from '@/lib/medical-payments/server';
export async function POST(request:Request){try{
 const a=await requireMedicalPaymentActor('all',request),v=await readJson(request,1024);
 const centerId=v.centerId??'prime-sm75';if(!isMedicalCenterId(centerId))throw new AccessError(400,'INVALID_REPRESENTATIVE_INPUT');
 if(v.action==='revoke'&&Object.keys(v).every(k=>['action','centerId'].includes(k))){const r=await a.supabase.rpc('app_medical_representative_revoke_scoped',{p_center_id:centerId});if(r.error||r.data!==true)throw new AccessError(503,'REPRESENTATIVE_LINK_UNAVAILABLE');return Response.json({revoked:true,centerId},{headers:privateHeaders});}
 if(v.action!=='create'||Object.keys(v).some(k=>!['action','token','requestId','centerId'].includes(k))||typeof v.token!=='string'||!/^[a-f0-9]{64}$/.test(v.token))throw new AccessError(400,'INVALID_REPRESENTATIVE_INPUT');
 const r=await a.supabase.rpc('app_medical_representative_link_scoped',{p_center_id:centerId,p_hash:createHash('sha256').update(v.token).digest('hex'),p_request:medicalPaymentId(v.requestId)});
 if(r.error||typeof r.data?.id!=='string'||!/^[a-f0-9-]{36}$/.test(r.data.id)||r.data.centerId!==centerId||typeof r.data.expiresAt!=='string'||!Number.isFinite(Date.parse(r.data.expiresAt)))throw new AccessError(503,'REPRESENTATIVE_LINK_UNAVAILABLE');
 return Response.json({id:r.data.id,expiresAt:r.data.expiresAt,centerId},{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
