import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {ArrowRight,ChartNoAxesCombined,FileText,Megaphone,WalletCards} from 'lucide-react';
import AccountsHome from '@/components/accounts/AccountsHome';
import {AccessError} from '@/lib/security/access';
import {isSpecialistDesk,canUseSpecialistDesk,specialistDesks} from '@/lib/security/management-access';
import {requireManagementWorkspace} from '@/lib/security/management-workspace';
import {leadReportDates,parseLeadReportRequest} from '@/lib/reports/lead-performance';
import {readLeadPerformance} from '@/lib/reports/read-lead-performance';
import s from './workspace.module.css';

export const metadata={title:'Specialist workspace · PROBASH LINK',robots:{index:false,follow:false}};
const base='/management/dashboard';
const actions={
 marketing:[['লিড ফলো-আপ','Lead follow-up','/follow-ups'],['বরাদ্দ করা লিড','Assigned leads','/my-leads']],
 finance:[['রসিদ','Receipts','/money-receipt'],['সেবার পেমেন্ট','Service payments','/paid-services'],['ক্লিয়ারেন্সে পাঠান','Send to clearance','/send-to-clearance']],
 it:[['পাসপোর্ট রেজিস্টার','Passport register','/passports'],['ডকুমেন্ট টুলস','Document tools','/tools'],['অপারেশনস আইটি ডেস্ক','Operations IT desk','?view=operations&ops=tools'],['অপারেশনস রিপোর্ট','Operations reports','?view=operations&ops=reports']],
} as const;
const deskIcons={marketing:Megaphone,finance:WalletCards,it:FileText};

export default async function Page({params,searchParams}:PageProps<'/management/dashboard/specialists/[desk]'>){
 const {desk}=await params;
 if(!isSpecialistDesk(desk))notFound();
 const actor=await requireManagementWorkspace().catch(error=>{
  if(error instanceof AccessError&&error.status===401)redirect('/login');
  if(error instanceof AccessError&&error.status===403)notFound();
  throw error;
 });
 if(!canUseSpecialistDesk(desk,actor.role,actor.membership.permissions))notFound();
 const language=(await searchParams)?.lang==='en'?'en':'bn';
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const days=leadReportDates('week');
 const report=desk==='marketing'?await readLeadPerformance(actor,parseLeadReportRequest(new URLSearchParams(days))).catch(()=>null):null;
 const DeskIcon=deskIcons[desk];
 return <section className={s.workspace} lang={language}>
  <header className={s.header}>
   <div className={s.heading}>
    <h1><DeskIcon size={24} aria-hidden="true"/>{specialistDesks[desk][language]}</h1>
    <Link href={`${base}/specialists/${desk}?lang=${language==='bn'?'en':'bn'}`} className={s.language}>{t('English','বাংলা')}</Link>
   </div>
   <nav aria-label={t('কাজের মেনু','Workspace tasks')} className={s.actions}>
    {actions[desk].map(([bn,en,href])=><Link key={href} href={base+href} prefetch={false}><span>{t(bn,en)}</span><ArrowRight size={17} aria-hidden="true"/></Link>)}
   </nav>
  </header>
  {desk==='finance'&&<AccountsHome/>}
  {desk==='marketing'&&<section className={s.report} aria-labelledby="lead-source-heading">
   <h2 id="lead-source-heading"><ChartNoAxesCombined size={19} aria-hidden="true"/>{t('সাত দিনের লিড উৎসের রিপোর্ট','Seven-day lead source report')}</h2>
   <p>{days.from} – {days.to}</p>
   {report&&'sources' in report?<div className={s.table}><table aria-labelledby="lead-source-heading">
    <thead><tr><th scope="col">{t('উৎস','Source')}</th><th scope="col">{t('লিড','Leads')}</th><th scope="col">{t('যোগাযোগ হয়েছে','Contacted')}</th></tr></thead>
    <tbody>{report.sources.map(row=><tr key={row.source}><th scope="row">{row.source}</th><td>{row.leads}</td><td>{row.contacted}</td></tr>)}</tbody>
   </table></div>:<p role="status">{t('বর্তমান অনুমতিতে লিড উৎসের রিপোর্ট পাওয়া যায়নি।','The lead source report is unavailable with the current permissions.')}</p>}
  </section>}
 </section>;
}
