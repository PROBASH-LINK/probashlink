import {accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {submitPoliceProof} from '@/lib/police-clearance/server';
export const runtime='nodejs';export const dynamic='force-dynamic';
export async function POST(request:Request){try{return Response.json({payment:await submitPoliceProof(request)},{headers:privateHeaders});}catch(e){return accessFailure(e);}}
