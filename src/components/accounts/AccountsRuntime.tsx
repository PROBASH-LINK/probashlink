'use client';
import {createContext,useContext,type ReactNode} from 'react';
import type {CompanyId} from '@/lib/companies/catalog';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';

export type AccountsRuntimeValue={company:CompanyId;profile:ManagementProfile};
const Runtime=createContext<AccountsRuntimeValue|null>(null);

/** Presentation context from the verified workspace; it never grants a permission. */
export function AccountsRuntimeProvider({value,children}:{value:AccountsRuntimeValue;children:ReactNode}){
 return <Runtime.Provider value={value}>{children}</Runtime.Provider>;
}
export const useAccountsRuntime=()=>useContext(Runtime);
