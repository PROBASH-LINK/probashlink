'use client';
import {useMemo} from 'react';
import {useWorkspaceCompany} from './CompanyRuntime';
import {companyLabels,type IsolatedCompanyId} from '@/lib/companies/catalog';
import DebtSavings,{type DebtWorkspace} from '@/components/finance-center/DebtSavings';
import {createCompanyReaders} from '@/lib/companies/preview-reader';
function companyDebtAdapter(company:IsolatedCompanyId){const {readCompanyRows,readCompanyWorkRows}=createCompanyReaders(company);
const thawabetDebtAdapter:DebtWorkspace={readOnly:true,companyName:companyLabels[company],reader:{readOnly:true,company,name:companyLabels[company],load:resource=>resource==='passport_list'?readCompanyWorkRows():readCompanyRows('deposit_money')},load:async page=>{
 const response=await fetch(`/api/companies/${company}/read-model?view=debt&page=${page}`,{cache:'no-store'});
 if(!response.ok)throw Error('Could not load debt records.');const data=await response.json();
 if(data.company!==company||typeof data.configured!=='boolean'||!Array.isArray(data.payments)||!Number.isSafeInteger(data.count)||(data.configured&&!data.summary))throw Error('Could not verify debt records.');return data;
}};
return thawabetDebtAdapter;}
export const thawabetDebtAdapter=companyDebtAdapter('thawabet');
export default function ThawabetSavings(){const company=useWorkspaceCompany();const adapter=useMemo(()=>companyDebtAdapter(company),[company]);return <DebtSavings workspace={adapter}/>;}
