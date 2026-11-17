import 'server-only';
import {AccessError} from '@/lib/security/access';
import {isIsolatedCompanyId,type IsolatedCompanyId} from './catalog';
export function requestCompany(request:Request):IsolatedCompanyId {
 const match=new URL(request.url).pathname.match(/^\/api\/(?:companies|admin\/ai)\/([^/]+)\//);
 if(!match||!isIsolatedCompanyId(match[1]))throw new AccessError(404,'COMPANY_NOT_FOUND');
 return match[1];
}
