import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {isUuid} from '@/lib/security/policy';
import {isCompanyId} from '@/lib/companies/catalog';
import {requirePassportReaderActor,loadPassportReaderFile} from '@/lib/passport-reader/server';
import {companyBusinessService} from '@/lib/companies/business-service';
import {selectedPassportAi,extractPassport,type PassportAi} from '@/lib/passport-reader/ai-server';
import {localPassportStore,passportReaderLocalPreview} from '@/lib/passport-reader/local-preview';

export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=120;
export async function POST(request:Request){
  try{
    const body=await readJson(request,2048);
    if(Object.keys(body).length!==2||!isCompanyId(body.company)||!isUuid(body.passportRef))throw new AccessError(400,'PASSPORT_READER_INVALID');
    // Local preview: a readable sample passport, no AI provider and no hosted attempt log.
    if(passportReaderLocalPreview(request.headers.get('host')))return Response.json(localPassportStore().extraction(body.company,body.passportRef),{headers:privateHeaders});
    const actor=await requirePassportReaderActor(body.company,request);
    const db=companyBusinessService(process.env.PROBASHLINK_DATABASE_MODE==='central'?'alislah':actor.company,true);
    const {data:attemptId,error:startError}=await db.rpc('passport_reader_attempt_start',{p_company:body.company,p_actor:actor.user.id,p_file:body.passportRef});
    if(startError||!isUuid(attemptId))throw new AccessError(startError?.code==='PT429'?429:startError?.code==='42501'?403:startError?.code==='PT409'?409:503,['AI_RATE_LIMITED','PASSPORT_FILE_DENIED','PASSPORT_READER_DISABLED'].includes(startError?.message||'')?startError!.message:'PASSPORT_READER_UNAVAILABLE');
    let ai:PassportAi|undefined;
    try{
      const file=await loadPassportReaderFile(actor,body.company,body.passportRef,'passport');
      ai=await selectedPassportAi(actor.company);
      const result=await extractPassport(ai,file);
      const completed=await db.rpc('passport_reader_attempt_finish',{p_id:attemptId,p_actor:actor.user.id,p_status:result.status,p_provider:ai.provider,p_model:ai.model,p_review_count:result.reviewFields.length,p_error:null});
      if(completed.error||completed.data!==true)throw new AccessError(503,'PASSPORT_READER_UNAVAILABLE');
      return Response.json({...result,extractionId:attemptId,provider:ai.provider,model:ai.model},{headers:privateHeaders});
    }catch(error){
      const code=error instanceof AccessError&&/^[A-Z_]{3,80}$/.test(error.code)?error.code:'PASSPORT_READER_UNAVAILABLE';
      await db.rpc('passport_reader_attempt_finish',{p_id:attemptId,p_actor:actor.user.id,p_status:'failed',p_provider:ai?.provider??null,p_model:ai?.model??null,p_review_count:null,p_error:code});
      throw error;
    }
  }catch(error){return accessFailure(error);}
}
