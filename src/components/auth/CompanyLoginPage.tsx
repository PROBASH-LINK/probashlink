import {headers} from 'next/headers';
import type {Metadata} from 'next';
import {aymanMetadata} from '@/lib/companies/ayman-branding';
import {mahmudaMetadata} from '@/lib/companies/mahmuda-branding';
import {CompanyVerifiedLogin} from './VerifiedLogin';
import EnterpriseDisplay from '@/components/enterprise-ui/EnterpriseDisplay';

export type LoginPageProps={searchParams:Promise<{company?:string|string[]}>};
async function loginBrand({searchParams}:LoginPageProps):Promise<'probashlink'|'mahmuda'|'ayman'|undefined>{
 const [requestHeaders,query]=await Promise.all([headers(),searchParams]);
 const host=(requestHeaders.get('host')??'').toLowerCase().split(':')[0].replace(/^www\./,'');
 if(host==='probashlink.com')return 'probashlink';
 // This hint changes the logo only, never the account or authorization scope.
 if(host==='flyayman.com'||query.company==='ayman')return 'ayman';
 return host==='mahmudaglobal.com'||query.company==='mahmuda'?'mahmuda':undefined;
}
export async function loginMetadata(props:LoginPageProps,fallback:Metadata):Promise<Metadata>{
 const brand=await loginBrand(props);
 if(brand==='probashlink')return {...fallback,title:{absolute:'Sign in · PROBASHLINK'},description:'Sign in to your approved agency workspace.',robots:{index:false,follow:false},openGraph:{title:'PROBASHLINK',description:'Secure agency workspace sign-in.',siteName:'PROBASHLINK',images:[]},twitter:{title:'PROBASHLINK',description:'Secure agency workspace sign-in.',images:[]}};
 if(brand==='ayman')return {...aymanMetadata('Sign in · AYMAN TOURS & TRAVELS'),description:'Sign in to your AYMAN agency workspace.',robots:{index:false,follow:false}};
 return brand==='mahmuda'?{...mahmudaMetadata('Sign in · Mahmuda Global'),description:'Sign in to your Mahmuda Global agency workspace.',robots:{index:false,follow:false}}:fallback;
}
export default async function CompanyLoginPage(props:LoginPageProps){
 return <EnterpriseDisplay><CompanyVerifiedLogin companyBrand={await loginBrand(props)}/></EnterpriseDisplay>;
}
