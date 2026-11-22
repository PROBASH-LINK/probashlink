import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowUpRight, Banknote, ClipboardList, HeartPulse, Plane, UserRound, Stamp } from 'lucide-react';
import type { ReactNode } from 'react';
import CompanyLogoMark from '@/components/branding/CompanyLogoMark';
import { PremiumKpis } from '@/components/master-dashboard/AgencyMetricCards';
import { workflowStatusTone } from '@/components/passports/workflow-status-colors';
import {
  demoAgencies, demoAgencyPath, demoAsOf, demoSections, readDemoRecords, summarizeDemo,
  type DemoSection,
} from '../../demo-data';
import styles from '../../demo.module.css';

type Props = { params: Promise<{ agency: string; section?: string[] }> };
type DemoRecords = ReturnType<typeof readDemoRecords>;

const currency = new Intl.NumberFormat('en-BD', { maximumFractionDigits: 0 });
const amounts = (value: number) => '৳' + currency.format(value);

export const dynamicParams = false;

export function generateStaticParams() {
  return demoAgencies.flatMap(agency => demoSections.map(({ id }) => ({
    agency: agency.slug, section: id === 'overview' ? [] : [id],
  })));
}

async function selectPage(params: Props['params']) {
  const { agency: slug, section = [] } = await params;
  const agency = demoAgencies.find(item => item.slug === slug);
  const view = demoSections.find(item => item.id === (section[0] ?? 'overview'));
  if (!agency || !view || section.length > 1 || section[0] === 'overview') notFound();
  return { agency, view };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { agency, view } = await selectPage(params);
  return {
    title: agency.label + ' · ' + view.label + ' demo',
    alternates: { canonical: demoAgencyPath(agency, view.id) },
  };
}

function Status({ value }: { value: string }) {
  return <span className={styles.status} data-tone={workflowStatusTone(value)}>{value}</span>;
}

