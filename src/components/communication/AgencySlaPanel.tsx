'use client';

import {useContext,type ReactNode} from 'react';
import {Bell,BellRing,Clock3,History,ListChecks,MessageCircle,Timer,UserRoundCheck} from 'lucide-react';
import {AgencyLanguage,useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import {AgencySectionVisibility,useManagementSectionVisible} from '@/components/master-dashboard/AgencySectionVisibility';
import {PremiumDonut,PremiumKpis,PremiumPanel,PremiumTabs} from '@/components/master-dashboard/AgencyPremiumPanels';
import {companies,isCompanyId} from '@/lib/companies/catalog';
import {slaLabels,type SlaKind} from '@/lib/lead-routing/operations-policy';
import {stamp} from '@/lib/lead-routing/master-communication-report';
import type {Operations} from './MarketplaceOperations';
import EscalationActivity from './EscalationActivity';
import {FollowupDeadlines} from './CommunicationInsights';
import s from '@/components/master-dashboard/agency-record-widgets.module.css';
import shared from '@/components/master-dashboard/agency-dashboard.module.css';
import charts from './management-widgets.module.css';

export type SlaTab='rules'|'alerts'|'escalations'|'notices';
type Props={
  agency:string;data:Operations|null;error:''|'denied'|'unavailable';tab:SlaTab;onTab:(tab:SlaTab)=>void;
  editor?:ReactNode;handovers?:ReactNode;details?:ReactNode;onNotifications?:()=>void;onRefresh:()=>void;
};
const englishKinds:Record<SlaKind,string>={
  unassigned:'Awaiting assignment',waiting_acceptance:'Awaiting staff acceptance',overdue_followup:'Overdue follow-up',
  unanswered:'Awaiting reply',failed_outgoing:'Failed outgoing message',handover_pending:'Pending handover',no_eligible_staff:'No eligible staff',
};

export default function AgencySlaPanel({agency,data,error,tab,onTab,editor,handovers,details,onNotifications,onRefresh}:Props) {
  const t=useAgencyLabel(),bn=useContext(AgencyLanguage)==='bn';
  const visible=useManagementSectionVisible();
  const fmt=new Intl.NumberFormat(bn?'bn-BD':'en-GB');
  const count=(n?:number|null)=>n==null?'—':fmt.format(n);
  const notConfigured=t(['কনফিগার করা নেই (Not configured)','Not configured']);
  const tabs=[
    {id:'rules',label:t(['SLA নিয়ম','SLA Rules']),icon:ListChecks},
    {id:'alerts',label:t(['সতর্কতা','Alerts']),icon:BellRing},
    {id:'escalations',label:t(['এসকেলেশন','Escalations']),icon:Timer},
    {id:'notices',label:t(['বিজ্ঞপ্তি','Notifications']),icon:Bell},
  ] as const;
  const rules=data?.policy.filter(rule=>rule.staffMinutes!==null||rule.managerMinutes!==null);
  const segments=data?[
    {label:t(['স্টাফ স্মরণিকা','Staff reminders']),value:data.reminders,color:'var(--agency-purple)'},
    {label:t(['ম্যানেজার এসকেলেশন','Manager escalations']),value:data.escalations,color:'var(--agency-warning)'},
  ]:[];
  const noticeTotal=data?data.reminders+data.escalations:null;
  const last=data?.recentAudit.lastAt;
  const overviewState=error==='denied'?t(['অপারেশন রিপোর্টের অনুমতি নেই।','Permission denied for the operations report.']):
    error?t(['অপারেশন রিপোর্ট পাওয়া যায়নি।','Operations report unavailable.']):t(['অপারেশন রিপোর্ট লোড হচ্ছে…','Loading operations report…']);
  function pane(id:SlaTab,children:ReactNode) {
    return <div hidden={tab!==id}>
      <AgencySectionVisibility.Provider value={visible&&tab===id}>
        <section role="tabpanel" id={'agency-sla-panel-'+id} aria-labelledby={'agency-sla-tab-'+id} tabIndex={0} className={s.section}>{children}</section>
      </AgencySectionVisibility.Provider>
    </div>;
  }
  return <div className={s.widget}>
    <PremiumKpis items={[
      {label:t(['স্টাফের উত্তর বাকি','Awaiting staff reply']),value:count(data?.counts.unanswered),icon:MessageCircle,onClick:()=>onTab('alerts')},
      {label:t(['বকেয়া ফলো-আপ','Overdue follow-ups']),value:count(data?.counts.overdueFollowup),icon:Clock3,onClick:()=>onTab('alerts')},
      {label:t(['স্টাফ স্মরণিকা','Staff reminders']),value:count(data?.reminders),icon:BellRing,onClick:()=>onTab('notices')},
      {label:t(['ম্যানেজার এসকেলেশন','Manager escalations']),value:count(data?.escalations),icon:Timer,onClick:()=>onTab('escalations')},
    ]}/>
    {!data&&<p role={error?'alert':'status'} className={s.muted}>{overviewState} {error&&<button type="button" className={shared.secondary} onClick={onRefresh}>{t(['আবার চেষ্টা করুন','Retry'])}</button>}</p>}
    <div className={s.analytics}>
      <PremiumPanel title={t(['স্টাফের সাড়া','Staff response'])} icon={UserRoundCheck}>
        {data?.agencies.length?<div className={s.scroll}><table className={s.table}><thead><tr>
          <th>{t(['এজেন্সি','Agency'])}</th><th>{t(['বরাদ্দ','Assigned'])}</th><th>{t(['উত্তর দিয়েছেন','Responded'])}</th></tr></thead><tbody>
          {data.agencies.map(row=><tr key={row.id}><th scope="row">{row.name}</th><td>{count(row.assigned)}</td><td>{count(row.responded)}
            {row.assigned>0&&row.responded<=row.assigned&&<progress value={row.responded} max={row.assigned}
              aria-label={row.name+' · '+t(['বরাদ্দ অনুসন্ধানের উত্তর','Assigned inquiries with a response'])}
              style={{display:'block',width:'3.5rem',maxWidth:'100%',height:'.35rem',accentColor:'var(--agency-purple)'}}/>}</td></tr>)}
        </tbody></table></div>:<p className={s.muted}>{data?t(['এজেন্সির সাড়ার রেকর্ড নেই।','No agency response records.']):'—'}</p>}
      </PremiumPanel>
      <PremiumPanel title={t(['সক্রিয় নোটিস','Active notices'])} icon={BellRing}>
        <PremiumDonut segments={segments} value={count(noticeTotal)} caption={t(['সক্রিয়','Active'])}
          emptyLabel={data?t(['কোনো সক্রিয় নোটিস নেই।','No active notices.']):t(['নোটিসের হিসাব পাওয়া যায়নি।','Notice counts unavailable.'])}/>
      </PremiumPanel>
    </div>
    <PremiumTabs tabs={tabs} value={tab} onChange={onTab} label={t(['SLA ব্যবস্থাপনা','SLA management'])} idPrefix="agency-sla"/>
    {pane('rules',<>
      <h4>{t(['কনফিগার করা SLA নিয়ম','Configured SLA rules'])}</h4>
      {data&&<div className={s.scroll}><table className={s.table}><thead><tr><th>{t(['এজেন্সি','Agency'])}</th><th>{t(['পরিস্থিতি','Condition'])}</th>
        <th>{t(['স্টাফ · মিনিট','Staff · min'])}</th><th>{t(['এসকেলেশন · মিনিট','Escalation · min'])}</th></tr></thead>
        <tbody>{rules?.length?rules.map(rule=><tr key={rule.agency+'/'+rule.kind}>
          <th scope="row">{data.agencies.find(a=>a.id===rule.agency)?.name??(isCompanyId(rule.agency)?companies[rule.agency].name:rule.agency)}</th>
          <td>{bn?slaLabels[rule.kind]:englishKinds[rule.kind]}</td><td>{rule.staffMinutes===null?notConfigured:count(rule.staffMinutes)}</td>
          <td>{rule.managerMinutes===null?notConfigured:count(rule.managerMinutes)}</td></tr>):
          <tr><td colSpan={4}>{notConfigured}</td></tr>}</tbody></table></div>}
      {editor}
    </>)}
    {pane('alerts',<>
      <FollowupDeadlines key={agency} agency={agency}/>
      {handovers}
      {data&&<details><summary>{t(['অপারেশনের হিসাব ও সেটিংস','Operational counts and settings'])}</summary>{details}</details>}
    </>)}
    {pane('escalations',<>
      <h4>{t(['এসকেলেশনের সময়রেখা','Escalation timeline'])}</h4>
      {data&&<>
        {last&&Number.isFinite(Date.parse(last))?<ol className={charts.timeline}><li><time dateTime={last}>{stamp(last)}</time> · {t(['সর্বশেষ নোটিস খোলা বা বন্ধ','Last recorded notice opening or closure'])}</li></ol>:
          <p className={s.muted}>{t(['নোটিসের কোনো সময় নথিভুক্ত নেই।','No notice event time recorded.'])}</p>}
        {data.escalations===0?<p>{t(['সক্রিয় ম্যানেজার এসকেলেশন নেই।','No active manager escalations.'])}</p>:
          agency==='all'?<p className={s.muted}>{t(['বিস্তারিত দেখতে একটি এজেন্সি নির্বাচন করুন।','Select an agency to see its detailed escalation events.'])}</p>:
          <EscalationActivity key={agency} agency={agency}/>}
      </>}
    </>)}
    {pane('notices',<>
      <h4>{t(['অভ্যন্তরীণ বিজ্ঞপ্তি','Internal notifications'])}</h4>
      <div className={s.facts}><div>{t(['গত ৩০ দিনে খোলা','Opened in the last 30 days'])}<strong>{count(data?.recentAudit.opened)}</strong></div>
        <div>{t(['গত ৩০ দিনে বন্ধ','Closed in the last 30 days'])}<strong>{count(data?.recentAudit.closed)}</strong></div></div>
      {onNotifications?<div><button type="button" className={shared.secondary} onClick={onNotifications}><Bell size={14} aria-hidden="true"/>{t(['বিজ্ঞপ্তি খুলুন','Open notifications'])}</button></div>:
        <p className={s.muted}>{t(['বিজ্ঞপ্তি কেন্দ্র পাওয়া যায়নি।','Notification center unavailable.'])}</p>}
    </>)}
    {data&&<div className={s.controls}><span className={s.muted}><History size={12} aria-hidden="true"/> {stamp(data.asOf)} · {t(['ঢাকা','Dhaka'])}</span>
      <button className={shared.secondary} type="button" onClick={onRefresh}>{t(['হালনাগাদ করুন','Refresh'])}</button></div>}
  </div>;
}
