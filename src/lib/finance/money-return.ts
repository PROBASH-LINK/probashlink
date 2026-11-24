export type MoneyReturnCommand =
  | {action:'update';recordId:string;expectedRevision:string;field:'money_back'|'iqama_no'|'work_by'|'work_update'|'doc_url';value:string}
  | {action:'import';passportId:string}
  | {action:'manual';name:string;passportNo:string};
export type MoneyReturnRequest = MoneyReturnCommand & {requestId:string;country:string};
export type MoneyReturnReceipt = {status:'saved';operationId:string;company:'alislah';country:string;recordId:string;revision:string;costing:'synced'|'unlinked'|'not_required'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const id=/^[1-9]\d{0,17}$/;
const revision=/^(?:0|[1-9]\d{0,17})$/;
const fields=['money_back','iqama_no','work_by','work_update','doc_url'];
const unsafe=/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/;

export function moneyReturnDocumentLinks(value: string) {
  if (!value || value === 'PENDING') return {urls: [] as string[], invalid: false};
  let parsed: unknown;
  try { parsed = JSON.parse(value); } catch { parsed = value; }
  const entries = Array.isArray(parsed) ? parsed : [parsed];
  const urls = entries.filter((entry): entry is string => typeof entry === 'string' && /^https:\/\//i.test(entry));
  return {urls, invalid: urls.length !== entries.length};
}

export function documentsBeforeMoneyReturnUpload(
  row: {doc_url: string; money_return_revision?: string | number} | undefined,
  expectedRevision: string,
  additionalFiles: number,
) {
  if (!row || !revision.test(expectedRevision) || String(row.money_return_revision) !== expectedRevision) {
    throw Error('MONEY_RETURN_RECORD_CHANGED');
  }
  const {urls, invalid} = moneyReturnDocumentLinks(row.doc_url);
  if (invalid || urls.some(url => url.length > 2000 || unsafe.test(url)) || urls.length + additionalFiles > 100) {
    throw Error('INVALID_EXISTING_DOCUMENTS');
  }
  return urls;
}

export function moneyReturnRequest(value:unknown):MoneyReturnRequest {
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('INVALID_MONEY_RETURN_REQUEST');
  const v=value as Record<string,unknown>;
  const extra=v.action==='update'?['recordId','expectedRevision','field','value']:v.action==='import'?['passportId']:v.action==='manual'?['name','passportNo']:null;
  if(!extra||Object.keys(v).length!==3+extra.length||Object.keys(v).some(k=>!['requestId','country','action',...extra].includes(k))||
    typeof v.requestId!=='string'||!uuid.test(v.requestId)||typeof v.country!=='string'||!v.country.trim()||v.country!==v.country.trim()||v.country.length>80||unsafe.test(v.country))throw Error('INVALID_MONEY_RETURN_REQUEST');
  if(v.action==='update') {
    if(typeof v.recordId!=='string'||!id.test(v.recordId)||typeof v.expectedRevision!=='string'||!revision.test(v.expectedRevision)||typeof v.field!=='string'||!fields.includes(v.field)||typeof v.value!=='string'||unsafe.test(v.value)||v.value.length>(v.field==='doc_url'?16000:v.field==='work_update'?2000:200))throw Error('INVALID_MONEY_RETURN_REQUEST');
    if(v.field==='money_back'&&!/^\d{1,12}(?:\.\d{1,2})?$/.test(v.value))throw Error('INVALID_MONEY_RETURN_AMOUNT');
    if(v.field==='work_by'&&!['','FOOD DELIVERY BIKE','FOOD DELIVERY CAR','OTHER WORKS'].includes(v.value))throw Error('INVALID_MONEY_RETURN_REQUEST');
    if(v.field==='doc_url') {
      let urls:unknown;try{urls=JSON.parse(v.value);}catch{throw Error('INVALID_MONEY_RETURN_DOCUMENTS');}
      if(!Array.isArray(urls)||urls.length>100||urls.some(u=>typeof u!=='string'||u.length>2000||!/^https:\/\//i.test(u)||unsafe.test(u)))throw Error('INVALID_MONEY_RETURN_DOCUMENTS');
    }
  } else if(v.action==='import') {
    if(typeof v.passportId!=='string'||!id.test(v.passportId))throw Error('INVALID_MONEY_RETURN_REQUEST');
  } else if(typeof v.name!=='string'||!v.name.trim()||v.name.length>200||unsafe.test(v.name)||typeof v.passportNo!=='string'||!v.passportNo.trim()||v.passportNo.length>80||unsafe.test(v.passportNo))throw Error('INVALID_MONEY_RETURN_REQUEST');
  return v as MoneyReturnRequest;
}

/** Verify and project a minimal receipt; private cost/profit fields never leave this boundary. */
export function moneyReturnReceipt(value:unknown,request:MoneyReturnRequest):MoneyReturnReceipt|null {
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const r=value as Record<string,unknown>;
  if(r.status!=='saved'||r.operationId!==request.requestId||r.company!=='alislah'||r.country!==request.country||typeof r.recordId!=='string'||!id.test(r.recordId)||typeof r.revision!=='string'||!revision.test(r.revision)||!['synced','unlinked','not_required'].includes(String(r.costing)))return null;
  if(request.action==='update'&&(r.recordId!==request.recordId||BigInt(r.revision)!==BigInt(request.expectedRevision)+BigInt(1)))return null;
  if(request.action==='update'&&request.field==='money_back'?!['synced','unlinked'].includes(String(r.costing)):r.costing!=='not_required')return null;
  return {status:'saved',operationId:r.operationId as string,company:'alislah',country:r.country as string,recordId:r.recordId,revision:r.revision,costing:r.costing as MoneyReturnReceipt['costing']};
}
