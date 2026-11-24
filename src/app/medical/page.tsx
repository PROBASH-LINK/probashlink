import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { medicalPreviewEnabled, medicalPreviewOrders } from '@/lib/medical/foundation';
import styles from './medical.module.css';

export const metadata: Metadata = {
  title: { absolute: 'Medical sector | PROBASH LINK' },
  robots: { index: false, follow: false },
};

const personas = {
  manager: { name: 'Sector manager', scope: 'Orders in the assigned medical sector', home: 'overview' },
  partner: { name: 'Diagnostic partner', scope: 'Orders assigned to this diagnostic partner', home: 'orders' },
  customer: { name: 'Customer', scope: 'Orders owned by this customer', home: 'customer' },
  master: { name: 'Master', scope: 'Medical orders across authorized platform sectors', home: 'overview' },
} as const;

type Role = keyof typeof personas;
type Order = { id: string; status: string };
type Area = { id: string; name: string; roles: readonly Role[]; description: string };
const proposedDocuments = [
  { name: 'Medical service request', bengali: 'মেডিকেল সেবার আবেদনপত্র' },
  { name: 'Identity verification attestation', bengali: 'পরিচয় যাচাইয়ের প্রত্যয়ন' },
  { name: 'Consent or representative authorization', bengali: 'সম্মতিপত্র বা প্রতিনিধির অনুমতিপত্র' },
] as const;

const management = ['manager', 'master'] as const;
const team = ['manager', 'master', 'partner'] as const;
const all = ['manager', 'partner', 'customer', 'master'] as const;
const areas: readonly Area[] = [
  { id: 'overview', name: 'Sector manager dashboard', roles: management, description: 'Medical orders by current processing status.' },
  { id: 'customer', name: 'Medical customer portal', roles: ['manager', 'master', 'customer'], description: 'View order progress, booking and document requirements.' },
  { id: 'orders', name: 'Medical order management', roles: all, description: 'View the orders available to this demo persona.' },
  { id: 'partners', name: 'Diagnostic partner management', roles: management, description: 'Review the partner assignment workflow for orders in your sector.' },
  { id: 'assignment', name: 'Smart partner assignment', roles: management, description: 'A partner can process only orders assigned to that partner.' },
  { id: 'appointments', name: 'Appointments and booking', roles: all, description: 'Review booking information for orders in your scope.' },
  { id: 'requirements', name: 'Required documents', roles: all, description: 'The draft Medical Master Plan proposes three mandatory document types.' },
  { id: 'verification', name: 'Document verification', roles: team, description: 'Review the proposed document types for the verification workflow.' },
  { id: 'results', name: 'Medical processing and results', roles: all, description: 'Follow the processing status for each order in your scope.' },
  { id: 'complaints', name: 'Complaints and escalation', roles: all, description: 'Review cases connected to orders in your scope.' },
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
  switch (area) {
    case 'overview': {
      const counts = new Map<string, number>();
      for (const order of orders) counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
      return <><dl className={styles.totals}>
        <div><dt>Orders in scope</dt><dd>{orders.length}</dd></div>
        {[...counts].map(([status, count]) => <div key={status}><dt>{statusLabel(status)}</dt><dd>{count}</dd></div>)}
      </dl><OrderTable orders={orders} /></>;
    }
    case 'requirements':
    case 'verification':
      return <><p className={styles.notice}>Draft document requirements · Synthetic preview only. Upload and verification are unavailable.</p>
        <ol className={styles.documentList}>{proposedDocuments.map(document => <li key={document.name}><strong>{document.name}</strong><span lang="bn">{document.bengali}</span></li>)}</ol></>;
    case 'appointments':
      return <><p className={styles.empty}>No appointment dates are supplied in these sample orders.</p><OrderTable orders={orders} /></>;
    case 'complaints':
      return <p className={styles.empty}>No complaint or escalation cases are included in this preview.</p>;
    case 'partners':
      return <><p className={styles.notice}>View the assigned workload for the diagnostic partner demo.</p>
        <Link className={styles.action} href={path('partner', 'orders')} prefetch={false}>View partner demo <span aria-hidden="true">→</span></Link></>;
    case 'assignment': {
      const awaitingAssignment = orders.filter(order => order.status === 'Pending');
      return <><p className={styles.notice}>Pending orders are shown for review. Assignments are read-only in this preview.</p>
        <OrderTable orders={awaitingAssignment} /></>;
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

  return <main className={styles.shell} data-natural-case lang="en">
    <header className={styles.header}><div className={styles.brand}>PROBASH LINK</div>
      <div className={styles.heading}><h1>Medical sector</h1><span>Local preview · Synthetic orders</span></div>
    </header>
    <nav className={styles.personas} aria-label="Demo personas">
      {all.map(person => <Link key={person} href={path(person, personas[person].home)} prefetch={false}
        aria-current={person === role ? 'true' : undefined}>{personas[person].name}</Link>)}
    </nav>
    <div className={styles.workspace}>
      <nav className={styles.areas} aria-label="Medical sector navigation">
        {available.map(item => <Link key={item.id} href={path(role, item.id)} prefetch={false}
          aria-current={item.id === area.id ? 'page' : undefined}>{item.name}</Link>)}
      </nav>
      <section className={styles.panel} aria-labelledby="medical-area">
        <div className={styles.intro}><p className={styles.scope}>{persona.name} · {persona.scope}</p>
          <h2 id="medical-area">{area.name}</h2><p>{area.description}</p></div>
        <AreaContent area={area.id} role={role} orders={medicalPreviewOrders(role)} />
      </section>
    </div>
  </main>;
}
