import {AccessError,accessFailure} from '@/lib/security/access';
import {privateHeaders} from '@/lib/security/http';
import {authConfiguration} from '@/lib/security/auth-config';
import {ownerPilotOrigin} from '@/lib/security/owner-pilot';
import {workspaceReadOrigin} from '@/lib/security/workspace-origin';
import {createServerSupabase} from '@/utils/supabase/server';

export const dynamic='force-dynamic';

export async function GET(request:Request) {
  try {
    if (process.env.PROBASHLINK_DATABASE_MODE !== 'central' || process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED !== 'true') {
      throw new AccessError(404,'INQUIRY_UNAVAILABLE');
    }
    if (!workspaceReadOrigin(request,process.env.APP_ORIGIN)) throw new AccessError(403,'INVALID_ORIGIN');
    const q = new URL(request.url).searchParams, company = q.get('company'), id = q.get('id');
    if (q.size !== 2 || !company || !id || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(company) ||
        !/^[1-9]\d{0,18}$/.test(id) || BigInt(id)>9223372036854775807n) throw new AccessError(400,'INVALID_INQUIRY');
    const config = await authConfiguration();
    if (config.preview || config.url !== ownerPilotOrigin) throw new AccessError(503,'CENTRAL_AUTH_NOT_CONFIGURED');
    const db = await createServerSupabase(), identity = await db.auth.getUser();
    if (identity.error || !identity.data.user) throw new AccessError(401,'SIGN_IN_REQUIRED');
    const {data,error} = await db.rpc('app_marketplace_inquiry_documents',{p_agency:company,p_id:id});
    if (error) throw new AccessError(error.code==='42501'?403:503,error.code==='42501'?'ASSIGNED_STAFF_REQUIRED':'DOCUMENTS_UNAVAILABLE');
    if (data?.agency !== company || data.inquiry !== id || typeof data.more !== 'boolean' ||
        !Array.isArray(data.documents) || data.documents.length>50) throw new AccessError(503,'DOCUMENTS_UNAVAILABLE');
    const documents=data.documents.map((row:{filename?:unknown;receivedAt?:unknown}|null)=>{
      if (!row || (row.filename!==null && (typeof row.filename!=='string' || row.filename.length>320 ||
          /[\\/\p{Cc}]/u.test(row.filename))) || typeof row.receivedAt!=='string' || !Number.isFinite(Date.parse(row.receivedAt))) {
        throw new AccessError(503,'DOCUMENTS_UNAVAILABLE');
      }
      return {filename:row.filename,receivedAt:row.receivedAt};
    });
    return Response.json({agency:company,inquiry:id,documents,more:data.more},{headers:privateHeaders});
  } catch(error) {return accessFailure(error);}
}
