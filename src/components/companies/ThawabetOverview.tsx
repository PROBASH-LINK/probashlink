'use client';
import {useWorkspaceCompany} from './CompanyRuntime';
import CommandCenter,{type DashboardAdapter} from '@/components/command-center/CommandCenter';
import {thawabetDashboardSnapshot,thawabetDashboardHref} from '@/lib/companies/dashboard-adapter';
const adapter:DashboardAdapter={endpoint:'/api/companies/thawabet/report',parse:thawabetDashboardSnapshot,href:thawabetDashboardHref,role:'Admin',connectionEvent:'thawabet-data-state'};
export default function ThawabetOverview({role='Admin',companyAdmin=false}:{role?:'Staff'|'HR'|'Admin';companyAdmin?:boolean}){const company=useWorkspaceCompany();return <CommandCenter companyAdmin={companyAdmin} company={company} workspace={{...adapter,endpoint:`/api/companies/${company}/report`,parse:value=>thawabetDashboardSnapshot(value,company),href:value=>thawabetDashboardHref(value,company),connectionEvent:`${company}-data-state`,role}}/>;}
