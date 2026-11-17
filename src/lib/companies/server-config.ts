import 'server-only';
import {AccessError} from '@/lib/security/access';
export function requireCompanyWorkspaces(){
 const readOnlyPreview=process.env.NODE_ENV==='development'&&process.env.APP_ENV==='isolated';
 if(!readOnlyPreview&&process.env.COMPANY_WORKSPACES_ENABLED!=='true')throw new AccessError(503,'COMPANY_SETUP_PENDING');
}
