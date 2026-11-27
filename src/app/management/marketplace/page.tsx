import { centralCommunicationEnabled } from '@/lib/lead-routing/communication-mode';
import Link from 'next/link';
import InquiryNotifications from '@/components/notifications/InquiryNotifications';
import AgencyInquiryQueues from '@/components/company-admin/AgencyInquiryQueues';
import todayStyles from '@/components/company-admin/today.module.css';
import { notFound, redirect } from 'next/navigation';
import { myMarketplaceAgencies } from '@/lib/companies/marketplace-membership';
import { createServerSupabase } from '@/utils/supabase/server';
import { AccessError } from '@/lib/security/access';
import {isCompanyId,isIsolatedCompanyId} from '@/lib/companies/catalog';
import {requireCompanyAccess} from '@/lib/companies/access';
import {requireCompanyWorkspaces} from '@/lib/companies/server-config';
import {agencyRegistrationEnabled} from '@/lib/lead-routing/agency-intake-policy';
import OrganizationLifecycle from '@/components/master-dashboard/OrganizationLifecycle';
import {isWorkspaceDesk,workspaceDesks} from '@/lib/security/workspace-desks';

export const dynamic = 'force-dynamic';
export const metadata = {title:'আমার এজেন্সি',robots:{index:false,follow:false}};

