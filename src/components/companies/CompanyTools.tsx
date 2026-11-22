'use client';
import {useState} from 'react';
import Link from 'next/link';
import {companyLabels,type IsolatedCompanyId} from '@/lib/companies/catalog';
import {useMasterHref} from '@/components/master-dashboard/MasterModuleNavigation';
import {companyTools} from '@/lib/companies/module-access';
import {useStaffPageLanguage} from '@/components/staff-dashboard/StaffRuntime';
import staffStyles from '@/components/staff-dashboard/staff.module.css';
import styles from './company-workspace.module.css';
export default function CompanyTools({company,role}:{company:IsolatedCompanyId;role:string}){
 const language=useStaffPageLanguage('bn');
 const t=(bn:string,en:string)=>language==='bn'?bn:en;
 const [search,setSearch]=useState('');
 const masterHref=useMasterHref();
 const rows=companyTools(company,role).filter(row=>`${row.label} ${row.group} ${row.capability} ${row.detail}`.toLowerCase().includes(search.trim().toLowerCase()));
 return <section className={styles.moduleContent}><div className={styles.heading}><div><p>{companyLabels[company]} · {role}</p><h1>{role==='Staff'?t('সব সুবিধা','All tools'):'All tools · সব সুবিধা'}</h1></div></div><p>আপনার এজেন্সি ও ভূমিকা অনুযায়ী কাজগুলো দেখানো হচ্ছে। প্রতিটি রেকর্ডের অনুমতি আলাদাভাবে যাচাই হয়।</p><div className={styles.toolbar}><label>{t('মেনু খুঁজুন','Search tools')} <input type="search" maxLength={80} aria-label="Search agency tools" placeholder={t('লিড, রিপোর্ট, পাসপোর্ট…','Search by tool name…')} value={search} onChange={e=>setSearch(e.target.value)}/></label></div>{['CRM','Operations','Finance','Reports','Administration','Account'].map(group=>{const items=rows.filter(row=>row.group===group);return items.length?<section key={group} aria-label={group}><h2>{group}</h2><div className="grid gap-3 py-3 md:grid-cols-2">{items.map(item=><Link key={item.section} href={masterHref(`/management/agencies/${company}?module=${item.section}`)} className={`rounded-xl border border-ink-gray-200 p-4 ${role==='Staff'?staffStyles.moduleCard:''}`}><strong>{item.label}</strong><span className="ml-3 rounded bg-ink-gray-100 px-2 py-1 text-xs">{item.capability}</span><p className="mt-2 text-sm">{item.detail}</p></Link>)}</div></section>:null;})}{!rows.length&&<p role="status">কোনো মেনু পাওয়া যায়নি।</p>}</section>;
}
