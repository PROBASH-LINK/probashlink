import 'server-only';
import {AccessError} from '@/lib/security/access';
import {workspace} from './server';

/** Uses the existing server-side inbox scope, independently of send/media policy. */
export async function requireConversationRead(request:Request,id:string){
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))throw new AccessError(400,'INVALID_CONVERSATION');
 const inbox=await workspace(request,'list',{id});
 const conversation=Array.isArray(inbox?.rows)?inbox.rows.find((row:{id:string})=>row.id===id):null;
 if(!conversation)throw new AccessError(403,'RESOURCE_ACCESS_DENIED');
 return conversation as {id:string;phone_number:string;assigned_staff:string|null};
}
