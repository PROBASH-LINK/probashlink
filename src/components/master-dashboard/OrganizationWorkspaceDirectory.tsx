import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {ArrowUpRight,Building2} from 'lucide-react';
import GrandMasterDashboard from '@/components/master-dashboard/GrandMasterDashboard';
import MasterDashboard from './MasterDashboard';
import {requireMasterOwner} from '@/lib/security/master-owner';
import {isConfiguredGrandMaster} from '@/lib/security/grand-master';
import AccessUnavailable from '@/components/auth/AccessUnavailable';
import {operationsHref} from '@/components/it-operations/navigation';
import {AccessError} from '@/lib/security/access';
import {requireGrandMasterOwner} from '@/lib/security/grand-master';
import {requireKsaWorkspace} from '@/lib/security/ksa-workspace';
import {requireManagementWorkspace} from '@/lib/security/management-workspace';
import {availableSpecialistDesks,canOpenManagementPath,specialistDesks} from '@/lib/security/management-access';
import {companyLabels,isIsolatedCompanyId} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import {canOpenCompanySection} from '@/lib/companies/module-access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {myMarketplaceAgencies} from '@/lib/companies/marketplace-membership';
import {centralCommunicationEnabled} from '@/lib/lead-routing/communication-mode';
import s from '@/components/master-dashboard/grand-master-dashboard.module.css';


type Destination={bn:string;en:string;href:string};
const management='/management/dashboard';
const profileLabels={Admin:['প্রতিষ্ঠান পরিচালনা','Organization administration'],HR:['মানবসম্পদ','Human resources'],Staff:['স্টাফ ওয়ার্কস্পেস','Staff workspace'],Operations:['অপারেশনস','Operations']} as const;
const modules=[
 ['leads','/whatsapp-chat','গ্রাহক ইনবক্স','Customer inbox'],
 ['followups','/follow-ups','ফলো-আপ','Follow-ups'],
 ['staff','/staff-list','স্টাফ ডিরেক্টরি','Staff directory'],
 ['passports','/passports','পাসপোর্ট রেজিস্টার','Passport register'],
 ['workflow','/passports/workflow','নিয়োগ ও প্রসেসিং','Recruitment & processing'],
 ['receipts','/money-receipt','পেমেন্ট ও রসিদ','Payments & receipts'],
 ['reports','/reports','রিপোর্ট','Reports'],
 ['tools','/tools','ডকুমেন্ট টুলস','Document tools'],
] as const;

