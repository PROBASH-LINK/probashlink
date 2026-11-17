import {getKsaDocument, postKsaDocument} from '@/lib/alislah-ksa-work/private-proof-server';

export const dynamic='force-dynamic';
export const runtime='nodejs';
export const maxDuration=60;
export const GET=(request:Request)=>getKsaDocument(request,'payment');
export const POST=(request:Request)=>postKsaDocument(request,'payment');