export default async function MarketplaceWorkspace({searchParams}:PageProps<'/management/marketplace'>) {
  if (!centralCommunicationEnabled()) notFound();
  const memberships = await myMarketplaceAgencies().catch(error => {
    if (error instanceof AccessError && error.status === 401) redirect('/login');
    throw error;
  });
  const {agency,q,page,lang}=await searchParams;
  const language=lang==='en'?'en':'bn';
  const t=(bn:string,en:string)=>language==='bn'?bn:en;
  if(agency!==undefined && (typeof agency!=='string'||!memberships.some(row=>row.id===agency)))notFound();
  const selectedMembership=typeof agency==='string'?memberships.find(row=>row.id===agency):memberships.length===1?memberships[0]:undefined;
  const needle=typeof q==='string'?q.slice(0,80).trim().toLocaleLowerCase():'';
  const matching=memberships.filter(row=>[row.name,row.id].some(value=>value.toLocaleLowerCase().includes(needle)));
  const pageSize=12;
  const pageCount=Math.max(1,Math.ceil(matching.length/pageSize));
  const pageNumber=typeof page==='string'&&/^\d{1,5}$/.test(page)?Math.max(1,Math.min(Number(page),pageCount)):1;
  function directoryHref(values:Record<string,string>={},locale=language){
    const params=new URLSearchParams({...values,lang:locale});
    return '/management/marketplace?'+params;
  }
  const visible=selectedMembership?[selectedMembership]:[];
  const db=await createServerSupabase();
  const teams=await Promise.all(visible.map(async membership => {
    if (membership.role==='staff') return null;
    const {data,error}=await db.rpc('app_marketplace_agency_team',{p_agency:membership.id});
    if (error || !Array.isArray(data)) return null;
    return data as {staff:string;member_role:string;assigned_open:number}[];
  }));
  const selected=selectedMembership&&!isCompanyId(selectedMembership.id)?selectedMembership.id:null;
  const nativeCompany=selectedMembership&&isIsolatedCompanyId(selectedMembership.id)?selectedMembership.id:null;
  let nativeWorkspace:{href:string;email?:string}|undefined;
  if(nativeCompany){
    try{
      requireCompanyWorkspaces();
      const actor=await requireCompanyAccess(nativeCompany);
      nativeWorkspace={href:`/management/agencies/${nativeCompany}`,email:actor.user.email};
    }catch{/* Directory membership alone grants no native workspace access. */}
  }
  const profile=selected?(await db.rpc('app_organization_lifecycle',{
    p_organization:null,p_agency:selected,p_action:'read',
  })).data:null;
  const workspaceRole=selected?(await db.rpc('app_dashboard_workspace_role',{p_agency:selected,p_action:'self'})).data:null;
  const rawDesk:unknown=workspaceRole?.role;
  const desk=isWorkspaceDesk(rawDesk)?rawDesk:null;
  const channels: {channel:string;inquiries:number}[]=desk==='marketing'&&Array.isArray(workspaceRole.channels)?workspaceRole.channels:[];
  const accent=profile?.agency===selected&&typeof profile?.accent==='string'&&/^#[0-9a-f]{6}$/i.test(profile.accent)?profile.accent:undefined;
  return <main className="mx-auto max-w-4xl space-y-4 p-4" lang={language}>
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/30 bg-[#102443] p-4 text-white">
      <h1 className="text-xl font-semibold">{t('প্রতিষ্ঠান ওয়ার্কস্পেস','Organization Workspaces')}</h1>
      <Link className="rounded border border-cyan-300/40 px-3 py-2" href={directoryHref({...(typeof agency==='string'?{agency}:{}),...(needle?{q:needle}:{}),page:String(pageNumber)},language==='bn'?'en':'bn')}>{t('English','বাংলা')}</Link>
    </header>
    {memberships.length===0 && <p>{t('এই অ্যাকাউন্টের জন্য সক্রিয় এজেন্সি সদস্যপদ নেই।','This account has no active organization memberships.')}</p>}
    {agency&&<Link href={directoryHref()}>{t('সব অনুমোদিত এজেন্সি','All authorized organizations')}</Link>}
    {!selectedMembership&&memberships.length>1&&<>
      <form action="/management/marketplace" className="flex flex-wrap gap-2">
        <input type="hidden" name="lang" value={language}/>
        <label>{t('প্রতিষ্ঠান খুঁজুন','Find an organization')} <input className="min-h-11 rounded-md border px-2" type="search" name="q" defaultValue={needle} maxLength={80}/></label>
        <button type="submit" className="min-h-11 rounded-md border px-3">{t('খুঁজুন','Search')}</button>
      </form>
      <ul className="grid gap-3 sm:grid-cols-2">
        {matching.slice((pageNumber-1)*pageSize,pageNumber*pageSize).map(row=><li key={row.id}>
          <Link href={directoryHref({agency:row.id})} prefetch={false} className="block rounded-lg border p-4">{row.name}</Link>
        </li>)}
      </ul>
      {!matching.length&&<p>{t('মিলে যাওয়া প্রতিষ্ঠান নেই।','No matching organizations.')}</p>}
      {pageCount>1&&<nav aria-label={t('প্রতিষ্ঠান তালিকার পৃষ্ঠা','Organization directory pages')} className="flex flex-wrap gap-3">
        {pageNumber>1&&<Link href={directoryHref({q:needle,page:String(pageNumber-1)})}>{t('আগের পৃষ্ঠা','Previous')}</Link>}
        <span>{pageNumber} / {pageCount}</span>
        {pageNumber<pageCount&&<Link href={directoryHref({q:needle,page:String(pageNumber+1)})}>{t('পরের পৃষ্ঠা','Next')}</Link>}
      </nav>}
    </>}
    {visible.map((m,index) => <section key={m.id} className="space-y-4 rounded-xl border p-4" style={accent?{borderInlineStart:`4px solid ${accent}`}:undefined}>
      <h2 className="text-lg font-semibold">{m.name}</h2>
      <p className="font-medium">{desk?workspaceDesks[desk][language]:m.role==='admin'?t('প্রতিষ্ঠান পরিচালনা','Organization Administration'):m.role==='manager'?t('অপারেশনস তদারকি','Operations Oversight'):t('বরাদ্দ করা কাজ','Assigned Work')}</p>
      {profile?.agency===m.id&&profile.registration&&<p>{t('লাইসেন্স বা নিবন্ধন নম্বর','License or registration')} {profile.registration}</p>}
      {!isCompanyId(m.id)&&m.role==='admin'&&<OrganizationLifecycle agency={m.id} writable={agencyRegistrationEnabled()} language={language}/>}
      {nativeWorkspace&&<nav aria-label={t('অনুমোদিত ওয়ার্কস্পেস','Authorized workspace')} className="flex flex-wrap items-center gap-3">
        <Link href={nativeWorkspace.href} prefetch={false} className="inline-flex min-h-11 items-center rounded-md border px-3">{t('প্রতিষ্ঠানের কার্যক্রম খুলুন','Open organization operations')}</Link>
        {nativeWorkspace.email&&<span className="break-all text-sm">{nativeWorkspace.email}</span>}
      </nav>}
      {m.role!=='staff' && (teams[index] ? <div className="overflow-x-auto"><table>
        <caption>{t('এজেন্সির সক্রিয় টিম','Active organization team')}</caption>
        <thead><tr><th>{t('স্টাফ আইডি','Staff ID')}</th><th>{t('ভূমিকা','Role')}</th><th>{t('চলমান অনুসন্ধান','Open inquiries')}</th></tr></thead>
        <tbody>{teams[index].map(row => <tr key={row.staff}><td>{row.staff}</td><td>{row.member_role}</td><td>{row.assigned_open}</td></tr>)}</tbody>
      </table></div> : <p>{t('টিমের তথ্য যাচাই করা যায়নি।','Team records could not be verified.')}</p>)}
      {desk==='marketing'&&<section className="rounded-lg border p-3">
        <h3 className="font-medium">{t('গত সাত দিনের লিড উৎস','Lead sources over the last seven days')}</h3>
        {channels.length?<dl>{channels.map(row=><div key={row.channel} className="flex justify-between gap-4"><dt>{row.channel==='website'?t('ওয়েবসাইট','Website'):'WhatsApp'}</dt><dd>{row.inquiries}</dd></div>)}</dl>:
          <p>{t('গত সাত দিনে এই প্রতিষ্ঠানে কোনো অনুসন্ধান বরাদ্দ হয়নি।','No inquiries were assigned to this organization in the last seven days.')}</p>}
      </section>}
      {(desk==='hr'||desk==='operations')&&typeof workspaceRole?.total==='number'&&<dl className="rounded-lg border p-3">
        <dt>{desk==='hr'?t('সক্রিয় যাচাইকৃত সদস্য','Active verified members'):t('বরাদ্দ করা চলমান অনুসন্ধান','Assigned open inquiries')}</dt>
        <dd className="font-semibold">{workspaceRole.total.toLocaleString(language==='bn'?'bn-BD':'en-GB')}</dd>
      </dl>}
      {desk==='finance'&&<p role="status">{t('এই প্রতিষ্ঠানের জন্য সংযুক্ত হিসাব মডিউল পাওয়া যায়নি।','This organization has no connected accounts module.')}</p>}
      {process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED==='true' && m.role==='admin' &&
        <div className={todayStyles.today}><AgencyInquiryQueues agency={m.id} language={language}/></div>}
      {process.env.LEAD_ROUTING_STAFF_INBOX_ENABLED==='true' && m.role==='staff' &&
        <nav className="flex flex-wrap items-center gap-3" aria-label={t('অনুমোদিত কাজ','Authorized work')}>
          <InquiryNotifications company={m.id} scope="staff" compact/><Link className="rounded-md border px-3 py-2" href={'/management/lead-inbox/'+m.id}>
            {desk==='it'?t('বরাদ্দ করা অনুসন্ধানের নথি','Documents for assigned inquiries'):t('আমার বরাদ্দ করা অনুসন্ধান','My assigned inquiries')}
          </Link>
        </nav>}
    </section>)}
  </main>;
}
