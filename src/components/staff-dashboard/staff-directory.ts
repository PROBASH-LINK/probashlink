// Client reads/writes for the Staff roster and private 1:1 staff threads of one company.
// Live: /api/companies/{company}/read-model (view=staff-roster | direct) and /api/companies/{company}/direct.
// Mock (local dev only): the customer-chat mock proxy keeps an in-memory roster and threads.
import type {CompanyId} from '@/lib/companies/catalog';

export type StaffPeer={user_id:string;name:string;username:string|null;role:string;unread:number;
  last_message:{sequence_id:number;body:string;created_at:string;mine:boolean}|null};
export type DirectMedia={mime:string;size:number;name?:string|null;duration?:number|null};
export type DirectLocation={latitude:number|string;longitude:number|string;name?:string|null};
export type DirectMessage={sequence_id:number;id:string;sender_user_id:string;sender_name:string;body:string|null;created_at:string;
  kind?:'text'|'image'|'document'|'audio'|'location'|null;media?:DirectMedia|null;location?:DirectLocation|null};
export type DirectThread={user_id:string;peer:{user_id:string;name:string;role:string};rows:DirectMessage[];unread:number};

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mockEndpoint='/api/customer-chat/mahmuda/mock';

async function readJson(response:Response,company:CompanyId){
  if(!response.ok)throw Error(response.status===403?'ACCESS_DENIED':'UNAVAILABLE');
  const data=await response.json();
  if(data?.company!==company)throw Error('COMPANY_MISMATCH');
  return data;
}

export function createStaffDirectory(company:CompanyId,mock:boolean){
  const read=(query:Record<string,string>,signal?:AbortSignal)=>fetch(mock
    ? mockEndpoint+'?'+new URLSearchParams(query)
    : `/api/companies/${company}/read-model?`+new URLSearchParams(query),{cache:'no-store',signal});
  const write=(action:string,body:Record<string,unknown>)=>fetch(mock
    ? mockEndpoint+'?action='+action
    : `/api/companies/${company}/direct`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  return {
    async roster(signal?:AbortSignal):Promise<{user_id:string;rows:StaffPeer[]}>{
      const data=await readJson(await read(mock?{action:'staff'}:{view:'staff-roster'},signal),company);
      if(!Array.isArray(data.rows)||typeof data.user_id!=='string')throw Error('INVALID_ROSTER');
      return {user_id:data.user_id,rows:data.rows.filter((row:StaffPeer)=>typeof row?.user_id==='string'&&typeof row.name==='string')};
    },
    async thread(peer:string,before?:number,signal?:AbortSignal):Promise<DirectThread>{
      if(!uuid.test(peer))throw Error('INVALID_PEER');
      const query:Record<string,string>=mock?{action:'direct',peer}:{view:'direct',peer};
      if(before!==undefined)query.before=String(before);
      const data=await readJson(await read(query,signal),company);
      if(!Array.isArray(data.rows)||data.peer?.user_id!==peer||typeof data.user_id!=='string')throw Error('INVALID_THREAD');
      return data as DirectThread;
    },
    async send(peer:string,body:string,requestId:string):Promise<DirectMessage>{
      const data=await readJson(await write(mock?'direct-send':'send',{action:'send',peer,body,requestId}),company);
      if(!data.message?.id)throw Error('SAVE_NOT_CONFIRMED');
      return data.message as DirectMessage;
    },
    async markRead(peer:string,messageId:string):Promise<void>{
      await readJson(await write(mock?'direct-read':'read',{action:'read',peer,messageId}),company);
    },
    async sendLocation(peer:string,location:{latitude:number;longitude:number;name?:string},requestId:string):Promise<DirectMessage>{
      const data=await readJson(await write(mock?'direct-location':'send_location',{action:'send_location',peer,requestId,...location}),company);
      if(!data.message?.id)throw Error('SAVE_NOT_CONFIRMED');
      return data.message as DirectMessage;
    },
    async sendMedia(peer:string,kind:'image'|'document'|'audio',file:File,requestId:string,caption?:string,durationSeconds?:number):Promise<DirectMessage>{
      const form=new FormData();
      form.set('peer',peer);form.set('requestId',requestId);form.set('kind',kind);form.set('file',file,file.name);
      if(caption)form.set('caption',caption);
      if(durationSeconds)form.set('duration',String(durationSeconds));
      const response=await fetch(mock?mockEndpoint+'?action=direct-media':`/api/companies/${company}/direct`,{method:'POST',body:form});
      const data=await readJson(response,company);
      if(!data.message?.id)throw Error('SAVE_NOT_CONFIRMED');
      return data.message as DirectMessage;
    },
    /** Short-lived URL for an attachment of a 1:1 message; the gateway confirms the viewer is a party to it. */
    async fileUrl(messageId:string,signal?:AbortSignal):Promise<string>{
      if(!uuid.test(messageId))throw Error('INVALID_MESSAGE');
      if(mock)return mockEndpoint+'?action=direct-file&id='+encodeURIComponent(messageId);
      const data=await readJson(await read({view:'direct-file',id:messageId},signal),company);
      if(typeof data.url!=='string'||!/^https:\/\//.test(data.url))throw Error('FILE_UNAVAILABLE');
      return data.url;
    },
  };
}
export type StaffDirectory=ReturnType<typeof createStaffDirectory>;
