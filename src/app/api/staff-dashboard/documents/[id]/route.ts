import { accessFailure, AccessError } from '@/lib/security/access';
import { privateHeaders, readBody } from '@/lib/security/http';
import { legacyDocumentDependencies } from '@/lib/documents/legacy-server';
import { LegacyDocumentError } from '@/lib/documents/legacy-handler';
import { legacyDocumentMaxBytes, validLegacyName, validLegacySignedUrl } from '@/lib/documents/legacy-reference';
import { requireStaffAuthority } from '@/lib/staff-dashboard/server';
import { denied, invalid, positiveId, queryKeys, staffRpcError, staffScope, unavailable } from '@/lib/staff-dashboard/data';
import { staffRequest } from '@/lib/staff-dashboard/data-http';

export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
  try {
    const query=staffRequest(request);
    queryKeys(query,['role','agency']);
    const {role,agency}=staffScope(query.get('role'),query.get('agency'));
    const {id}=await params;
    if(!positiveId(id))return invalid();
    if(role!=='operations_staff')return denied();
    async function proof() {
      const {client,authority}=await requireStaffAuthority(role,agency,'document.view');
      const {data,error}=await client.rpc('s15_staff_document',{p_role:role,p_agency:agency,p_id:id});
      if(error)return staffRpcError(error.code,error.message);
      if(!data||authority.agencyId!==agency||authority.role!==role||authority.platformMaster||data.userId!==authority.userId||
        data.role!==role||data.agencyId!==agency||data.id!==id||data.kind!=='passport-scan'||data.bucket!=='tickets'||!validLegacyName(data.name))return denied();
      const actor=await legacyDocumentDependencies.authenticate(request);
      if(actor.user.id!==authority.userId)return denied();
      const ref={bucket:'tickets' as const,name:data.name as string};
      await legacyDocumentDependencies.authorize(actor,ref);
      return {userId:authority.userId,ref};
    }
    const before=await proof();
    const link=await legacyDocumentDependencies.signedUrl(before.ref);
    if(!validLegacySignedUrl(link,before.ref))return unavailable();
    const file=await fetch(link,{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)])});
    if(!file.ok||!file.body)return unavailable();
    const bytes=await readBody(file,legacyDocumentMaxBytes);
    if(bytes.length<8)return unavailable();
    const format=await legacyDocumentDependencies.inspect(bytes);
    if(!['image/jpeg','image/png','application/pdf'].includes(format.mime))return unavailable();
    const after=await proof();
    if(after.userId!==before.userId||after.ref.name!==before.ref.name)return denied();
    return new Response(bytes,{headers:{...privateHeaders,'Content-Type':format.mime,'Content-Length':String(bytes.length),
      'Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin'}});
  } catch(error) {
    return accessFailure(error instanceof LegacyDocumentError?new AccessError(error.status,'STAFF_DOCUMENT_UNAVAILABLE'):error);
  }
}
