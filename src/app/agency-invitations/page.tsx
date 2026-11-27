import Link from 'next/link';
import { redirect } from 'next/navigation';
import { recipientInvitations } from '@/lib/agency-dashboard/invitations';
import { AccessError } from '@/lib/security/access';
import { readEnterpriseDisplay } from '@/lib/enterprise-ui/server';
import { pick, type Copy } from '@/lib/enterprise-ui/preferences';
import { EnterpriseDisplayProvider } from '@/components/enterprise-ui/EnterprisePreferences';
import EnterprisePage from '@/components/enterprise-ui/EnterprisePage';
import { pageStyles as s } from '@/components/enterprise-ui/page-styles';
import InvitationList from './InvitationList';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'কর্মীর আমন্ত্রণ · Probash Link', robots: { index: false, follow: false } };

export default async function InvitationsPage() {
  const display = await readEnterpriseDisplay();
  const language = display.language ?? 'bn';
  const t = (copy: Copy) => pick(language, copy);
  const page = (children: React.ReactNode) => <EnterpriseDisplayProvider theme={display.theme} language={language}>
    <EnterprisePage eyebrow={t(['Agency staff', 'এজেন্সি কর্মী'])} title={t(['Staff invitations', 'কর্মীর আমন্ত্রণ'])}
      lead={t(['After you accept, the agency’s authorized administrator finalizes your role and permissions.', 'সম্মতি দেওয়ার পরে এজেন্সির অনুমোদিত প্রশাসক আপনার ভূমিকা ও অনুমতি চূড়ান্ত করবেন।'])}>
      {children}
    </EnterprisePage>
  </EnterpriseDisplayProvider>;
  let context;
  try { context = await recipientInvitations(); }
  catch (error) {
    if (!(error instanceof AccessError)) throw error;
    if (error.status === 401) redirect('/login?intent=agency-invitations');
    return page(<>
      <p className={s.status} data-tone={error.status===403?'danger':'warning'} role="status">{error.status===403?t(['This account is not allowed to view invitations.', 'এই অ্যাকাউন্টে আমন্ত্রণ দেখার অনুমতি নেই।']):t(['Invitations could not be checked right now.', 'এখন আমন্ত্রণ যাচাই করা যায়নি।'])}</p>
      <Link href="/agency-invitations" className={s.link}>{t(['Check again', 'আবার যাচাই করুন'])}</Link></>);
  }
  return page(<>
    <InvitationList key={context.userId+context.binding} invitations={context.invitations} language={language} />
    <Link href="/login" className={s.link}>{t(['Back to my workspace', 'আমার কর্মক্ষেত্রে ফিরুন'])}</Link>
  </>);
}
