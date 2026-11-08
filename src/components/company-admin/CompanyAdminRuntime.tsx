'use client';
import {createContext,useContext,type ReactNode} from 'react';
import type {CompanyId} from '@/lib/companies/catalog';
import type {ManagementProfile,NavigationCounts} from '@/components/command-center/ManagementNavigation';

type CompanyAdminRuntime={company:CompanyId;profile:ManagementProfile;counts:NavigationCounts};
const Runtime=createContext<CompanyAdminRuntime|null>(null);
/** UI context is supplied only after the existing workspace verifies the actor. APIs retain their own authorization. */
export function CompanyAdminRuntimeProvider({value,children}:{value:CompanyAdminRuntime;children:ReactNode}){
 return <Runtime.Provider value={value}>{children}</Runtime.Provider>;
}
export const useCompanyAdminRuntime=()=>useContext(Runtime);
