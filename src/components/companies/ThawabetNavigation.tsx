'use client';
import {useWorkspaceCompany} from './CompanyRuntime';
import ManagementNavigation,{type NavigationAdapter,type ManagementProfile,type NavigationCounts} from '@/components/command-center/ManagementNavigation';
import {activeModule,moduleHref,navigationGroups,visibleModules} from './thawabet-navigation';
export type {ManagementProfile,NavigationCounts};
const adapter:NavigationAdapter={key:'thawabet',queryKey:'module',activeModule,moduleHref,navigationGroups,visibleModules};
export default function ThawabetNavigation(props:{currentUser:ManagementProfile;closeSidebar:()=>void;compact?:boolean;counts?:NavigationCounts}){const company=useWorkspaceCompany();return <ManagementNavigation {...props} workspace={{...adapter,key:company,moduleHref:suffix=>moduleHref(suffix,company),visibleModules:profile=>visibleModules(profile,company)}}/>;}
