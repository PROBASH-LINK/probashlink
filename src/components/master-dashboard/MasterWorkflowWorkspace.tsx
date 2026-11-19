'use client';

import {lazy, Suspense, useRef, type ReactNode, type KeyboardEvent} from 'react';
import Link from 'next/link';
import type {IsolatedCompanyId} from '@/lib/companies/catalog';
import {useRouter, useSearchParams} from 'next/navigation';
import {BriefcaseBusiness, ReceiptText, Workflow} from 'lucide-react';
import {CompanyAdminLanguageProvider} from '@/components/company-admin/CompanyAdminPreferences';
import {useCountry} from '@/context/CountryContext';
import FreshWorkflowWorkspace from '@/components/passports/FreshWorkflowWorkspace';
import {workflowHref, type WorkflowTab} from '@/lib/master-dashboard/alislah-workflow-navigation';
import {useMasterLanguage} from './MasterDashboardPreferences';
import styles from './master-workflow-tabs.module.css';

const PoliceClearanceSection = lazy(() => import('@/components/police-clearance/PoliceClearanceSection'));
const WorkLedger = lazy(() => import('@/components/ksa-expenses/MasterWorkLedger'));
const VisaLedger = lazy(() => import('@/components/ksa-expenses/VisaSupplierLedger'));
const CompanyLedger = lazy(() => import('@/components/company-finance/CompanyKsaWorkspace'));

const tabs = [
  {id: 'workflow', en: 'Workflow', bn: 'ওয়ার্কফ্লো', Icon: Workflow},
  {id: 'work', en: 'Work Expense', bn: 'কাজের খরচ', Icon: BriefcaseBusiness},
  {id: 'visa', en: 'Visa Expense', bn: 'ভিসার খরচ', Icon: ReceiptText},
] as const;

type WorkflowProps = {company?: 'alislah'; children?: never} | {company: IsolatedCompanyId; children: ReactNode};

export default function MasterWorkflowWorkspace({company = 'alislah', children}: WorkflowProps = {}) {
  const preference = useMasterLanguage();
  const {selectedCountry} = useCountry();
  const bengali = preference.language === 'bn';
  const params = useSearchParams();
  const router = useRouter();
  const requestedTab = params.get('tab');
  const active: WorkflowTab = requestedTab === 'work' || requestedTab === 'visa' ? requestedTab : 'workflow';
  const requestedRep = params.get('rep');
  const requestedSupplier = params.get('supplier');
  const tablist = useRef<HTMLDivElement>(null);

  function moveFocus(event: KeyboardEvent<HTMLAnchorElement>) {
    const index = tabs.findIndex(tab => tab.id === active);
    const destinations: Record<string, WorkflowTab> = {
      Home: tabs[0].id, End: tabs[tabs.length - 1].id,
      ArrowLeft: tabs[(index + tabs.length - 1) % tabs.length].id,
      ArrowRight: tabs[(index + 1) % tabs.length].id,
    };
    const next = destinations[event.key];
    if (!next) return;
    event.preventDefault();
    tablist.current?.querySelector<HTMLAnchorElement>(`#workflow-tab-${next}`)?.focus();
    if (next !== active) router.push(workflowHref(next, requestedRep, requestedSupplier, company), {scroll: false});
  }

  return <CompanyAdminLanguageProvider value={preference}>
    <div className={styles.tabs} role="tablist" ref={tablist} aria-label={bengali ? 'ওয়ার্কফ্লো ও খরচের খাতা' : 'Workflow and expense ledgers'}>
      {tabs.map(({id, en, bn, Icon}) => <Link key={id} id={`workflow-tab-${id}`} role="tab"
        href={workflowHref(id, requestedRep, requestedSupplier, company)} prefetch={false} scroll={false}
        aria-controls={`workflow-panel-${id}`} aria-selected={active === id}
        tabIndex={active === id ? 0 : -1} onKeyDown={moveFocus}>
        <Icon size={16} aria-hidden="true"/>{bengali ? bn : en}
      </Link>)}
    </div>
    <section id="workflow-panel-workflow" role="tabpanel" aria-labelledby="workflow-tab-workflow" hidden={active !== 'workflow'}>
      {active === 'workflow' && (company !== 'alislah' ? children : <FreshWorkflowWorkspace showFlightTickets afterTakamol={selectedCountry === 'Saudi Arabia' ? <Suspense fallback={null}><PoliceClearanceSection country={selectedCountry}/></Suspense> : null}/>)}
    </section>
    <section id="workflow-panel-work" role="tabpanel" aria-labelledby="workflow-tab-work" hidden={active !== 'work'}>
      {active === 'work' && <Suspense fallback={<p role="status">{bengali ? 'হিসাব লোড হচ্ছে…' : 'Loading ledger…'}</p>}>
        {company === 'alislah' ? <WorkLedger inWorkflow/> : <CompanyLedger key={company} company={company} tab="work" inWorkflow/>}
      </Suspense>}
    </section>
    <section id="workflow-panel-visa" role="tabpanel" aria-labelledby="workflow-tab-visa" hidden={active !== 'visa'}>
      {active === 'visa' && <Suspense fallback={<p role="status">{bengali ? 'হিসাব লোড হচ্ছে…' : 'Loading ledger…'}</p>}>
        {company === 'alislah' ? <VisaLedger inWorkflow/> : <CompanyLedger key={company} company={company} tab="visa" inWorkflow/>}
      </Suspense>}
    </section>
  </CompanyAdminLanguageProvider>;
}
