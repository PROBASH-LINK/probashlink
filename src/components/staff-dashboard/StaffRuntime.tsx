'use client';
import {createContext,useContext,type ReactNode} from 'react';
import {useStaffLanguage,type StaffLanguage} from './StaffPreferences';
import type {CompanyId} from '@/lib/companies/catalog';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';
export type StaffRuntimeValue={company:CompanyId;profile:ManagementProfile};
const Runtime=createContext<StaffRuntimeValue|null>(null);
/** Presentation receives the verified caller; every existing API still enforces access. */
export function StaffRuntimeProvider({value,children}:{value:StaffRuntimeValue;children:ReactNode}){
 return <Runtime.Provider value={value}>{children}</Runtime.Provider>;
}
export const useStaffRuntime=()=>useContext(Runtime);

/** Reuse the Staff preference wherever a feature also serves other roles. */
export function useStaffPageLanguage(fallback:StaffLanguage):StaffLanguage {
 const runtime=useStaffRuntime();
 const {language}=useStaffLanguage();
 return runtime?.profile.role==='Staff'?language:fallback;
}
