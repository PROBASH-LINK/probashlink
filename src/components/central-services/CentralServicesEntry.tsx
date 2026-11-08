import Link from 'next/link';
import {ArrowUpRight,ShieldCheck} from 'lucide-react';
import type {CompanyId} from '@/lib/companies/catalog';
import styles from './central-services.module.css';
/** Navigation only. The destination independently verifies the authenticated company actor. */
export default function CentralServicesEntry({company,preview=false}:{company:CompanyId;preview?:boolean}){
 return <section className={styles.entry} aria-label="কেন্দ্রীয় সার্ভিস"><ShieldCheck size={25}/><div><strong>কেন্দ্রীয় সার্ভিস ও ফি</strong><p>মেডিকেল আবেদন, তাকামুল ও মানপাওয়ারের ফি এবং মাস্টারের অনুমোদন এক জায়গায়।</p></div>{preview?<span>নমুনায় সংযোগ বন্ধ</span>:<Link prefetch={false} href={`/management/central-services/${company}`}>সার্ভিস খুলুন <ArrowUpRight size={16}/></Link>}</section>;
}
