'use client';
import {createContext,useContext,type ReactNode} from 'react';
import type {IsolatedCompanyId} from '@/lib/companies/catalog';
const CompanyContext=createContext<IsolatedCompanyId>('thawabet');
/** A render-local company binding. Never use a mutable global selected company. */
export function CompanyRuntime({company,children}:{company:IsolatedCompanyId;children:ReactNode}){return <CompanyContext.Provider value={company}>{children}</CompanyContext.Provider>;}
export function useWorkspaceCompany(){return useContext(CompanyContext);}
