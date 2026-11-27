'use client';
import {useCompanyAdminRuntime} from './CompanyAdminRuntime';
import {useAccountsRuntime} from '@/components/accounts/AccountsRuntime';
import {useOperationsRuntime} from '@/components/it-operations/OperationsRuntime';
import {useStaffRuntime} from '@/components/staff-dashboard/StaffRuntime';
import {operationsWorkspaceSelected} from '@/components/it-operations/navigation';
import {usePathname,useSearchParams} from 'next/navigation';

// Keep data loaders eager so selected data and presentation can load together.
import CommandCenter from '@/components/command-center/CommandCenter';
import AccountsHome from '@/components/accounts/AccountsHome';
import OperationsHome from '@/components/it-operations/OperationsHome';
import StaffHome from '@/components/staff-dashboard/StaffHome';

/** Each presentation requires its verified workspace context. */
export default function CompanyAdminHome(){
 const runtime=useCompanyAdminRuntime();
 const accounts=useAccountsRuntime();
 const staff=useStaffRuntime();
 const operations=useOperationsRuntime(),pathname=usePathname(),params=useSearchParams();
 if(operations&&(operations.profile.role==='Operations'||operationsWorkspaceSelected(operations.company,operations.profile.role,pathname,params)))return <OperationsHome/>;
 if(accounts?.profile.role==='HR')return <AccountsHome hrHome/>;
 if(staff?.profile.role==='Staff')return <StaffHome/>;
 return runtime?.profile.role==='Admin'
  ? <CommandCenter companyAdmin company={runtime.company} role="Admin"/>
  : <CommandCenter/>;
}
