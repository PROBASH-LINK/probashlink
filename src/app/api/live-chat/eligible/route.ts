import {accessFailure} from '@/lib/security/access';
import {workspace} from '@/lib/live-chat/server';
import {privateHeaders} from '@/lib/security/http';
export const dynamic='force-dynamic';
export async function GET(request:Request){try{return Response.json(await workspace(request,'eligible',{}),{headers:privateHeaders});}catch(error){return accessFailure(error);}}