export async function renderWorkspaceDirectory(level:'founder'|'master', searchParams:PageProps<'/grand-master/workspaces'>['searchParams']){
 const isFounder=level==='founder';
 const path=isFounder?'/grand-master/workspaces':'/admin/workspaces';
 let supervisor;
 try{supervisor=isFounder?await requireGrandMasterOwner():await requireMasterOwner();}
 catch(error){
  if(error instanceof AccessError&&(error.status===401||error.code==='ORGANIZATION_REQUIRED'))redirect(isFounder?'/login?workspace=grand-master':'/login?next=/admin/workspaces');
  if(error instanceof AccessError&&error.status===403)notFound();
  if(error instanceof AccessError&&error.status===503)return <AccessUnavailable/>;
  throw error;
 }
 const query=await searchParams;
 const lang=query.lang==='bn'?'bn':'en';
 const label=(bn:string,en:string)=>lang==='bn'?bn:en;
 const memberships=centralCommunicationEnabled()?await myMarketplaceAgencies(supervisor.supabase).catch(()=>null):[];
 const organizations=new Map<string,string>(Object.entries(companyLabels));
 for(const membership of memberships??[])organizations.set(membership.id,membership.name);
 const agency=query.agency;
 if(agency!==undefined&&(typeof agency!=='string'||!organizations.has(agency)))notFound();
 const links:Destination[]=[];
 if(agency==='alislah'){
  const [office,representative]=await Promise.all([
   requireManagementWorkspace().catch(()=>null),requireKsaWorkspace().catch(()=>null),
  ]);
  if(office?.user.id===supervisor.user.id&&office.organizationId===supervisor.organizationId){
   const [bn,en]=profileLabels[office.role];
   links.push({bn,en,href:management});
   const operations=operationsHref(agency,'home',office.role);
   if(operations&&operations!==management)links.push({bn:'অপারেশনস ওয়ার্কস্পেস',en:'Operations workspace',href:operations});
   for(const [,path,bn,en] of modules)if(canOpenManagementPath(office.role,management+path))links.push({bn,en,href:management+path});
   if(canOpenManagementPath(office.role,management+'/finance-center')) links.push({bn:'অর্থ ও হিসাব',en:'Finance & accounts',href:management+'/finance-center'});
   for(const key of availableSpecialistDesks(office.role,office.membership.permissions)){
    links.push({...specialistDesks[key],href:`${management}/specialists/${key}?lang=${lang}`});
   }
  }
  if(representative?.user.id===supervisor.user.id&&representative.organizationId===supervisor.organizationId){
   links.push({bn:'আন্তর্জাতিক প্রতিনিধি',en:'International representative',href:'/ksa/dashboard'});
  }
 }else if(isIsolatedCompanyId(agency)){
  const actor=await (async()=>{
   try{
    requireCompanyWorkspaces();
    const access=await requireCompanyAccess(agency);
    if(access.company!==agency||access.user.id!==supervisor.user.id||
      (access.profile.identityScope==='management'&&access.profile.organizationId!==supervisor.organizationId))return null;
    const {data:{session},error}=await access.supabase.auth.getSession();
    return !error&&session?.user.id===supervisor.user.id?access:null;
   }catch{return null;}
  })();
  if(actor){
   const [bn,en]=profileLabels[actor.profile.role];
   const base=`/management/agencies/${agency}`;
   links.push({bn,en,href:base});
   const operations=operationsHref(agency,'home',actor.profile.role);
   if(operations&&operations!==base)links.push({bn:'অপারেশনস ওয়ার্কস্পেস',en:'Operations workspace',href:operations});
   for(const [section,,bn,en] of modules){
    if(canOpenCompanySection(agency,actor.companyRole,section))links.push({bn,en,href:`${base}?module=${section}`});
   }
  }
 }
 if(agency&&memberships?.some(membership=>membership.id===agency)){
  links.push({bn:'Central প্রতিষ্ঠানের ওয়ার্কস্পেস',en:'Central organization workspace',href:`/management/marketplace?${new URLSearchParams({agency,lang})}`});
 }
 const directory=<>
   <section className={s.governance} aria-label={label('প্রতিষ্ঠান নির্বাচন','Organization selection')}>
    <p className={s.workspaceIdentity}><strong>{isFounder?'Founder':'Master Admin'}</strong> {supervisor.user.email}</p>
    <form className={s.filters} action={path}>
     <input type="hidden" name="lang" value={lang}/>
     <label>{label('প্রতিষ্ঠান','Organization')}<select name="agency" required defaultValue={agency??''}>
      <option value="" disabled>{label('প্রতিষ্ঠান বেছে নিন','Select an organization')}</option>
      {[...organizations].map(([key,name])=><option key={key} value={key}>{name}</option>)}
     </select></label>
     <button type="submit">{label('ওয়ার্কস্পেস দেখুন','View workspaces')}</button>
    </form>
    {memberships===null&&<p role="status">{label('Central সদস্যপদ যাচাই এখন অনুপলব্ধ।','Central membership verification is temporarily unavailable.')}</p>}
   </section>
   {agency&&<section className={s.governance} aria-labelledby="organization-heading">
    <h2 id="organization-heading">{organizations.get(agency)}</h2>
    {links.length?<ul className={s.workspaceLinks}>{links.map(item=><li key={item.href}><Link href={item.href} prefetch={false}><Building2 size={18} aria-hidden="true"/><span>{item[lang]}</span><ArrowUpRight size={16} aria-hidden="true"/></Link></li>)}</ul>
     :<p role="status">{label('এই সেশনের জন্য কোনো ওয়ার্কস্পেস যাচাই হয়নি।','No workspace access could be verified for this session.')}</p>}
   </section>}
 </>;
 const scope=agency==='alislah'||isIsolatedCompanyId(agency)?agency:'all';
 return isFounder ? <GrandMasterDashboard view="menus" scope={scope} directoryLanguage={lang}
  directoryLanguageHref={path+'?'+new URLSearchParams({lang:lang==='bn'?'en':'bn',...(agency?{agency}:{})})}>{directory}</GrandMasterDashboard>
  : <MasterDashboard initialView="companies" initialScope={scope} verifiedAccount={supervisor.user.email}
    grandMasterEligible={isConfiguredGrandMaster(supervisor.user.id)} embeddedPage={{en:'Role workspaces',bn:'ভূমিকা অনুযায়ী ওয়ার্কস্পেস'}}>{directory}</MasterDashboard>;
}
