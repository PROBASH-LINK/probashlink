import Link from 'next/link';
import {leadInboxHref} from '@/lib/leads/navigation';
import { unavailableProcessingStages, type Overview } from '@/lib/dashboard/overview';
import styles from './command-center.module.css';
import { canOpenManagementPath } from '@/lib/security/management-access';

// Processing and lead counts use the existing dashboard snapshot.
const groups = [
  { title: 'Initial Processing', items: [
    { key: 'registered', title: 'Registered', icon: '📋', tone: 'blue' },
    { key: 'interviewed', title: 'Interview records', icon: '🗣️', tone: 'violet' },
    { key: 'medical', title: 'Medical FIT', icon: '🏥', tone: 'green' },
    { key: 'police', title: 'Police Clearance', icon: '👮', tone: 'blue' },
  ] },
  { title: 'Visa & Embassies', items: [
    { key: 'biometric', title: 'Biometric', icon: '☝️', tone: 'amber' },
    { key: 'mofa', title: 'Mofa Attest', icon: '📜', tone: 'green' },
    { key: 'visa', title: 'Visa Stamping', icon: '✅', tone: 'green' },
    { key: 'advise', title: 'Visa Advise', icon: '🎫', tone: 'amber' },
  ] },
  { title: 'Manpower & Govt.', items: [
    { key: 'work', title: 'Work Permit', icon: '📝', tone: 'rose' },
    { key: 'permission', title: 'BMET Permission', icon: '📁', tone: 'blue' },
    { key: 'manpower', title: 'Manpower Card', icon: '🪪', tone: 'green' },
    { key: 'immigration', title: 'Immigration', icon: '🛂', tone: 'violet' },
  ] },
  { title: 'Flight & Leads', items: [
    { key: 'scheduled', title: 'Flight Schedule', icon: '🗓️', tone: 'blue' },
    { key: 'ticket', title: 'Ticket Issued', icon: '🎟️', tone: 'violet' },
    { key: 'flight', title: 'Flight Confirmed', icon: '✈️', tone: 'amber' },
    { key: 'new-leads', title: 'New Leads', icon: '📣', tone: 'green' },
  ] },
] as const;

export default function ProcessingOverview({ data, role, resolveHref=(value:string)=>value, workflowVisible=true }: { data: Overview; role?: string; resolveHref?:(value:string)=>string; workflowVisible?:boolean }) {
  const values = new Map(data.processing.map(item => [item.key, item]));
  values.set('registered', { key: 'registered', label: 'Registered', count: data.passports, href: '/management/dashboard/passports' });
  if (data.interviews !== null) values.set('interviewed', { key: 'interviewed', label: 'Interview records', count: data.interviews });
  values.set('new-leads', { key: 'new-leads', label: 'New Leads', count: data.stages.find(stage => stage.label === 'New')?.count || 0, href: leadInboxHref() });

  return <section className={styles.processingOverview} aria-label="Application processing overview">
    {groups.map(group => <section key={group.title} aria-label={group.title}>
      <h2 className={styles.processingGroupTitle}>{group.title}</h2>
      <div className={styles.processingGrid}>{group.items.map(item => {
        const unavailable = item.key === 'interviewed' && data.interviews === null
          ? {reason: 'সাক্ষাৎকারের সম্পূর্ণ রেকর্ড যাচাই করা যায়নি।'}
          : unavailableProcessingStages.find(stage => stage.key === item.key);
        const value = unavailable ? undefined : values.get(item.key);
        const content = <><div className={styles.processingCardTop}><span>{item.title}</span><span aria-hidden="true" className={styles.processingEmoji}>{item.icon}</span></div><strong>{value ? value.count.toLocaleString('en-US') : '—'}</strong>{(unavailable || value?.definition) && <small className={styles.processingMetricNote}>{unavailable ? `তথ্য অনুপলব্ধ · ${unavailable.reason}` : value?.definition}</small>}</>;
        return value?.href && (workflowVisible||value.href.split('?')[0]!=='/management/dashboard/passports/workflow') && canOpenManagementPath(role, value.href.split('?')[0])
          ? <Link key={item.key} href={resolveHref(value.href)} className={styles.processingCard} data-tone={item.tone}>{content}</Link>
          : <div key={item.key} className={styles.processingCard} data-tone={item.tone}>{content}</div>;
      })}</div>
    </section>)}
  </section>;
}
