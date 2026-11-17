import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {policeId} from '@/lib/police-clearance/server';
import {policeCaseActor,policeDocuments,submitPoliceDocument} from '@/lib/police-clearance/documents';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){try{const a=await policeCaseActor(request);return Response.json(await policeDocuments(a.supabase,{jobId:policeId((await params).id)}),{headers:privateHeaders});}catch(e){return accessFailure(e);}}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){try{return Response.json(await submitPoliceDocument(request,{jobId:policeId((await params).id)}),{headers:privateHeaders});}catch(e){return accessFailure(e);}}
