import Link from 'next/link';
import {ArrowRight} from 'lucide-react';
import { notFound, redirect } from 'next/navigation';
import { AccessError } from '@/lib/security/access';
import { currentAccess, dashboardContract, selectAuthority } from '@/lib/access-control/server';
import { readEnterpriseDisplay } from '@/lib/enterprise-ui/server';
import { pick, type Copy } from '@/lib/enterprise-ui/preferences';
import { EnterpriseDisplayProvider } from '@/components/enterprise-ui/EnterprisePreferences';
import EnterprisePage from '@/components/enterprise-ui/EnterprisePage';
import { pageStyles as s } from '@/components/enterprise-ui/page-styles';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'আমার অনুমতি · My workspaces', robots: { index: false, follow: false } };

const pagePath = '/management/agencies/access-control';
const roleNames: Record<string, Copy> = {
  master_admin: ['Master Admin', 'মাস্টার অ্যাডমিন'], central_admin: ['Central Admin', 'সেন্ট্রাল অ্যাডমিন'], agency_admin: ['Agency Admin', 'এজেন্সি অ্যাডমিন'],
  finance_staff: ['Finance Staff', 'অর্থ বিভাগের কর্মী'], operations_staff: ['Operations Staff', 'অপারেশন কর্মী'], team_leader: ['Team Leader', 'টিম লিডার'],
  marketing_staff: ['Marketing Staff', 'মার্কেটিং কর্মী'],
};
const dashboardNames: Record<string, Copy> = {
  master: ['Master Dashboard', 'মাস্টার ড্যাশবোর্ড'], central: ['Central Dashboard', 'সেন্ট্রাল ড্যাশবোর্ড'], agency: ['Agency Dashboard', 'এজেন্সি ড্যাশবোর্ড'],
  staff: ['Staff Dashboard', 'কর্মী ড্যাশবোর্ড'], marketing: ['Marketing Dashboard', 'মার্কেটিং ড্যাশবোর্ড'],
};
async function loadDashboard(role: string | undefined, agency: string | undefined) {
  try {
    const { choices } = await currentAccess();
    const choose = choices.length > 1 && role === undefined && agency === undefined;
    const selected = choose ? null : dashboardContract(selectAuthority(choices, role ?? null, agency ?? null));
    return { choices, selected };
  } catch (error) {
    if (error instanceof AccessError) {
      if (error.status === 401) redirect('/login');
      if (error.status === 403 || error.status === 409) notFound();
    }
    throw error;
  }
}

export default async function AccessControlPage({ searchParams }: {
  searchParams: Promise<{ role?: string | string[]; agency?: string | string[] }>;
}) {
  const [{ role, agency }, display] = await Promise.all([searchParams, readEnterpriseDisplay()]);
  if (Array.isArray(role) || Array.isArray(agency)) notFound();
  const language = display.language ?? 'bn';
  const t = (copy: Copy) => pick(language, copy);
  const name = (table: Record<string, Copy>, key: string) => table[key] ? t(table[key]) : key;
  const { selected, choices } = await loadDashboard(role, agency);
  const page = (children: React.ReactNode, lead: string) => <EnterpriseDisplayProvider theme={display.theme} language={language}>
    <EnterprisePage eyebrow={t(['Access control', 'অ্যাক্সেস নিয়ন্ত্রণ'])} title={t(['My workspaces', 'আমার কর্মক্ষেত্র'])} lead={lead}>{children}</EnterprisePage>
  </EnterpriseDisplayProvider>;
  if (!selected) {
    return page(<section className={s.card} aria-label={t(['Role and agency', 'ভূমিকা ও এজেন্সি'])}>
      <h2>{t(['Choose a role and agency', 'ভূমিকা ও এজেন্সি বেছে নিন'])}</h2>
      <ul className={s.choices}>{choices.map(choice => {
        const query = new URLSearchParams({ role: choice.role });
        if (choice.agencyId) query.set('agency', choice.agencyId);
        return <li key={query.toString()}><Link href={`${pagePath}?${query}`}>
          <span>{name(roleNames, choice.role)}{choice.agencyId && <small> · {choice.agencyId}</small>}</span><ArrowRight size={16} aria-hidden="true"/></Link></li>;
      })}</ul>
    </section>, t(['Each role and agency has its own verified permissions.', 'প্রতিটি ভূমিকা ও এজেন্সির নিজস্ব যাচাইকৃত অনুমতি আছে।']));
  }
  const open =
    selected.role==='central_admin' ? {href: selected.agencyId ? '/central?'+new URLSearchParams({agency:selected.agencyId}) : '/central', label: t(['Open the Central Admin dashboard', 'Central Admin ড্যাশবোর্ড খুলুন'])} :
    selected.role==='agency_admin' && selected.agencyId ? {href: '/agency-admin?'+new URLSearchParams({agency:selected.agencyId}), label: t(['Open the Agency Admin dashboard', 'Agency Admin ড্যাশবোর্ড খুলুন'])} :
    selected.dashboard==='marketing' && selected.agencyId && selected.permissions.includes('marketing.dashboard.view') ? {href: '/marketing-dashboard?'+new URLSearchParams({agency:selected.agencyId}), label: t(['Open the Marketing dashboard', 'মার্কেটিং ড্যাশবোর্ড খুলুন'])} :
    selected.dashboard==='staff' && selected.agencyId ? {href: '/staff-dashboard?'+new URLSearchParams({role:selected.role,agency:selected.agencyId}), label: t(['Open the Staff dashboard', 'স্টাফ ড্যাশবোর্ড খুলুন'])} : null;
  return page(<>
    <section className={s.card}>
      <dl className={s.facts}>
        <div><dt>{t(['Dashboard', 'ড্যাশবোর্ড'])}</dt><dd>{name(dashboardNames, selected.dashboard)}</dd></div>
        <div><dt>{t(['Role', 'ভূমিকা'])}</dt><dd>{name(roleNames, selected.role)}</dd></div>
        {selected.agencyId && <div><dt>{t(['Agency', 'এজেন্সি'])}</dt><dd>{selected.agencyId}</dd></div>}
      </dl>
      {open && <Link href={open.href} className={`${s.link} ${s.primary}`}>{open.label}<ArrowRight size={16} aria-hidden="true"/></Link>}
    </section>
    <section className={s.card} aria-label={t(['Permissions', 'অনুমতি'])}>
      <h2>{t(['Permissions in this role', 'এই ভূমিকার অনুমতি'])} ({selected.permissions.length})</h2>
      {selected.permissions.length ? <ul className={s.chips}>{selected.permissions.map(key => <li key={key}>{key}</li>)}</ul>
        : <p className={s.status} data-tone="warning">{t(['No action permissions are granted for this role yet.', 'এই ভূমিকায় এখন কোনো কাজের অনুমতি দেওয়া নেই।'])}</p>}
    </section>
    {choices.length > 1 && <Link className={s.link} href={pagePath}>{t(['Choose another role or agency', 'অন্য ভূমিকা বা এজেন্সি বেছে নিন'])}</Link>}
  </>, t(['These permissions are verified on every request. They decide what you can see and do.', 'প্রতিটি অনুরোধে এই অনুমতি যাচাই হয়। আপনি কী দেখতে ও করতে পারবেন, তা এগুলোই ঠিক করে।']));
}
