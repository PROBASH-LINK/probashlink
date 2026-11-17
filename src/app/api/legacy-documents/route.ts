import {legacyGet,legacyPost} from '@/lib/documents/legacy-handler';
import {legacyDocumentDependencies} from '@/lib/documents/legacy-server';
export const dynamic='force-dynamic';
export const maxDuration=60;
export const GET=(request:Request)=>legacyGet(request,legacyDocumentDependencies);
export const POST=(request:Request)=>legacyPost(request,legacyDocumentDependencies);
