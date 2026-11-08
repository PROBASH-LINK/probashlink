'use client';
import {useState} from 'react';
import {Building2,ChevronDown,MessageCircle,Users,Wallet,ArrowUpRight,ShieldCheck,LayoutDashboard} from 'lucide-react';
import {companies,isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import MahmudaLogo from './MahmudaLogo';
import AymanLogo from './AymanLogo';
import styles from './company-preview.module.css';
export default function CompanyPreview(){
 const [selected,setSelected]=useState<CompanyId>('alislah');
 const company=companies[selected];
 return <main className={styles.page}>
  <header className={styles.header}><span className={styles.brand}><Building2 size={22}/>Management Workspace</span><span className={styles.preview}>Design preview · No live data</span></header>
  <div className={styles.layout}>
   <aside className={styles.sidebar}>
    <label className={styles.switcher}><span>Company workspace</span><div><select aria-label="Company workspace" value={selected} onChange={e=>{if(isCompanyId(e.target.value))setSelected(e.target.value);}}>{Object.values(companies).map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select><ChevronDown size={16}/></div></label>
    <div className={styles.nav}><LayoutDashboard size={18}/>Overview</div>
    <p>Each company has its own staff, conversations and accounts.</p>
    <div className={styles.owner}><ShieldCheck size={18}/><span>Miraj<small>Super Admin · planned access</small></span></div>
   </aside>
   <section className={styles.content} key={company.id}>
    <div className={styles.heading}>{company.id==='mahmuda'?<MahmudaLogo size={68}/>:company.id==='ayman'?<AymanLogo size={68}/>:<span className={styles.logo} style={{background:company.color}}>{company.initials}</span>}<div><span className={styles.eyebrow}>{company.license}</span><h1>{company.name}</h1><p>{company.domain}</p></div></div>
    <div className={styles.cards}>
     <article><MessageCircle size={23}/><h2>Lead Center</h2><p>Chats, assignments and follow-ups for this company.</p><span className={styles.status}>Connection pending</span></article>
     <article><Users size={23}/><h2>Company staff</h2><p>Only approved company members receive leads and access records.</p><span className={styles.status}>Access setup pending</span></article>
     <article><Wallet size={23}/><h2>Finance</h2><p>Separate receipts, payment accounts and financial reports.</p><span className={styles.status}>Connection pending</span></article>
    </div>
    <section className={styles.details}><h2>Company connections</h2><dl><div><dt>Website</dt><dd>{company.domain}<ArrowUpRight size={15}/></dd></div><div><dt>WhatsApp sender</dt><dd>{company.whatsapp}<small>Planned mapping · not switched</small></dd></div><div><dt>AI business knowledge</dt><dd>Shared approved rules<small>Company identity remains separate</small></dd></div><div><dt>Combined reports</dt><dd>Miraj only<small>Server authorization required</small></dd></div></dl></section>
    <p className={styles.notice}>This preview changes branding only. It does not switch sessions, connect another database or send messages.</p>
   </section>
  </div>
 </main>;
}
