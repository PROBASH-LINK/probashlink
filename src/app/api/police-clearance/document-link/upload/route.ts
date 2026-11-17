import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {submitPoliceDocument} from '@/lib/police-clearance/documents';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{return Response.json(await submitPoliceDocument(request,{publicLink:true}),{headers:privateHeaders});}catch(e){return accessFailure(e);}}
