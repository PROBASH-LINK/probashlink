import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Activity, ArrowUpRight } from 'lucide-react';
import { compactBrandArtwork } from '@/lib/branding/brand-assets';
import { medicalPreviewEnabled, medicalPreviewOrders, medicalPreviewPartnerTasks } from '@/lib/medical/foundation';
import { requiredDocumentKinds } from '@/lib/medical/task';
import { documentLabels } from './document-labels';
import PartnerTask from './PartnerTask';
import styles from './medical.module.css';

export const metadata: Metadata = {
  title: { absolute: 'Medical sector | PROBASH LINK' },
  robots: { index: false, follow: false },
};

const personas = {
  manager: { name: 'Sector manager', scope: 'Authorized nationwide medical orders', home: 'overview' },
  partner: { name: 'Diagnostic partner', scope: 'Orders assigned to this diagnostic partner', home: 'orders' },
  customer: { name: 'Customer', scope: 'Orders owned by this customer', home: 'customer' },
  master: { name: 'Master', scope: 'Authorized medical operations', home: 'overview' },
} as const;

type Role = keyof typeof personas;
type Order = { id: string; status: string };
type Area = { id: string; name: string; roles: readonly Role[]; description: string };
const management = ['manager', 'master'] as const;
const operationalViews = ['manager', 'customer', 'master'] as const;
const all = ['manager', 'partner', 'customer', 'master'] as const;
const areas: readonly Area[] = [
  { id: 'overview', name: 'Sector manager dashboard', roles: management, description: 'Medical orders by current processing status.' },
  { id: 'customer', name: 'Medical customer portal', roles: ['manager', 'master', 'customer'], description: 'View order progress, booking and document requirements.' },
  { id: 'orders', name: 'Medical order management', roles: all, description: 'View the orders available to this demo persona.' },
  { id: 'partners', name: 'Diagnostic partner management', roles: management, description: 'Review the partner assignment workflow for orders in your sector.' },
  { id: 'assignment', name: 'Smart partner assignment', roles: management, description: 'A partner can process only orders assigned to that partner.' },
  { id: 'appointments', name: 'Appointments and booking', roles: operationalViews, description: 'Review booking information for orders in your scope.' },
  { id: 'requirements', name: 'Required documents', roles: operationalViews, description: 'Required for the partner’s document collection task.' },
  { id: 'verification', name: 'Document verification', roles: management, description: 'Document review requires separate verification authority.' },
  { id: 'results', name: 'Medical processing and results', roles: operationalViews, description: 'Follow the processing status for each order in your scope.' },
  { id: 'complaints', name: 'Complaints and escalation', roles: operationalViews, description: 'Review cases connected to orders in your scope.' },
];

function path(role: Role, area: string) {
  return `/medical?role=${role}&area=${area}`;
}

function statusLabel(status: string) {
  return status.replace(/[_-]/g, ' ');
}

function OrderTable({ orders }: { orders: readonly Order[] }) {
  if (!orders.length) return <p className={styles.empty}>No orders in this scope.</p>;
  return <table className={styles.table}>
    <caption>Orders in this view</caption>
    <thead><tr><th scope="col">Order</th><th scope="col">Processing status</th></tr></thead>
    <tbody>{orders.map(order => <tr key={order.id}>
      <th scope="row">{order.id}</th><td>{statusLabel(order.status)}</td>
    </tr>)}</tbody>
  </table>;
}

