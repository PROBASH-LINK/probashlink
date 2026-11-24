import Link from 'next/link';
import {ArrowUpRight,Building2,Crown,FileClock,Headset,LockKeyhole,ShieldCheck,Users,WalletCards} from 'lucide-react';
import {companies} from '@/lib/master-dashboard/companies';
import type {MasterSnapshot} from '@/lib/master-dashboard/model';
import s from './grand-master-panel.module.css';

const executiveLinks=[
  {href:'/admin?view=overview&scope=all',label:'Master Dashboard',sub:'Operational command center',icon:Crown},
  {href:'/admin?view=companies&scope=all',label:'Organizations',sub:'Review organization workspaces',icon:Building2},
  {href:'/admin?view=staff&scope=all',label:'People & Access',sub:'Existing verified staff management',icon:Users},
  {href:'/admin?view=inbox&scope=all',label:'Leads & CRM',sub:'Agency inboxes and lead records',icon:Headset},
  {href:'/admin?view=finance&scope=all',label:'Finance',sub:'Agency-scoped financial modules',icon:WalletCards},
  {href:'/admin?view=reports&scope=all',label:'Audit & Reports',sub:'Current reports and verification links',icon:FileClock},
] as const;

export default function GrandMasterPanel({snapshot,loading}:{snapshot:MasterSnapshot|null;loading:boolean}){
 const status=new Map(snapshot?.companies.map(row=>[row.id,row.status])??[]);
 return <section className={s.panel} aria-label="Grand Master founder controls">
  <div className={s.heading}>
   <div className={s.headingCopy}><span className={s.eyebrow}><Crown size={16}/> VERIFIED FOUNDER WORKSPACE</span>
    <h2>GRAND MASTER <span>COMMAND</span></h2>
    <p>Founder workspace using existing Master reports, operational modules and verified permissions.</p>
   </div>
   <span className={s.secure}><ShieldCheck size={16}/> Server-authorized workspace</span>
  </div>
  <div className={s.quickGrid} aria-label="Grand Master quick access">
   {executiveLinks.map(({href,label,sub,icon:Icon})=><Link className={s.quickLink} href={href} key={href} prefetch={false}>
    <Icon size={19} aria-hidden="true"/><span><strong>{label}</strong><small>{sub}</small></span><ArrowUpRight size={17} aria-hidden="true"/>
   </Link>)}
  </div>
  <div className={s.organizations}><div className={s.sectionHeader}><h3>Organization oversight</h3><span>Live reporting coverage, not enable/disable state</span></div>
   <div className={s.agencyGrid}>{Object.values(companies).map(company=><Link href={`/admin?view=companies&company=${company.id}`} prefetch={false} key={company.id} className={s.agency}>
    <Building2 size={16}/><span><strong>{company.name}</strong><small>{loading?'Refreshing reports…':status.get(company.id)==='available'?'Report available':status.has(company.id)?'Report unavailable':'Report not loaded'}</small></span><ArrowUpRight size={15}/>
   </Link>)}</div>
  </div>
  <div className={s.accessNote}><LockKeyhole size={17}/><span>Organization enable/disable, new role grants and owner transfers are not UI switches. Until a verified server-side policy and audited action are available, these controls remain unchanged. Existing Master and agency permissions still apply.</span></div>
 </section>;
}
