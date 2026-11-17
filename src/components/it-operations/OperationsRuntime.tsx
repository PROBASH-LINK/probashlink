'use client';
import {createContext,useContext,type ReactNode} from 'react';
import type {CompanyId} from '@/lib/companies/catalog';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';

export type OperationsRuntimeValue={company:CompanyId;profile:ManagementProfile};
const Runtime=createContext<OperationsRuntimeValue|null>(null);
/** Verified caller context selects presentation; existing APIs retain authorization. */
export function OperationsRuntimeProvider({value,children}:{value:OperationsRuntimeValue;children:ReactNode}){
 return <Runtime.Provider value={value}>{children}</Runtime.Provider>;
}
export const useOperationsRuntime=()=>useContext(Runtime);
