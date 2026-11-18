import {primaryBusinessEnabled,primaryCatalogueOperation} from '@/lib/companies/primary-business';
import {companyBusinessData} from '@/lib/companies/business-data';
import {requireCompanyAccess} from '@/lib/companies/access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {AccessError,accessFailure} from '@/lib/security/access';
import {readJson} from '@/lib/security/http';
import {previewRuntime,previewBlockedResponse} from '@/lib/security/preview-write-policy';
import type {MahmudaWorkCategory} from '@/lib/companies/mahmuda-work-category-client';

export const dynamic='force-dynamic';
export const maxDuration=30;
const headers={'Cache-Control':'private, no-store','Vary':'Cookie'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const record=(value:unknown):value is Record<string,unknown>=>typeof value==='object'&&value!==null&&!Array.isArray(value);
const onlyKeys=(value:Record<string,unknown>,keys:readonly string[])=>Object.keys(value).every(key=>keys.includes(key));

function category(value:unknown):MahmudaWorkCategory{
 if(!record(value)||!onlyKeys(value,['id','trade','rate','type','destination','revision'])
  ||!Number.isSafeInteger(value.id)||Number(value.id)<=0
  ||typeof value.trade!=='string'||!value.trade.trim()||value.trade.length>160
  ||typeof value.rate!=='string'||!/^\d{1,8}(\.\d{1,2})?$/.test(value.rate)||Number(value.rate)<=0||Number(value.rate)>10000000
  ||(value.type!=='Normal'&&value.type!=='B2B')||value.destination!=='Saudi Arabia'
  ||typeof value.revision!=='string'||!/^[0-9a-f]{32}$/.test(value.revision))throw new AccessError(503,'CATEGORY_RESPONSE_NOT_VERIFIED');
 return {id:Number(value.id),trade:value.trade,rate:value.rate,type:value.type,destination:'Saudi Arabia',revision:value.revision};
}
function rpcFailure(error:{code?:string;message?:string}):never{
 const known=new Set(['COMPANY_ACCESS_DENIED','CATEGORY_SETUP_PENDING','INVALID_CATEGORY','CATEGORY_NOT_FOUND','REQUEST_CONFLICT','CATEGORY_RATE_CHANGED','STALE_CATEGORY','DUPLICATE_CATEGORY']);
 const code=known.has(error.message??'')?error.message!:error.code==='42501'?'COMPANY_ACCESS_DENIED':'CATEGORY_SERVICE_UNAVAILABLE';
 const status=code==='COMPANY_ACCESS_DENIED'?403:code==='INVALID_CATEGORY'?400:code==='CATEGORY_NOT_FOUND'?404:
  ['REQUEST_CONFLICT','CATEGORY_RATE_CHANGED','STALE_CATEGORY','DUPLICATE_CATEGORY'].includes(code)?409:503;
 throw new AccessError(status,code);
}

async function actorFor(request:Request){
 requireCompanyWorkspaces();
 const actor=await requireCompanyAccess('mahmuda',request);
 if(!['owner','admin'].includes(actor.companyRole))throw new AccessError(403,'COMPANY_ADMIN_REQUIRED');
 return actor;
}

export async function GET(request:Request){
 try{
  const actor=await actorFor(request);
  const {data,error}=actor.companyRole==='owner'&&actor.profile.identityScope==='company'&&primaryBusinessEnabled(actor.company)
   ? {data:await primaryCatalogueOperation(actor,request,{action:'work_categories.catalogue'}),error:null}
   : await (await companyBusinessData(actor,request)).client.rpc('app_mahmuda_work_categories_read');
  if(error)rpcFailure(error);
  if(!record(data)||!onlyKeys(data,['company','canEdit','saudiBaseAmount','categories'])||data.company!=='mahmuda'||data.canEdit!==true
   ||typeof data.saudiBaseAmount!=='number'||!Number.isFinite(data.saudiBaseAmount)||data.saudiBaseAmount<=0||data.saudiBaseAmount>10000000
   ||!Array.isArray(data.categories))throw new AccessError(503,'CATEGORY_RESPONSE_NOT_VERIFIED');
  const categories=data.categories.map(category);
  if(new Set(categories.map(row=>row.id)).size!==categories.length)throw new AccessError(503,'CATEGORY_RESPONSE_NOT_VERIFIED');
  return Response.json({company:'mahmuda',canEdit:true,saudiBaseAmount:data.saudiBaseAmount,categories},{headers});
 }catch(error){return accessFailure(error);}
}

export async function POST(request:Request){
 if(previewRuntime(process.env))return previewBlockedResponse();
 try{
  const actor=await actorFor(request);
  const boundOwner=actor.companyRole==='owner'&&actor.profile.identityScope==='company'&&primaryBusinessEnabled(actor.company);
  const writeMode=process.env.COMPANY_WORKSPACE_WRITES_ENABLED;
  const scopedCatalogue=writeMode==='primary-catalogue-only'&&boundOwner&&
   process.env[actor.company.toUpperCase()+'_PRIMARY_CATEGORY_WRITES_ENABLED']==='true';
  if(writeMode!=='true'&&!scopedCatalogue)throw new AccessError(403,'WRITES_NOT_ENABLED');
  const body=await readJson(request,6000);
  if(!record(body)||!onlyKeys(body,['requestId','action','category'])||typeof body.requestId!=='string'||!uuid.test(body.requestId)
   ||(body.action!=='create'&&body.action!=='update')||!record(body.category)
   ||!onlyKeys(body.category,['id','revision','trade','rate','type','destination']))throw new AccessError(400,'INVALID_CATEGORY');
  const draft=body.category;
  if(typeof draft.trade!=='string'||!draft.trade.trim()||draft.trade.length>160
   ||typeof draft.rate!=='string'||!/^\d{1,8}(\.\d{1,2})?$/.test(draft.rate)||Number(draft.rate)<=0||Number(draft.rate)>10000000
   ||(draft.type!=='Normal'&&draft.type!=='B2B')||draft.destination!=='Saudi Arabia'
   ||(body.action==='create'&&('id'in draft||'revision'in draft))
   ||(body.action==='update'&&(!Number.isSafeInteger(draft.id)||Number(draft.id)<=0||typeof draft.revision!=='string'||!/^[0-9a-f]{32}$/.test(draft.revision))))throw new AccessError(400,'INVALID_CATEGORY');
  const {data,error}=boundOwner
   ? {data:await primaryCatalogueOperation(actor,request,{action:body.action==='create'?'work_categories.create':'work_categories.update',requestId:body.requestId,category:draft}),error:null}
   : await (await companyBusinessData(actor,request)).client.rpc('app_mahmuda_work_categories_save',{p_request_id:body.requestId,p_action:body.action,p_category:draft});
  if(error)rpcFailure(error);
  if(!record(data)||!onlyKeys(data,['company','saved','category'])||data.company!=='mahmuda'||data.saved!==true)throw new AccessError(503,'CATEGORY_WRITE_NOT_CONFIRMED');
  return Response.json({company:'mahmuda',saved:true,category:category(data.category)},{headers});
 }catch(error){return accessFailure(error);}
}
