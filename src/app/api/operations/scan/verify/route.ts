import {isIsolatedCompanyId} from '@/lib/companies/catalog';
import {requirePassportReaderActor,loadPassportReaderFile} from '@/lib/passport-reader/server';
import {AccessError,accessFailure} from '@/lib/security/access';
import {readJson,privateHeaders} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {operationsBusinessClient} from '@/lib/operations/business-client';

export const runtime='nodejs';
export async function POST(request:Request){
  try{
    const body=await readJson(request,512);
    if(Object.keys(body).length!==2||!isIsolatedCompanyId(body.company)||!isUuid(body.fileId))throw new AccessError(400,'INVALID_PASSPORT_FILE');
    await operationsBusinessClient(body.company,request);
    const actor=await requirePassportReaderActor(body.company,request);
    if(actor.role!=='Operations')throw new AccessError(403,'OPERATIONS_ACCESS_DENIED');
    await loadPassportReaderFile(actor,body.company,body.fileId,'passport');
    return Response.json({company:body.company,fileId:body.fileId},{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
