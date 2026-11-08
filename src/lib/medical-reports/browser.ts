import 'server-only';
import {createHash} from 'node:crypto';
import {canonicalJson} from './device-protocol';
import {medicalCalendarDate,medicalPassport,reportFields} from './validation';
import {medicalFieldKeys,type MedicalJobClaim,type MedicalLookupOutcome,type MedicalObservation,type MedicalReportFields} from './types';

export const wafidSourceUrl='https://wafid.com/en/medical-status-search/' as const;
export type WafidSnapshot={
 url:string;captchaError:boolean;challenge:boolean;notFound:boolean;
 reports:Array<{passportNumber:string;nationality:string;result:string;fields:Record<string,string|null>}>;
};
export interface WafidBrowserPort {
 open():Promise<void>; fill(passportNumber:string):Promise<void>; check():Promise<void>;
 snapshot():Promise<WafidSnapshot>; reload():Promise<void>; close():Promise<void>;
}
/** Snapshot has only the returned report's allowed fields, not search inputs.
 * A page containing measurements without an explicit result is not a FIT. */
export function observationFromSnapshot(snapshot:WafidSnapshot,passportNumber:string,now=new Date()):MedicalObservation|null {
 const expectedPassport=medicalPassport(passportNumber);
 if(snapshot.url!==wafidSourceUrl||snapshot.captchaError||snapshot.challenge||snapshot.notFound||!snapshot.reports.length)return null;
 const reports=snapshot.reports.map(r=>({...r,result:r.result.trim().toUpperCase(),passportNumber:r.passportNumber.trim().toUpperCase(),nationality:r.nationality.trim()}));
 if(reports.some(r=>r.passportNumber!==expectedPassport||r.nationality.toLowerCase()!=='bangladeshi'||!['FIT','UNFIT','PENDING'].includes(r.result)))throw Error('WAFID_REPORT_IDENTITY_OR_RESULT_MISMATCH');
 if(reports.some(r=>JSON.stringify(r)!==JSON.stringify(reports[0])))throw Error('WAFID_REPORT_AMBIGUOUS');
 const report=reports[0],fields={} as MedicalReportFields;
 for(const key of medicalFieldKeys){
  const raw=report.fields[key];if(raw!==null&&typeof raw!=='string')throw Error('WAFID_REPORT_UNREADABLE');
  const value=raw?.trim()||null;
  fields[key]=key==='examination_date'&&value?medicalCalendarDate(value):value;
 }
 if(!reportFields(fields))throw Error('WAFID_REPORT_UNREADABLE');
 const content={passportNumber:expectedPassport,nationality:'Bangladeshi' as const,result:report.result as MedicalObservation['result'],fields,sourceUrl:wafidSourceUrl,observedAt:now.toISOString()};
 return {...content,sourceHash:createHash('sha256').update(canonicalJson(content)).digest('hex')};
}

/** Normal site interactions only: no stealth flags, challenge solving, cookie
 * copying, private endpoints, or result injection. Each job starts fresh. */
export async function lookupWafid(job:Pick<MedicalJobClaim,'passportNumber'|'nationality'>,port:WafidBrowserPort,options:{sleep?:(ms:number)=>Promise<void>;now?:()=>Date;budgetMs?:number}={}):Promise<MedicalLookupOutcome>{
 const now=options.now??(()=>new Date()),sleep=options.sleep??(ms=>new Promise(r=>setTimeout(r,ms)));
 const budget=Math.max(1,Math.min(180_000,options.budgetMs??180_000));
 const deadline=Date.now()+budget,cleanupBudget=Math.min(5_000,budget/10);
 const passportNumber=medicalPassport(job.passportNumber);
 if(job.nationality!=='Bangladeshi')throw Error('MEDICAL_NATIONALITY_NOT_CONFIGURED');
 let sawCaptcha=false,expired=false,timer:ReturnType<typeof setTimeout>|undefined;
 const step=async<T>(action:()=>Promise<T>):Promise<T>=>{
  if(expired)throw Error('WAFID_LOOKUP_DEADLINE');
  const result=await action();
  if(expired)throw Error('WAFID_LOOKUP_DEADLINE');
  return result;
 };
 const run=async():Promise<MedicalLookupOutcome>=>{
  await step(()=>port.open());
  for(let load=0;load<2;load++) {
   if(load)await step(()=>port.reload());
   await step(()=>port.fill(passportNumber));
   for(let attempt=0;attempt<5;attempt++) {
    if(attempt)await step(()=>sleep(4000));
    await step(()=>port.check());
    const snapshot=await step(()=>port.snapshot());
    if(snapshot.url!==wafidSourceUrl)return {outcome:'FAILED',reason:'WAFID_SOURCE_CHANGED'};
    if(snapshot.captchaError||snapshot.challenge){sawCaptcha=true;continue;}
    if(snapshot.notFound)return {outcome:'NOT_FOUND',reason:'WAFID_NO_ACTIVE_APPOINTMENT'};
    const observation=observationFromSnapshot(snapshot,passportNumber,now());
    if(observation)return {outcome:observation.result,reason:null,observation};
    // A completed response with no report is never a successful check. Bounded
    // retries also handle a delayed render without adopting an old report.
   }
   if(load===0)await step(()=>sleep(4000));
  }
  return {outcome:'BLOCKED',reason:sawCaptcha?'WAFID_CAPTCHA_RETRIES_EXHAUSTED':'WAFID_RESULT_UNAVAILABLE'};
 };
 try {
  const timeout=new Promise<MedicalLookupOutcome>(resolve=>{timer=setTimeout(()=>{expired=true;resolve({outcome:'BLOCKED',reason:'WAFID_LOOKUP_DEADLINE'});},Math.max(0,budget-cleanupBudget));});
  return await Promise.race([run(),timeout]);
 }catch(error){
  const message=error instanceof Error?error.message:'';
  return {outcome:'FAILED',reason:/^WAFID_[A-Z_]{3,80}$/.test(message)?message:'WAFID_BROWSER_UNAVAILABLE'};
 }finally{
  expired=true;if(timer)clearTimeout(timer);
  // Cleanup is inside the same wall-clock budget. Promise.race attaches error
  // handlers even when a faulty port never settles its close or active action.
  let cleanupTimer:ReturnType<typeof setTimeout>|undefined;
  await Promise.race([Promise.resolve().then(()=>port.close()).catch(()=>{}),new Promise<void>(resolve=>{cleanupTimer=setTimeout(resolve,Math.max(0,deadline-Date.now()));})]);
  if(cleanupTimer)clearTimeout(cleanupTimer);
 }
}
