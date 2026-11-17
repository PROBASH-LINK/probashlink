import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {requirePassportReaderActor,passportReaderFailure} from '@/lib/passport-reader/server';
export async function GET(request:Request){try{
 const q=new URL(request.url).searchParams,id=q.get('id');
 if(!id||!/^[1-9]\d{0,15}$/.test(id)||!Number.isSafeInteger(Number(id)))throw new AccessError(400,'INVALID_RECORD');
 const actor=await requirePassportReaderActor(q.get('company'),request);
 const {data,error}=await actor.supabase.rpc('app_passport_reader_record',{p_company:actor.company,p_id:Number(id)});if(error)passportReaderFailure(error);
 return Response.json(data,{headers:privateHeaders});
}catch(e){return accessFailure(e);}}
