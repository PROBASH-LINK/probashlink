'use client';
import {useEffect} from 'react';
import dynamic from 'next/dynamic';
import PaidServicesWorkspace from '@/components/paid-services/PaidServicesWorkspace';
import {useFinanceLanguage} from '@/lib/company-finance/language';
import {useCompanyAdminLanguage} from '@/components/company-admin/CompanyAdminPreferences';
import {hasCompanyFinance,type CompanyId} from '@/lib/companies/catalog';
import type {FinanceSnapshot as MahmudaSnapshot} from '@/components/mahmuda-finance/types';
import type {FinanceSnapshot as AymanSnapshot} from '@/components/ayman-finance/types';
const Mahmuda=dynamic(()=>import('@/components/mahmuda-finance/MahmudaFinanceWorkspace'));
const Ayman=dynamic(()=>import('@/components/ayman-finance/AymanFinanceWorkspace'));
function fixture(company:'mahmuda'|'ayman') {return {context:{company,role:'owner',isMaster:true,userId:'sample',enabled:false},passports:[{id:1,name:'Sample Customer',passportNo:'SAMPLE001',staffName:'Sample Staff',staffId:1,baseAmount:350000,basePaid:50000,baseDue:300000,revision:0,cancelledAt:null,stampedAt:null,deliveredAt:null,enteredBy:null,canOperate:true,policyVersion:'sample'}],legacyPassports:[],services:[],milestones:[],settlements:[],policyCatalogue:[{version:'sample',active:true,terms:{medicalFee:15000,takamulNormalFee:25000,takamulPremiumFee:45000,trainingFee:5000,manpowerFee:7356}}]};}
/** Same service-card styling; company-specific policy, merchant and accounting commands stay intact. */
export default function CompanyPaidServices({company,preview=false}:{company:CompanyId;preview?:boolean}){const {language,t}=useFinanceLanguage(),{language:companyLanguage,setLanguage}=useCompanyAdminLanguage();useEffect(()=>{if(companyLanguage!==language)setLanguage(language==='en'?'en':'bn');},[language,companyLanguage,setLanguage]);if(hasCompanyFinance(company)){const props={masterView:true,initialTab:'services' as const,servicesOnly:true,initialPassportId:preview?'1':''};return <><p>{t('কোম্পানির নিজস্ব চুক্তি ও সংরক্ষিত রেট অনুযায়ী সেবা।','Services use this company’s own contracts and stored rates.')}</p>{company==='mahmuda'?<Mahmuda {...props} previewData={preview?fixture(company) as unknown as MahmudaSnapshot:undefined}/>:<Ayman {...props} previewData={preview?fixture(company) as unknown as AymanSnapshot:undefined}/>}</>;}return <PaidServicesWorkspace company={company} preview={preview} previewRole="Admin" compactLayout/>;}
