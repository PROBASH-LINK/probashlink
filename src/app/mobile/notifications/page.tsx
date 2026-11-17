import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
import {isCompanyId} from '@/lib/companies/catalog';
import {NotificationCenter} from '@/components/notifications/NotificationCenter';
import css from '@/components/notifications/notifications.module.css';

export const metadata={title:{absolute:'নোটিফিকেশন · PROBASHLINK'},robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function NotificationsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const query=await searchParams,company=isCompanyId(query.company)?query.company:undefined;
 return <main className={css.page}><header className={css.header}><h1>নোটিফিকেশন</h1><Link href="/login?app=probashlink"><ArrowLeft size={16}/>ওয়ার্কস্পেস</Link></header><NotificationCenter key={`${company??'all'}:${query.notice??''}`} company={company} identity="notification-page" initialNotice={typeof query.notice==='string'?query.notice:undefined}/></main>;
}
