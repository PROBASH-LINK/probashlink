import 'server-only';
import {AccessError} from '@/lib/security/access';
import type {CompanyId} from './catalog';
export function requireCompanyWorkspaces(){
 const readOnlyPreview=process.env.NODE_ENV==='development'&&process.env.APP_ENV==='isolated';
 if(!readOnlyPreview&&process.env.COMPANY_WORKSPACES_ENABLED!=='true')throw new AccessError(503,'COMPANY_SETUP_PENDING');
}

// Legacy routes close as soon as this company has any split channel or business configuration.
export function requireLegacyWebsiteChannel(company:CompanyId,env:NodeJS.ProcessEnv=process.env){
 if(company==='alislah')return;
 const prefix=company.toUpperCase()+'_';
 const destinationSettings=['WORKSPACE_DATA_MODE','DATA_URL','DATA_PUBLIC_KEY','DATA_SERVICE_ROLE_KEY','DATA_WRITES_ENABLED','WEBSITE_INTAKE_MODE'];
 if(destinationSettings.some(setting=>env[prefix+setting]!==undefined))throw new AccessError(503,'COMPANY_WEBSITE_CHANNEL_NOT_CONFIGURED');
}
