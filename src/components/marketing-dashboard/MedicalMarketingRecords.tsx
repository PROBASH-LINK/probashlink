'use client';

import {useMemo,useState,type FormEvent,type ReactNode} from 'react';
import Link from 'next/link';
import {ChartPie} from 'lucide-react';
import panels from '@/components/medical-operations/workspace-panels.module.css';
import {fromMinorUnits,toMinorUnits} from '@/lib/finance/money';
import {
  marketingAssets,marketingCategories,marketingChannels,marketingConsents,marketingSources,
  type MarketingCampaign,type MarketingDraft,type MarketingStream,type MarketingView,
} from '@/lib/medical/marketing-types';
import type {MedicalMarketingSection} from '@/lib/medical/marketing-preview';
import {useMedicalPreferences} from '@/components/medical-ui/MedicalPreferences';
import type {MedicalText} from '@/lib/medical/ui-preferences';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import d from '@/components/medical-ui/dashboard.module.css';
import StatusTag from '@/components/medical-ui/StatusTag';
import s from './marketing-dashboard.module.css';

export type MedicalCommand=(input:Record<string,unknown>)=>void;
type SectionProps={view:MarketingView;send:MedicalCommand;busy:boolean};
// Interface labels as [English, Bengali] pairs.
const labels:Record<string,readonly [string,string]>={
  customer:['Customer','গ্রাহক'],partner:['Partner','পার্টনার'],facebook:['Facebook','Facebook'],instagram:['Instagram','Instagram'],
  click_to_whatsapp:['Click-to-WhatsApp','Click-to-WhatsApp'],
  landing_page:['Website landing page','ওয়েবসাইট ল্যান্ডিং পেজ'],organic:['Organic content','অর্গানিক কনটেন্ট'],authorized_retargeting:['Consent-based retargeting','অনুমতি-নির্ভর রিটার্গেটিং'],
  service_promo:['Medical service promotion','মেডিকেল সেবা প্রচার'],customer_awareness:['Customer awareness','গ্রাহক সচেতনতা'],partner_recruitment:['Partner recruitment','পার্টনার নিয়োগ'],
  celebrity_video:['Celebrity video draft','শিল্পীর ভিডিওর খসড়া'],education:['Educational content','শিক্ষামূলক কনটেন্ট'],website_banner:['Website banner','ওয়েবসাইট ব্যানার'],social_post:['Social post','সোশ্যাল পোস্ট'],
  website:['Website','ওয়েবসাইট'],official_whatsapp:['Official WhatsApp','Official WhatsApp'],referral:['Referral','রেফারেল'],medical_service:['Medical service','মেডিকেল সেবা'],
  partner_application:['Partner application','পার্টনার আবেদন'],payment_guidance:['Payment guidance','পেমেন্ট নির্দেশনা'],general_support:['General support','সাধারণ সহায়তা'],
  unknown:['Unknown','অজানা'],granted:['Consent granted','সম্মতি আছে'],denied:['No consent','সম্মতি নেই'],draft:['Draft','খসড়া'],approved:['Approved draft','অনুমোদিত খসড়া'],rejected:['Rejected','প্রত্যাখ্যাত'],
  inquiry:['Inquiry','জিজ্ঞাসা'],confirmed_order:['Confirmed order','নিশ্চিত অর্ডার'],verified_payment:['Verified payment','যাচাইকৃত পেমেন্ট'],
  recruit:['Recruitment proposal','নিয়োগের প্রস্তাব'],pause:['Recruitment pause proposal','নিয়োগ বিরতির প্রস্তাব'],monitor:['Monitor','পর্যবেক্ষণ করুন'],insufficient_evidence:['Insufficient evidence','পর্যাপ্ত প্রমাণ নেই'],
  coverage_gap:['Coverage gap','কভারেজ ঘাটতি'],capacity_gap:['Capacity gap','ধারণক্ষমতার ঘাটতি'],repeated_failures:['Repeated allocation failures','বারবার বরাদ্দ ব্যর্থ'],demand_growth:['Demand growth','চাহিদা বৃদ্ধি'],
  sufficient_capacity:['Sufficient capacity','যথেষ্ট সক্ষমতা'],
};
/** Language-aware formatting for the Medical Marketing workspaces. */
function useMarketingFormat(){
  const {lang,t}=useMedicalPreferences();
  return useMemo(()=>{
    const nf=new Intl.NumberFormat(lang==='bn'?'bn-BD':'en-GB',{maximumFractionDigits:2});
    const noEvidence=t('No evidence','প্রমাণ নেই');
    const metric=(value:number|null)=>value===null?noEvidence:nf.format(value);
    const money=(value:number|null)=>value===null?noEvidence:nf.format(Number(fromMinorUnits(BigInt(value))))+t(' BDT',' টাকা');
    const label=(key:string)=>{const pair=labels[key];return pair?t(pair[0],pair[1]):key;};
    return {t,nf,noEvidence,metric,money,label};
  },[lang,t]);
}
export function MedicalMetrics({items}:{items:readonly (readonly [string,string|number|null])[]}){
  const {noEvidence,metric}=useMarketingFormat();
  return <dl className={b.metrics+' '+d.grid}>{items.map(([name,value])=><div key={name}
    data-medical-tone={value===null||value===noEvidence?'neutral':'info'}><dt>{name}</dt>
    <dd><strong>{typeof value==='string'?value:metric(value)}</strong></dd></div>)}</dl>;
}
function Options({values,label}:{values:readonly string[];label:(key:string)=>string}){
  return <>{values.map(value=><option value={value} key={value}>{label(value)}</option>)}</>;
}
function formAction(event:FormEvent<HTMLFormElement>,action:(values:FormData)=>void){
  event.preventDefault();
  action(new FormData(event.currentTarget));
}
function amount(input:FormDataEntryValue|null){
  if(typeof input!=='string') return -1;
  try{return Number(toMinorUnits(input));}catch{return -1;}
}
function empty(text:string){return <p className={b.notice}>{text}</p>;}
function review(item:MarketingDraft,entity:'campaign'|'content'|'budget',send:MedicalCommand,busy:boolean,t:MedicalText){
  if(!item.canReview)return null;
  return <div className={s.buttons}>
    <button disabled={busy} onClick={()=>send({action:entity+'.review',id:item.id,decision:'approve'})}>{t('Approve draft','খসড়া অনুমোদন করুন')}</button>
    <button disabled={busy} onClick={()=>send({action:entity+'.review',id:item.id,decision:'reject'})}>{t('Reject draft','খসড়া প্রত্যাখ্যান করুন')}</button>
  </div>;
}
function Campaigns({view,send,busy,stream}:{stream?:MarketingStream}&SectionProps){
  const {t,label}=useMarketingFormat();
  const assets=marketingAssets.filter(item=>stream==='partner'?
    ['partner_recruitment','education','social_post','website_banner'].includes(item):item!=='partner_recruitment');
  const [asset,setAsset]=useState<string>(stream==='partner'?'partner_recruitment':'service_promo');
  const creatives=view.content.filter(item=>item.asset===asset&&item.status==='approved');
  const campaigns=stream?view.campaigns.filter(c=>c.stream===stream):view.campaigns;
  return <>
    {stream&&<form className={s.form} onSubmit={event=>formAction(event,input=>send({
      action:'campaign.create',stream,channel:input.get('channel'),asset:input.get('asset'),
      ...(input.get('district')?{district:input.get('district')}:{}),
      ...(input.get('contentId')?{contentId:input.get('contentId')}:{}),plannedMinor:amount(input.get('amount')),
    }))}>
      <div className={b.filters}>
        <label>{t('Channel','মাধ্যম')}<select name="channel"><Options values={marketingChannels} label={label}/></select></label>
        <label>{t('Content','কনটেন্ট')}<select name="asset" value={asset} onChange={event=>setAsset(event.target.value)}><Options values={assets} label={label}/></select></label>
        {creatives.length>0&&<label>{t('Approved content reference','অনুমোদিত কনটেন্ট রেফারেন্স')}<select name="contentId" key={asset}>
          <option value="">{t('General draft','সাধারণ খসড়া')}</option>{creatives.map(item=><option key={item.id} value={item.id}>{item.id}</option>)}</select></label>}
        <label>{t('District','জেলা')}<select name="district"><option value="">{t('General plan','সাধারণ পরিকল্পনা')}</option>
          {view.geography.map(row=><option value={row.district} key={row.district}>{t(row.district,row.districtBn)}</option>)}</select></label>
        <label>{t('Proposed budget (BDT)','প্রস্তাবিত বাজেট (BDT)')}<input name="amount" required inputMode="decimal" defaultValue="0" maxLength={14}/></label>
        <button disabled={busy} type="submit">{t('Create campaign draft','ক্যাম্পেইন খসড়া তৈরি করুন')}</button>
      </div>
    </form>}
    {campaigns.length?<ul className={b.records}>{campaigns.map(item=><Campaign key={item.id} {...{item,send,busy}} reviewHere={!stream}/>)}</ul>:
      empty(t('There are no campaign drafts in this scope.','এই পরিসরে কোনো ক্যাম্পেইন খসড়া নেই।'))}
  </>;
}
function Campaign({item,send,busy,reviewHere}:{item:MarketingCampaign;send:MedicalCommand;busy:boolean;reviewHere:boolean}){
  const {t,label,money}=useMarketingFormat();
  const tone=item.status==='approved'?'success':item.status==='rejected'?'danger':'warn';
  return <li className={d.record} data-medical-tone={tone}>
    <div className={b.rowHeading}><strong>{label(item.stream)} · {label(item.channel)}</strong><StatusTag tone={tone}>{label(item.status)}</StatusTag></div>
    <p>{item.copy}</p><small>{label(item.asset)} · {item.id} · {item.district??t('General plan','সাধারণ পরিকল্পনা')} · {money(item.plannedMinor)}</small>
    <Link className={s.workspaces} href={item.landingPath} prefetch={false}>{t('Landing page','ল্যান্ডিং পেজ')}</Link>
    {reviewHere&&review(item,'campaign',send,busy,t)}</li>;
}
function Leads({view,send,busy}:SectionProps){
  const {t,label}=useMarketingFormat();
  const [category,setCategory]=useState('medical_service');
  const campaignChoices=view.campaigns.filter(item=>item.status==='approved'&&item.stream===(category==='partner_application'?'partner':'customer'));
  return <>
    <form className={b.filters} onSubmit={event=>formAction(event,input=>send({
      action:'lead.create',source:input.get('source'),category:input.get('category'),consent:input.get('consent'),
      ...(input.get('contactRef')?{contactRef:input.get('contactRef')}:{}),
      ...(input.get('campaignId')?{campaignId:input.get('campaignId')}:{}),
    }))}>
      <label>{t('Source','উৎস')}<select name="source"><Options values={marketingSources} label={label}/></select></label>
      <label>{t('Topic','বিষয়')}<select name="category" value={category} onChange={event=>setCategory(event.target.value)}><Options values={marketingCategories} label={label}/></select></label>
      <label>{t('Consent','সম্মতি')}<select name="consent"><Options values={marketingConsents} label={label}/></select></label>
      <label>{t('Sample contact reference','নমুনা যোগাযোগ রেফারেন্স')}<select name="contactRef"><option value="">{t('No reliable identity found','নির্ভরযোগ্য পরিচয় পাওয়া যায়নি')}</option>
        <option>DEMO-CONTACT-A</option><option>DEMO-CONTACT-B</option>
        {view.contactChoices.map(ref=><option key={ref}>{ref}</option>)}</select></label>
      <label>{t('Campaign reference','ক্যাম্পেইন রেফারেন্স')}<select name="campaignId" key={category}><option value="">{t('Direct inquiry','সরাসরি জিজ্ঞাসা')}</option>
        {campaignChoices.map(item=><option key={item.id} value={item.id}>{label(item.stream)} · {label(item.channel)} · {item.id}</option>)}</select></label>
      <button type="submit" disabled={busy}>{t('Save lead','লিড সংরক্ষণ করুন')}</button>
    </form>
    {view.leads.length?<ul className={b.records}>{view.leads.map(lead=><li className={d.record} key={lead.id}>
      <strong>{lead.id}</strong><p>{label(lead.source)} · {label(lead.category)} · {label(lead.conversion)} · {label(lead.consent)}</p>
      {lead.campaignId&&<small>{t('Campaign','ক্যাম্পেইন')} {lead.campaignId}</small>}
      {lead.orderId&&<small>{t('Order','অর্ডার')} {lead.orderId}</small>}
      <small>{t('Follow-up','ফলো-আপ')} {lead.followUpEligible?t('eligible','যোগ্য'):t('on hold','স্থগিত')}</small>
      <div className={s.buttons}>
        {lead.contactRef&&marketingConsents.filter(value=>value!=='unknown'&&value!==lead.consent).map(consent=>
          <button key={consent} type="button" disabled={busy} onClick={()=>send({action:'lead.consent',id:lead.id,consent})}>{label(consent)}</button>)}
      </div>
      {lead.category!=='partner_application'&&!lead.orderId&&view.linkChoices.some(choice=>choice.contactRef===lead.contactRef)&&
        <form className={s.form} onSubmit={event=>formAction(event,input=>send({action:'lead.link',id:lead.id,orderId:input.get('orderId')}))}>
          <label>{t('Verified sample order','যাচাইকৃত নমুনা অর্ডার')}<select name="orderId">{view.linkChoices.filter(choice=>choice.contactRef===lead.contactRef)
            .map(choice=><option key={choice.orderId}>{choice.orderId}</option>)}</select></label>
          <button disabled={busy} type="submit">{t('Link order','অর্ডার যুক্ত করুন')}</button>
        </form>}
    </li>)}</ul>:empty(t('There are no sample leads in this scope.','এই পরিসরে কোনো নমুনা লিড নেই।'))}
  </>;
}
function BudgetAllocation({budget}: {budget: MarketingView['budget']}) {
  const {t,nf}=useMarketingFormat();
  return <figure className={d.figure+' '+panels.allocation}>
    <h3><ChartPie size={20} aria-hidden="true"/>{t('Planned budget split','পরিকল্পনার বাজেট ভাগ')}</h3>
    <meter min={0} max={100} value={budget.customerPercent} aria-label={t('Customer plan percentage','গ্রাহক পরিকল্পনার শতাংশ')}>
      {nf.format(budget.customerPercent)}%
    </meter>
    <figcaption>
      <span>{t('Customer','গ্রাহক')} {nf.format(budget.customerPercent)}%</span>
      <span>{t('Partner','পার্টনার')} {nf.format(budget.partnerPercent)}%</span>
    </figcaption>
  </figure>;
}
function Budget({view,send,busy}:SectionProps){
  const {t,label,money,nf}=useMarketingFormat();
  const {budget}=view;
  return <>
    <MedicalMetrics items={[[ t('Customer allocation','গ্রাহক বরাদ্দ'),nf.format(budget.customerPercent)+'%'],[t('Partner allocation','পার্টনার বরাদ্দ'),nf.format(budget.partnerPercent)+'%'],
      [t('Proposed total budget','প্রস্তাবিত মোট বাজেট'),money(budget.totalMinor)],[t('Customer plan','গ্রাহক পরিকল্পনা'),money(budget.customerMinor)],[t('Partner plan','পার্টনার পরিকল্পনা'),money(budget.partnerMinor)]]}/>
    <BudgetAllocation budget={budget}/>
    <form className={b.filters} onSubmit={event=>formAction(event,input=>send({
      action:'budget.propose',totalMinor:amount(input.get('amount')),customerPercent:Number(input.get('percent')),
    }))}>
      <label>{t('Total budget (BDT)','মোট বাজেট (BDT)')}<input name="amount" required inputMode="decimal" maxLength={14}/></label>
      <label>{t('Customer allocation (%)','গ্রাহক বরাদ্দ (%)')}<input name="percent" type="number" min={0} max={100} required defaultValue={budget.customerPercent}/></label>
      <button type="submit" disabled={busy}>{t('Propose budget','বাজেট প্রস্তাব করুন')}</button>
    </form>
    {budget.proposals.length>0&&<ul className={b.records}>{budget.proposals.map(plan=><li className={d.record} key={plan.id}>
      <strong>{money(plan.totalMinor)} · {label(plan.status)}</strong>
      <p>{t('Customer','গ্রাহক')} {money(plan.customerMinor)} · {t('Partner','পার্টনার')} {money(plan.partnerMinor)}</p>{review(plan,'budget',send,busy,t)}
    </li>)}</ul>}
  </>;
}
function Geography({view}:{view:MarketingView}){
  const {t,label,metric}=useMarketingFormat();
  const [district,setDistrict]=useState('');
  const rows=view.geography.filter(row=>district?row.district===district:row.reasons.length||row.orders);
  return <>
    <label className={b.resource}>{t('Which district?','কোন জেলা?')}<select value={district} onChange={event=>setDistrict(event.target.value)}>
      <option value="">{t('Districts with demand or gaps','চাহিদা বা ঘাটতি আছে এমন জেলা')}</option>
      {view.geography.map(row=><option key={row.district} value={row.district}>{t(row.district,row.districtBn)}</option>)}</select></label>
    {rows.length?<ul className={b.records}>{rows.map(row=><li className={d.record} key={row.district}>
      <div className={b.rowHeading}><strong>{t(row.district,row.districtBn)}</strong><StatusTag tone={row.recommendation==='recruit'?'warn':
        row.recommendation==='insufficient_evidence'?'neutral':'info'}>{label(row.recommendation)}</StatusTag></div>
      <p>{t('Orders','অর্ডার')} {metric(row.orders)} · {t('Available slots','উপলভ্য স্লট')} {metric(row.availableSlots)} · {t('Allocation failures','বরাদ্দ ব্যর্থতা')} {metric(row.repeatedFailures)}</p>
      {row.reasons.length>0&&<small>{row.reasons.map(label).join(' · ')}</small>}
    </li>)}</ul>:empty(t('There is not enough sample evidence to recommend recruitment.','নিয়োগের সুপারিশ করার মতো পর্যাপ্ত নমুনা প্রমাণ নেই।'))}
  </>;
}
export default function MedicalMarketingRecords({section,...props}:{section:MedicalMarketingSection}&SectionProps):ReactNode{
  const {view,send,busy}=props;
  const {t,label,money,metric,nf}=useMarketingFormat();
  switch(section){
    case 'customer-campaigns':return <Campaigns stream="customer" {...props}/>;
    case 'partner-campaigns':return <Campaigns stream="partner" {...props}/>;
    case 'campaigns':return <Campaigns {...props}/>;
    case 'leads':return <Leads {...props}/>;
    case 'budget':return <Budget {...props}/>;
    case 'geography':return <Geography view={view}/>;
    case 'content':return <>
      <form className={b.filters} onSubmit={event=>formAction(event,input=>send({action:'content.create',asset:input.get('asset')}))}>
        <label>{t('Content type','কনটেন্টের ধরন')}<select name="asset"><Options values={marketingAssets} label={label}/></select></label>
        <button type="submit" disabled={busy}>{t('Create content draft','কনটেন্ট খসড়া তৈরি করুন')}</button>
      </form>
      {view.content.length?<ul className={b.records}>{view.content.map(item=><li className={d.record} key={item.id}>
        <strong>{label(item.asset)} · {label(item.status)}</strong><p>{item.copy}</p>{review(item,'content',send,busy,t)}
      </li>)}</ul>:empty(t('The content library is still empty.','কনটেন্ট লাইব্রেরি এখনও খালি।'))}
    </>;
    case 'analytics':{
      const a=view.analytics;
      return <>
        <figure className={d.figure}>
          <h3>{t('Results linked to campaigns','ক্যাম্পেইনের সঙ্গে যুক্ত ফলাফল')}</h3>
          <dl>
            <div><dt>{t('Confirmed orders','নিশ্চিত অর্ডার')}</dt><dd>{metric(a.attributedOrders)}</dd>
              {a.attributedOrders>0&&<meter min={0} max={a.attributedOrders} value={a.attributedOrders} aria-hidden="true"/>}</div>
            <div><dt>{t('Verified payments','যাচাইকৃত পেমেন্ট')}</dt><dd>{metric(a.attributedPaid)}</dd>
              {a.attributedOrders>0&&<meter min={0} max={a.attributedOrders} value={a.attributedPaid} aria-hidden="true"/>}</div>
          </dl>
          <figcaption>{t('Scale basis: confirmed orders linked to the campaign.','স্কেলের ভিত্তি: ক্যাম্পেইনের সঙ্গে যুক্ত নিশ্চিত অর্ডার।')}</figcaption>
        </figure>
        <MedicalMetrics items={[
        [t('Impressions','ইম্প্রেশন'),a.impressions],[t('Customer inquiries','গ্রাহক জিজ্ঞাসা'),a.inquiries],[t('Website visits','ওয়েবসাইট ভিজিট'),a.visits],
        [t('Medical applications','মেডিকেল আবেদন'),a.applications],[t('Confirmed orders','নিশ্চিত অর্ডার'),a.confirmedOrders],[t('Verified payments','যাচাইকৃত পেমেন্ট'),a.verifiedPayments],
        [t('Leads','লিড'),a.leads],[t('Orders linked to campaigns','ক্যাম্পেইনে যুক্ত অর্ডার'),a.attributedOrders],[t('Payments linked to campaigns','ক্যাম্পেইনে যুক্ত পেমেন্ট'),a.attributedPaid],
        [t('Cost per lead','লিড প্রতি খরচ'),money(a.costPerLeadMinor)],[t('Customer acquisition cost','গ্রাহক অর্জন খরচ'),money(a.customerAcquisitionCostMinor)],
        [t('Conversion','কনভার্সন'),a.conversionRate===null?null:nf.format(a.conversionRate*100)+'%'],[t('Ad spend','বিজ্ঞাপন ব্যয়'),money(a.spendMinor)],
        ['ROAS',a.returnOnAdSpend],[t('Partner campaigns','পার্টনার ক্যাম্পেইন'),a.partnerCampaigns],[t('Partner leads','পার্টনার লিড'),a.partnerLeads],[t('Partner applications','পার্টনার আবেদন'),a.partnerApplications],
        ]}/>
      </>;
    }
    default:return <div className={panels.overview}>
      <MedicalMetrics items={[
        [t('Confirmed sample orders','নিশ্চিত নমুনা অর্ডার'),view.analytics.confirmedOrders],[t('Verified sample payments','যাচাইকৃত নমুনা পেমেন্ট'),view.analytics.verifiedPayments],
      ]}/>
      <BudgetAllocation budget={view.budget}/>
    </div>;
  }
}
