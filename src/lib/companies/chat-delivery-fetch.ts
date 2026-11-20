import {isIsolatedCompanyId,type IsolatedCompanyId} from './catalog';
import {isDefiniteSendRejection} from '../live-chat/send-outcome';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const acceptedProviderStates = new Set(['accepted', 'sent', 'delivered', 'read']);

export async function companyReplyResponse(response: Response, company: IsolatedCompanyId, channel: string) {
 const receipt = await response.json().catch(() => null);
 const review = () => Response.json({success:false,error:'SEND_NEEDS_REVIEW'}, {status:503});
 if (!receipt || typeof receipt !== 'object' || (receipt.company !== undefined && receipt.company !== company)) return review();

 if (receipt.state !== undefined) {
  if (receipt.company !== company) return review();
  const accepted = channel === 'website' ? receipt.state === 'sent' : acceptedProviderStates.has(receipt.state);
  if (response.ok && accepted) return Response.json({success:true});
  if (receipt.state === 'failed' && (response.ok || response.status === 502)) {
   return Response.json({success:false,error:'MESSAGE_DELIVERY_FAILED'}, {status:502});
  }
  return review();
 }

 // Authorization and other pre-dispatch denials can come directly from the API without a company receipt.
 if (response.status === 403 && (receipt.error === 'NATIVE_REPLY_NOT_PERMITTED' ||
     receipt.error === 'COMPANY_ACCESS_DENIED' || receipt.error === 'ACCESS_DENIED')) {
  return Response.json({success:false,error:'PERMISSION_DENIED'}, {status:403});
 }
 if (response.status === 403 && receipt.error === 'COMPANY_DATA_WRITES_DISABLED') {
  return Response.json({success:false,error:'WRITES_NOT_ENABLED'}, {status:403});
 }
 if (receipt.error === 'CHANNEL_NOT_READY') {
  return response.status === 409 && receipt.company === company
   ? Response.json({success:false,error:'CHANNEL_NOT_READY'}, {status:409}) : review();
 }
 if (receipt.error === 'NATIVE_REPLY_UNAVAILABLE') {
  return (response.status === 403 || response.status === 503) && receipt.company === undefined
   ? Response.json({success:false,error:'NATIVE_REPLY_UNAVAILABLE'}, {status:response.status}) : review();
 }
 if (!response.ok && isDefiniteSendRejection(receipt.error)) {
  return Response.json({success:false,error:receipt.error}, {status:response.status});
 }
 return review();
}

/** Route shared composer requests only through the company-authorized endpoint. */
export function createCompanyDeliveryFetch(transport:typeof fetch=fetch,company:IsolatedCompanyId='thawabet'):typeof fetch {
 if(!isIsolatedCompanyId(company))throw Error('Unsupported agency messaging request');
 return async(input,init)=>{
 // This is a translation port for relative shared-composer calls, never a URL proxy.
 if(typeof input!=='string'||!input.startsWith('/api/')||input.startsWith('//'))throw Error('Unsupported agency messaging request');
 const url=new URL(input,'https://company.invalid'),method=(init?.method||'GET').toUpperCase();let action:string;const query=new URLSearchParams();
 if(url.origin!=='https://company.invalid'||url.hash||[...url.searchParams.keys()].some(key=>url.searchParams.getAll(key).length!==1))throw Error('Unsupported agency messaging request');
 if(url.pathname==='/api/whatsapp-official/send'){
  if(method!=='POST'||url.search||typeof init?.body!=='string')throw Error('Unsupported agency messaging request');
  let data:Record<string,unknown>;try{data=JSON.parse(init.body);}catch{throw Error('Invalid agency message');}
  if(!data||Array.isArray(data)||Object.keys(data).sort().join(',')!=='conversation_id,message_text,request_id'||!uuid.test(String(data.conversation_id))||!uuid.test(String(data.request_id))||typeof data.message_text!=='string'||!data.message_text.trim()||data.message_text.length>1900)throw Error('Invalid agency message');
  const response=await transport(`/api/companies/${company}/send?channel=messenger`,{...init,body:JSON.stringify({conversationId:data.conversation_id,body:data.message_text,requestId:data.request_id})});
  return companyReplyResponse(response,company,'messenger');
 }
 if(url.pathname==='/api/live-chat/capabilities'){
  if(method!=='GET'||[...url.searchParams.keys()].some(key=>key!=='conversation'))throw Error('Unsupported agency messaging request');
  action='capabilities';const id=url.searchParams.get('conversation')||'';if(!uuid.test(id))throw Error('Invalid agency conversation');query.set('conversation',id);
 }
 else if(url.pathname==='/api/whatsapp-official/media'){
  if(method!=='POST'||[...url.searchParams.keys()].some(key=>key!=='conversation_id')||!uuid.test(url.searchParams.get('conversation_id')||''))throw Error('Unsupported agency messaging request');
  action='upload';query.set('conversation',url.searchParams.get('conversation_id')!);
 }
 else if(url.pathname==='/api/whatsapp-official/agent'){if(method!=='POST'||url.search)throw Error('Unsupported agency messaging request');action='attachment';}else throw Error('Unsupported agency messaging request');
 query.set('action',action);const response=await transport(`/api/companies/${company}/messaging?${query}`,init);
 if(action!=='capabilities')return response;
 if(!response.ok){
  const error=await response.clone().json().catch(()=>null);
  if([409,503].includes(response.status)&&(error?.code==='TEMPLATE_REQUIRED'||error?.error==='TEMPLATE_REQUIRED'))return Response.json({permissions:{attachments:false},attachmentReason:'RESPONSE_WINDOW_CLOSED',aiMedia:false},{headers:{'Cache-Control':'private, no-store'}});
  if(response.status===409&&error?.error==='CHANNEL_NOT_READY')return Response.json({permissions:{attachments:false},attachmentReason:'CHANNEL_NOT_ENABLED',aiMedia:false});
  return response;
 }
 const value=await response.json();
 if(typeof value.composerMediaEnabled!=='boolean')return Response.json({error:'INVALID_CAPABILITIES'},{status:503});
 return Response.json({...value,permissions:{attachments:value.composerMediaEnabled},aiMedia:value.aiMediaEnabled===true},{headers:{'Cache-Control':'private, no-store'}});
};
}
