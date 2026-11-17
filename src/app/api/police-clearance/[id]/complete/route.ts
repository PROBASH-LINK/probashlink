import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {policeId} from '@/lib/police-clearance/server';
import {submitPoliceDocument} from '@/lib/police-clearance/documents';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{const c=await submitPoliceDocument(request,{jobId:policeId((await params).id),complete:true});return Response.json({row:c.payment},{headers:privateHeaders});}catch(e){return accessFailure(e);}}