function AreaContent({ area, role, orders }: { area: string; role: Role; orders: readonly Order[] }) {
  if (role === 'partner') {
    const tasks = medicalPreviewPartnerTasks();
    return tasks.length ? tasks.map(task => <PartnerTask key={task.id} task={task} />) :
      <p className={styles.empty}>No document collection tasks are assigned.</p>;
  }
  switch (area) {
    case 'overview': {
      const counts = new Map<string, number>();
      for (const order of orders) counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
      return <><dl className={styles.totals}>
        <div><dt>Orders in scope</dt><dd>{orders.length}</dd></div>
        {[...counts].map(([status, count]) => <div key={status}><dt>{statusLabel(status)}</dt><dd>{count}</dd></div>)}
      </dl><OrderTable orders={orders} /></>;
    }
    case 'verification':
      return <div className={styles.actions}><Link className={styles.action} href="/medical/partners/manager/documents" prefetch={false} lang="bn">নথি যাচাই কেন্দ্র</Link>
        <Link className={styles.action} href="/medical/partners/manager/documents/exceptions" prefetch={false} lang="bn">নথির ব্যতিক্রম</Link></div>;
    case 'requirements':
      return <ol className={styles.documentList}>{requiredDocumentKinds.map(kind => <li key={kind}>
        <strong>{documentLabels[kind].en}</strong><span lang="bn">{documentLabels[kind].bn}</span>
      </li>)}</ol>;
    case 'results':
      return <p className={styles.empty}>No released clinical result is available in this preview.</p>;
    case 'appointments':
      return <><p className={styles.empty}>No appointment dates are supplied in these sample orders.</p><OrderTable orders={orders} /></>;
    case 'complaints':
      return <p className={styles.empty}>No complaint or escalation cases are included in this preview.</p>;
    case 'partners':
      return <><p className={styles.notice}>View the assigned workload for the diagnostic partner demo.</p>
        <div className={styles.actions}><Link className={styles.action} href="/medical/partners/manager" prefetch={false} lang="bn">পার্টনার ব্যবস্থাপনা</Link>
        <Link className={styles.action} href="/medical/partners/dashboard" prefetch={false} lang="bn">পার্টনারের কাজ</Link></div></>;
    case 'assignment': {
      return <div className={styles.actions}>
        <Link className={styles.action} href="/medical/partners/manager/assignments" prefetch={false} lang="bn">মেডিকেল ম্যানেজার বরাদ্দ কেন্দ্র</Link>
        <Link className={styles.action} href="/medical/partners/manager/exceptions" prefetch={false} lang="bn">ম্যানেজারের ব্যতিক্রম পর্যালোচনা</Link>
      </div>;
    }
    case 'customer':
      return <><OrderTable orders={orders} /><div className={styles.actions}>
        <Link className={styles.action} href={path(role, 'appointments')} prefetch={false}>View appointments</Link>
        <Link className={styles.action} href={path(role, 'requirements')} prefetch={false}>Check document requirements</Link>
      </div></>;
    default:
      return <OrderTable orders={orders} />;
  }
}

type Query = Record<string, string | string[] | undefined>;

export default async function MedicalDashboard({ searchParams }: { searchParams: Promise<Query> }) {
  if (!medicalPreviewEnabled((await headers()).get('host') ?? '')) notFound();
  const query = await searchParams;
  const selected = query.role ?? 'manager';
  if (typeof selected !== 'string' || !Object.hasOwn(personas, selected)) notFound();
  const role = selected as Role;
  const persona = personas[role];
  const available = areas.filter(area => area.roles.includes(role));
  const area = available.find(item => item.id === (query.area ?? persona.home));
  if (!area) notFound();

  return <main className={styles.shell} data-natural-case data-medical-ui lang="en">
    <header className={styles.header}>
      <div className={styles.topline}>
        <div className={styles.brand}><Image src={compactBrandArtwork} alt="" width={32} height={32}/> PROBASH LINK</div>
        <Link href="/admin" className={styles.centralLink} prefetch={false}>Central dashboard <ArrowUpRight aria-hidden="true" size={17}/></Link>
      </div>
      <div className={styles.heading}>
        <Activity aria-hidden="true" size={24}/>
        <div><h1>Medical sector</h1><p>Local preview · Synthetic orders</p></div>
      </div>
      <nav className={styles.sectorLinks} aria-label="মেডিকেল কাজের বিভাগ" lang="bn">
        <Link href="/medical/customer" prefetch={false}>মেডিকেল গ্রাহক পোর্টাল</Link>
        <Link href="/medical/partners/apply" prefetch={false}>পার্টনার আবেদন</Link>
        <Link href={'/medical/finance/'+role} prefetch={false}>মেডিকেল অর্থ বিভাগ</Link>
        <Link href={role==='master'?'/admin/medical':'/medical/operations'} prefetch={false}>মেডিকেল ব্যবস্থাপনা</Link>
        <Link href="/marketing-dashboard/medical" prefetch={false}>মেডিকেল মার্কেটিং</Link>
      </nav>
    </header>
    <nav className={styles.personas} aria-label="Demo personas">
      {all.map(person => <Link key={person} href={path(person, personas[person].home)} prefetch={false}
        aria-current={person === role ? 'true' : undefined}>{personas[person].name}</Link>)}
    </nav>
    <div className={role === 'partner' ? styles.partnerWorkspace : styles.workspace}>
      {role !== 'partner' && <nav className={styles.areas} aria-label="Medical sector navigation">
        {available.map(item => <Link key={item.id} href={path(role, item.id)} prefetch={false}
          aria-current={item.id === area.id ? 'page' : undefined}>{item.name}</Link>)}
      </nav>}
      <section className={styles.panel} aria-labelledby="medical-area">
        <div className={styles.intro}><p className={styles.scope}>{persona.name} · {persona.scope}</p>
          <h2 id="medical-area">{role === 'partner' ? 'Assigned document collection' : area.name}</h2>
          {role !== 'partner' && <p>{area.description}</p>}</div>
        <AreaContent area={area.id} role={role} orders={medicalPreviewOrders(role)} />
      </section>
    </div>
  </main>;
}
