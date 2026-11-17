'use client';
import {createContext,useContext,useState,type ReactNode} from 'react';
const Scope=createContext<string|null>(null);
/** Fresh on authenticated shell remount; never persisted in browser storage. */
export function DashboardScope({identity,children}:{identity:string;children:ReactNode}){
 const [session]=useState(()=>crypto.randomUUID());
 return <Scope.Provider value={`${session}:${identity}`}>{children}</Scope.Provider>;
}
export const useDashboardScope=()=>useContext(Scope);
