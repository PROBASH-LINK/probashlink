'use client';
import MarketplaceOperations from '@/components/communication/MarketplaceOperations';
import BrandLogo from '@/components/branding/BrandLogo';
import {useState} from 'react';
import {useCachedDisplayUser} from '@/components/session/useCachedDisplayUser';
import Image from 'next/image';
import {companyDetails} from '@/lib/companies/catalog';
import {masterCompanyLogos} from '@/lib/master-dashboard/company-logos';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {ArrowLeft,ArrowUpRight,Bot,ShieldCheck} from 'lucide-react';
import {companies,type CompanyId} from '@/lib/master-dashboard/companies';
import {masterAiHref} from '@/lib/master-ai/company';
import {type AiSection} from '@/lib/ai-center/navigation';
import AiCenter from '@/components/ai-center/AiCenter';
import ThawabetAiCenter from './ThawabetAiCenter';
import PassportReaderPanel,{PassportReaderShortcut} from '@/components/ai-center/PassportReaderPanel';
import s from './master-ai.module.css';
export default function MasterAiWorkspace({company,section}:{company:CompanyId;section:AiSection}){
 // A new query cache and component tree per company; cached AL facts never become Thawabet facts.
 return <Workspace key={company} company={company} section={section}/>;
}
function Workspace({company,section}:{company:CompanyId;section:AiSection}){
 const [cache]=useState(()=>new QueryClient());const current=companies[company];
 const {user}=useCachedDisplayUser();
 const accountName=user?.name?.trim()||user?.username?.trim()||'Master';
 return <QueryClientProvider client={cache}><div className={s.shell}>
 <aside className={s.rail}><a href={`/admin?company=${company}`} className={s.brand} aria-label="Master Dashboard"><BrandLogo role="master" theme="dark" decorative/></a><a href={`/admin?company=${company}`}><ArrowLeft size={17}/>Master Dashboard</a><div className={s.active}><Bot size={19}/>AI Learning Studio</div><p>AGENCY CONTEXT</p>{Object.values(companies).map(c=><a className={c.id===company?s.selected:''} aria-current={c.id===company?'page':undefined} href={masterAiHref(section==='workspace'?'workspace':section==='passport-reader'?'passport-reader':'control',c.id)} key={c.id}><span className={s.companyMark} style={{background:c.color}}><Image src={masterCompanyLogos[c.id]} alt="" width={28} height={28} style={{borderRadius:'50%',objectFit:'contain',background:'#fff'}}/></span>{c.name}</a>)}<div className={s.owner}><ShieldCheck size={20}/><span>{accountName}<small>Master</small></span></div></aside>
 <main className={s.main}><header className={s.top}><div><span>MASTER DASHBOARD / AI LEARNING STUDIO</span><h1>{current.name}</h1><p>{company==='mahmuda'?<>{companyDetails.mahmuda.affiliation}{current.whatsapp&&<> · {current.whatsapp}</>}</>:<>{current.license} · {current.whatsapp}</>}</p></div><a href={company==='alislah'?'/management/dashboard':`/management/companies/${company}`}>Agency dashboard<ArrowUpRight size={16}/></a></header>
 <div className={s.scope}><ShieldCheck size={17}/><span>Learning reviews and approvals apply to <strong>{current.name}</strong>. Review every action before saving or sending.</span></div>
 {section==='workspace' && <MarketplaceOperations agency={company}/>}
 {section==='passport-reader'?<PassportReaderPanel key={company} company={company}/>:<>{(section==='workspace'||section==='control')&&<PassportReaderShortcut company={company}/ >}{company==='alislah'?<AiCenter section={section}/>:<ThawabetAiCenter company={company} section={section}/>}</>}
 </main></div></QueryClientProvider>;
}
