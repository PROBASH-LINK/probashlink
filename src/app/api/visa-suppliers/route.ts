import {AccessError,accessFailure} from '@/lib/security/access';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {privateHeaders,readJson,textField} from '@/lib/security/http';
import {previewRuntime} from '@/lib/security/preview-write-policy';
import {authConfiguration} from '@/lib/security/auth-config';
import {isUuid} from '@/lib/security/policy';
import {passportReaderService} from '@/lib/passport-reader/server';
import {checkedSupplierSnapshot,VISA_SUPPLIER_COUNTRY,validLedgerDate} from '@/lib/visa-suppliers/model';

export const dynamic='force-dynamic';
export const runtime='nodejs';
function inputError():never{throw new AccessError(400,'INVALID_VISA_SUPPLIER_INPUT');}
function keys(value:Record<string,unknown>,allowed:string[]){if(Object.keys(value).some(key=>!allowed.includes(key)))inputError();}
function country(value:unknown){if(value!==VISA_SUPPLIER_COUNTRY)inputError();return VISA_SUPPLIER_COUNTRY;}
function id(value:unknown){if(!isUuid(value))inputError();return value;}
function rpcError(error:{code?:string;message?:string}):never {
  const message=error.message??'';
  const known=/^(VISA_SUPPLIER_[A-Z_]+|INVALID_VISA_SUPPLIER_INPUT|REQUEST_CONFLICT|MASTER_ACCESS_DENIED)$/.test(message);
  throw new AccessError(error.code==='42501'?403:error.code==='22023'?400:error.code==='PT404'?404:['PT409','23505','40001'].includes(error.code??'')?409:503,known?message:'VISA_SUPPLIER_UNAVAILABLE');
}
function checked(value:unknown){try{return checkedSupplierSnapshot(value);}catch{throw new AccessError(503,'VISA_SUPPLIER_UNAVAILABLE');}}
export async function GET(request:Request){
  try{
    const actor=await requireMasterOwner(request),query=new URL(request.url).searchParams;
    if([...query.keys()].some(key=>key!=='country'||query.getAll(key).length!==1))inputError();
    const selectedCountry=country(query.get('country'));
    const {data,error}=await passportReaderService().rpc('app_visa_supplier_snapshot',{p_actor:actor.user.id,p_country:selectedCountry});
    if(error)rpcError(error);
    return Response.json(checked(data),{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
export async function POST(request:Request){
  try{
    if(request.headers.get('origin')!==new URL(request.url).origin)throw new AccessError(403,'INVALID_ORIGIN');
    const actor=await requireMasterOwner(request);
    if(previewRuntime(process.env)||(await authConfiguration()).preview)throw new AccessError(403,'PREVIEW_READ_ONLY');
    const body=await readJson(request,4096);keys(body,['country','requestId','action','data']);
    const selectedCountry=country(body.country),requestId=id(body.requestId);
    if(!body.data||typeof body.data!=='object'||Array.isArray(body.data))inputError();
    const source=body.data as Record<string,unknown>,input:Record<string,unknown>={};
    if(body.action==='supplier_add'){
      keys(source,['name']);input.name=textField(source.name,160);
    }else if(body.action==='payment_add'){
      keys(source,['supplierId','amountMinor','date','method','note']);
      input.supplierId=id(source.supplierId);
      if(!Number.isSafeInteger(source.amountMinor)||Number(source.amountMinor)<=0||Number(source.amountMinor)>99999999999999||!validLedgerDate(source.date)||!['bank','cash','mobile','other'].includes(String(source.method)))inputError();
      input.amountMinor=source.amountMinor;input.date=source.date;input.method=source.method;input.note=textField(source.note??'',1000,false);
    }else if(body.action==='issued_zero'){
      keys(source,['issuanceId','note']);input.issuanceId=id(source.issuanceId);input.note=textField(source.note??'',1000,false);
    }else inputError();
    const {data,error}=await passportReaderService().rpc('app_visa_supplier_command',{p_actor:actor.user.id,p_country:selectedCountry,p_request_id:requestId,p_action:body.action,p_data:input});
    if(error)rpcError(error);
    return Response.json(checked(data),{headers:privateHeaders});
  }catch(error){return accessFailure(error);}
}
