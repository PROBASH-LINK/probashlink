import 'server-only';
import {AccessError} from '@/lib/security/access';
import {businessProject,companyProjectRefs} from './business-project';

type IntakeCompany='mahmuda'|'ayman';
export function websiteIntakeDestination(company:IntakeCompany,env:NodeJS.ProcessEnv=process.env) {
  const prefix=company.toUpperCase();
  const mode=env[prefix+'_WEBSITE_INTAKE_MODE'];
  if(mode===undefined)return null;
  const unavailable=()=>new AccessError(503,'COMPANY_WEBSITE_INTAKE_NOT_CONFIGURED');
  if(mode!=='destination')throw unavailable();
  let config;
  try{config=businessProject(company,true,env);}catch{throw unavailable();}
  const service=env[prefix+'_DATA_SERVICE_ROLE_KEY'];
  if(!service||!/^sb_secret_[A-Za-z0-9_-]{20,}$/.test(service)||service===env.SUPABASE_SERVICE_ROLE_KEY||
    Object.keys(companyProjectRefs).some(co=>co!==company&&env[co.toUpperCase()+'_DATA_SERVICE_ROLE_KEY']===service))throw unavailable();
  return {url:config.url+'/rest/v1/rpc/company_owned_website_intake',key:service,ref:companyProjectRefs[company]};
}