function RecordsTable({ title, headers, rows }: {
  title: string;
  headers: string[];
  rows: { id: string; cells: ReactNode[] }[];
}) {
  return (
    <div className={styles.tableCard}>
      <div className={styles.tableFrame} tabIndex={0} role="region" aria-label={title}>
        <table>
          <caption>{title}</caption>
          <thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
          <tbody>
            {rows.map(({ id, cells }) => (
              <tr key={id}><th scope="row">{id}</th>{cells.map((cell, index) => <td key={headers[index + 1]}>{cell}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RecordsView({ section, records }: { section: Exclude<DemoSection, 'overview' | 'reports'>; records: DemoRecords }) {
  if (section === 'staff-tasks') {
    return <RecordsTable title="Demo task register" headers={['Task reference', 'Task', 'Applicant reference', 'Assignee', 'Due date', 'Status']}
      rows={records.tasks.map(task => ({
        id: task.id, cells: [task.title, task.applicant, task.assignee, <time key="due" dateTime={task.due}>{task.due}</time>, <Status key="status" value={task.status} />],
      }))} />;
  }

  if (section === 'receipts') {
    return <RecordsTable title="Demo receipt register" headers={['Receipt reference', 'Applicant reference', 'Amount', 'Status']}
      rows={records.receipts.map(receipt => ({
        id: receipt.id, cells: [receipt.applicant, amounts(receipt.amount), <Status key="status" value={receipt.status} />],
      }))} />;
  }

  const field = section === 'passports' ? 'passport' : section;
  const title = { passport: 'Passport', visa: 'Visa', medical: 'Medical', flight: 'Flight' }[field];
  return <RecordsTable title={'Demo ' + title.toLowerCase() + ' register'} headers={['Applicant reference', 'Sample applicant', title + ' status']}
    rows={records.applicants.map(applicant => ({
      id: applicant.id, cells: [applicant.name, <Status key="status" value={applicant[field]} />],
    }))} />;
}

function Reports({ summary }: { summary: ReturnType<typeof summarizeDemo> }) {
  const workflow = [
    { label: 'Visa issued', value: summary.visaIssued },
    { label: 'Medical FIT', value: summary.medicalFit },
    { label: 'Flights completed', value: summary.flightsCompleted },
  ];
  return (
    <div className={styles.reportGrid}>
      <section className={styles.reportCard}>
        <h2>Recruitment progress</h2>
        {workflow.map(({ label, value }) => (
          <div key={label} className={styles.reportRow}>
            <span>{label}</span><strong>{value} / {summary.passports}</strong>
            <meter aria-label={label} min={0} max={summary.passports} value={value} />
          </div>
        ))}
      </section>
      <section className={styles.reportCard}>
        <h2>Tasks &amp; receipts</h2>
        <dl className={styles.totals}>
          <div><dt>Open tasks</dt><dd>{summary.openTasks}</dd></div>
          <div><dt>Overdue tasks</dt><dd>{summary.overdueTasks}</dd></div>
          <div><dt>Paid sample receipts</dt><dd>{amounts(summary.paidTotal)}</dd></div>
          <div><dt>Pending sample receipts</dt><dd>{amounts(summary.pendingTotal)}</dd></div>
        </dl>
      </section>
    </div>
  );
}

export default async function DemoAgencyPage({ params }: Props) {
  const { agency, view } = await selectPage(params);
  const records = readDemoRecords(agency);
  const summary = summarizeDemo(records);

  return (
    <main className={styles.main} data-demo-agency={agency.slug} data-demo-section={view.id}>
      <header className={styles.hero}>
        <nav className={styles.switcher} aria-label="Switch demo agency">
          {demoAgencies.map(item => (
            <Link key={item.slug} href={demoAgencyPath(item, view.id)} prefetch={false}
              aria-current={item.slug === agency.slug ? 'page' : undefined}>
              {item.label}
            </Link>
          ))}
        </nav>
        <div className={styles.agencyHeading}>
          <span className={styles.logo}><CompanyLogoMark company={agency.company} /></span>
          <div><h1>{agency.label}</h1><p>Sample snapshot · <time dateTime={demoAsOf}>{demoAsOf}</time></p></div>
        </div>
      </header>

      <nav className={styles.sections} aria-label="Demo dashboard sections">
        {demoSections.map(section => (
          <Link key={section.id} href={demoAgencyPath(agency, section.id)} prefetch={false}
            aria-current={section.id === view.id ? 'page' : undefined}>{section.label}</Link>
        ))}
      </nav>

      {view.id === 'overview' ? (
        <>
          <section className={styles.overview} aria-label="Sample metrics">
            <PremiumKpis items={[
              { label: 'Passports', value: String(summary.passports), icon: UserRound },
              { label: 'Visas issued', value: String(summary.visaIssued), icon: Stamp },
              { label: 'Medical FIT', value: String(summary.medicalFit), icon: HeartPulse },
              { label: 'Flights completed', value: String(summary.flightsCompleted), icon: Plane },
              { label: 'Open tasks', value: String(summary.openTasks), icon: ClipboardList, hint: String(summary.overdueTasks) + ' overdue' },
              { label: 'Paid sample receipts', value: amounts(summary.paidTotal), icon: Banknote },
            ]} />
          </section>
          <RecordsTable title="Demo applicant activity" headers={['Applicant reference', 'Sample applicant', 'Visa', 'Medical', 'Flight']}
            rows={records.applicants.slice(0, 4).map(applicant => ({
              id: applicant.id,
              cells: [applicant.name, <Status key="visa" value={applicant.visa} />, <Status key="medical" value={applicant.medical} />, <Status key="flight" value={applicant.flight} />],
            }))} />
          <Link className={styles.more} href={demoAgencyPath(agency, 'reports')} prefetch={false}>
            Open demo reports <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </>
      ) : view.id === 'reports' ? (
        <Reports summary={summary} />
      ) : (
        <RecordsView section={view.id} records={records} />
      )}
    </main>
  );
}
