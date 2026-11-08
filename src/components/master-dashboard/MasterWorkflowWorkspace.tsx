'use client';

import {CompanyAdminLanguageProvider} from '@/components/company-admin/CompanyAdminPreferences';
import FreshWorkflowWorkspace from '@/components/passports/FreshWorkflowWorkspace';
import {useMasterLanguage} from './MasterDashboardPreferences';

/** Preserve the published workflow, using its new owning dashboard's language. */
export default function MasterWorkflowWorkspace(){
 const preference=useMasterLanguage();
 return <CompanyAdminLanguageProvider value={preference}><FreshWorkflowWorkspace/></CompanyAdminLanguageProvider>;
}
