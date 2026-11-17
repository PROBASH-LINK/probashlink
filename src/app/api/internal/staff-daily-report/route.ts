import {isReportSendTime} from '@/lib/reports/daily-send-time';
import {isCompanyId} from '@/lib/companies/catalog';
import {createHash,timingSafeEqual} from 'node:crypto';
import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders,readJson} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {passportReaderService} from '@/lib/passport-reader/server';
import {validateDailyAssignmentReport} from '@/lib/reports/daily-assignment';
import {renderDailyCompanyPng} from '@/lib/reports/daily-company-image-server';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){try{
 const expected=process.env.STAFF_DAILY_REPORT_WORKER_TOKEN??'',token=/^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('authorization')??'')?.[1]??'';
 if(process.env.STAFF_DAILY_REPORT_WORKER_ENABLED!=='true'||previewRuntime(process.env)||process.env.VERCEL_ENV==='preview')throw new AccessError(503,'REPORT_WORKER_DISABLED');
 if(!/^[a-f0-9]{64}$/.test(expected)||token.length!==64||!timingSafeEqual(Buffer.from(token),Buffer.from(expected)))throw new AccessError(401,'WORKER_AUTH_REQUIRED');
 const body=await readJson(request,1024),company=String(body.company??''),slot=String(body.slot??''),instant=Date.parse(slot);
 if(Object.keys(body).some(k=>!['company','slot'].includes(k))||!isCompanyId(company)||!isReportSendTime(company,instant)||instant>Date.now()||instant<Date.now()-15*60000)throw new AccessError(400,'INVALID_WORKER_SLOT');
 const date=new Date(instant-1+6*3600000).toISOString().slice(0,10);
 const {data,error}=await passportReaderService().rpc('app_staff_daily_report_snapshot',{p_company:company,p_slot:new Date(instant).toISOString()});
 if(error||!validateDailyAssignmentReport(data,{date,company})||data.companies.length!==1||Date.parse(data.window.asOf)!==instant)throw new AccessError(503,'DAILY_REPORT_UNAVAILABLE');
 const files=await renderDailyCompanyPng({company:data.companies[0],date,asOf:data.window.asOf,language:'bn',sample:false});
 return Response.json({company,slot:new Date(instant).toISOString(),date,asOf:new Date(instant).toISOString(),files:await Promise.all(files.map(async file=>{const bytes=Buffer.from(await file.blob.arrayBuffer());return {filename:file.filename,page:file.page,pages:file.pages,sha256:createHash('sha256').update(bytes).digest('hex'),data:bytes.toString('base64')};}))},{headers:privateHeaders});
}catch(error){return accessFailure(error);}}
