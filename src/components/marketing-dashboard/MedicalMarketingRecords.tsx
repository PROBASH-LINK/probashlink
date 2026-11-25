'use client';

import {useState,type FormEvent,type ReactNode} from 'react';
import Link from 'next/link';
import {ChartPie} from 'lucide-react';
import panels from '@/components/medical-operations/workspace-panels.module.css';
import {fromMinorUnits,toMinorUnits} from '@/lib/finance/money';
import {
  marketingAssets,marketingCategories,marketingChannels,marketingConsents,marketingSources,
  type MarketingCampaign,type MarketingDraft,type MarketingStream,type MarketingView,
} from '@/lib/medical/marketing-types';
import type {MedicalMarketingSection} from '@/lib/medical/marketing-preview';
import b from '@/components/central-dashboard/central-dashboard.module.css';
import d from '@/components/medical-ui/dashboard.module.css';
import StatusTag from '@/components/medical-ui/StatusTag';
import s from './marketing-dashboard.module.css';

export type MedicalCommand=(input:Record<string,unknown>)=>void;
type SectionProps={view:MarketingView;send:MedicalCommand;busy:boolean};
const bn = new Intl.NumberFormat('bn-BD',{maximumFractionDigits:2});
const labels:Record<string,string>={
  customer:'গ্রাহক',partner:'পার্টনার',facebook:'Facebook',instagram:'Instagram',click_to_whatsapp:'Click-to-WhatsApp',
  landing_page:'ওয়েবসাইট ল্যান্ডিং পেজ',organic:'অর্গানিক কনটেন্ট',authorized_retargeting:'অনুমতি-নির্ভর রিটার্গেটিং',
  service_promo:'মেডিকেল সেবা প্রচার',customer_awareness:'গ্রাহক সচেতনতা',partner_recruitment:'পার্টনার নিয়োগ',
  celebrity_video:'শিল্পীর ভিডিওর খসড়া',education:'শিক্ষামূলক কনটেন্ট',website_banner:'ওয়েবসাইট ব্যানার',social_post:'সোশ্যাল পোস্ট',
  website:'ওয়েবসাইট',official_whatsapp:'Official WhatsApp',referral:'রেফারেল',medical_service:'মেডিকেল সেবা',
  partner_application:'পার্টনার আবেদন',payment_guidance:'পেমেন্ট নির্দেশনা',general_support:'সাধারণ সহায়তা',
  unknown:'অজানা',granted:'সম্মতি আছে',denied:'সম্মতি নেই',draft:'খসড়া',approved:'অনুমোদিত খসড়া',rejected:'প্রত্যাখ্যাত',
  inquiry:'জিজ্ঞাসা',confirmed_order:'নিশ্চিত অর্ডার',verified_payment:'যাচাইকৃত পেমেন্ট',
  recruit:'নিয়োগের প্রস্তাব',pause:'নিয়োগ বিরতির প্রস্তাব',monitor:'পর্যবেক্ষণ করুন',insufficient_evidence:'পর্যাপ্ত প্রমাণ নেই',
  coverage_gap:'কভারেজ ঘাটতি',capacity_gap:'ধারণক্ষমতার ঘাটতি',repeated_failures:'বারবার বরাদ্দ ব্যর্থ',demand_growth:'চাহিদা বৃদ্ধি',
  sufficient_capacity:'যথেষ্ট সক্ষমতা',
};
function label(key:string){return labels[key]??key;}
export function metricsValue(value:number|null){return value===null?'প্রমাণ নেই':bn.format(value);}
function money(value:number|null){return value===null?'প্রমাণ নেই':bn.format(Number(fromMinorUnits(BigInt(value))))+' টাকা';}
export function MedicalMetrics({items}:{items:readonly (readonly [string,string|number|null])[]}){
  return <dl className={b.metrics+' '+d.grid}>{items.map(([name,value])=><div key={name}
    data-medical-tone={value===null||value==='প্রমাণ নেই'?'neutral':'info'}><dt>{name}</dt>
    <dd><strong>{typeof value==='string'?value:metricsValue(value)}</strong></dd></div>)}</dl>;
}
function options(values:readonly string[]){
  return values.map(value=><option value={value} key={value}>{label(value)}</option>);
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
function review(item:MarketingDraft,entity:'campaign'|'content'|'budget',send:MedicalCommand,busy:boolean){
  if(!item.canReview)return null;
  return <div className={s.buttons}>
    <button disabled={busy} onClick={()=>send({action:entity+'.review',id:item.id,decision:'approve'})}>খসড়া অনুমোদন করুন</button>
    <button disabled={busy} onClick={()=>send({action:entity+'.review',id:item.id,decision:'reject'})}>খসড়া প্রত্যাখ্যান করুন</button>
  </div>;
}
function Campaigns({view,send,busy,stream}:{stream?:MarketingStream}&SectionProps){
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
        <label>মাধ্যম<select name="channel">{options(marketingChannels)}</select></label>
        <label>কনটেন্ট<select name="asset" value={asset} onChange={event=>setAsset(event.target.value)}>{options(assets)}</select></label>
        {creatives.length>0&&<label>অনুমোদিত কনটেন্ট রেফারেন্স<select name="contentId" key={asset}>
          <option value="">সাধারণ খসড়া</option>{creatives.map(item=><option key={item.id} value={item.id}>{item.id}</option>)}</select></label>}
        <label>জেলা<select name="district"><option value="">সাধারণ পরিকল্পনা</option>
          {view.geography.map(row=><option value={row.district} key={row.district}>{row.districtBn}</option>)}</select></label>
        <label>প্রস্তাবিত বাজেট (BDT)<input name="amount" required inputMode="decimal" defaultValue="0" maxLength={14}/></label>
        <button disabled={busy} type="submit">ক্যাম্পেইন খসড়া তৈরি করুন</button>
      </div>
    </form>}
    {campaigns.length?<ul className={b.records}>{campaigns.map(item=><Campaign key={item.id} {...{item,send,busy}} reviewHere={!stream}/>)}</ul>:
      empty('এই পরিসরে কোনো ক্যাম্পেইন খসড়া নেই।')}
  </>;
}
function Campaign({item,send,busy,reviewHere}:{item:MarketingCampaign;send:MedicalCommand;busy:boolean;reviewHere:boolean}){
  const tone=item.status==='approved'?'success':item.status==='rejected'?'danger':'warn';
  return <li className={d.record} data-medical-tone={tone}>
    <div className={b.rowHeading}><strong>{label(item.stream)} · {label(item.channel)}</strong><StatusTag tone={tone}>{label(item.status)}</StatusTag></div>
    <p>{item.copy}</p><small>{label(item.asset)} · {item.id} · {item.district??'সাধারণ পরিকল্পনা'} · {money(item.plannedMinor)}</small>
    <Link className={s.workspaces} href={item.landingPath} prefetch={false}>ল্যান্ডিং পেজ</Link>
    {reviewHere&&review(item,'campaign',send,busy)}</li>;
}
function Leads({view,send,busy}:SectionProps){
  const [category,setCategory]=useState('medical_service');
  const campaignChoices=view.campaigns.filter(item=>item.status==='approved'&&item.stream===(category==='partner_application'?'partner':'customer'));
  return <>
    <form className={b.filters} onSubmit={event=>formAction(event,input=>send({
      action:'lead.create',source:input.get('source'),category:input.get('category'),consent:input.get('consent'),
      ...(input.get('contactRef')?{contactRef:input.get('contactRef')}:{}),
      ...(input.get('campaignId')?{campaignId:input.get('campaignId')}:{}),
    }))}>
      <label>উৎস<select name="source">{options(marketingSources)}</select></label>
      <label>বিষয়<select name="category" value={category} onChange={event=>setCategory(event.target.value)}>{options(marketingCategories)}</select></label>
      <label>সম্মতি<select name="consent">{options(marketingConsents)}</select></label>
      <label>নমুনা যোগাযোগ রেফারেন্স<select name="contactRef"><option value="">নির্ভরযোগ্য পরিচয় পাওয়া যায়নি</option>
        <option>DEMO-CONTACT-A</option><option>DEMO-CONTACT-B</option>
        {view.contactChoices.map(ref=><option key={ref}>{ref}</option>)}</select></label>
      <label>ক্যাম্পেইন রেফারেন্স<select name="campaignId" key={category}><option value="">সরাসরি জিজ্ঞাসা</option>
        {campaignChoices.map(item=><option key={item.id} value={item.id}>{label(item.stream)} · {label(item.channel)} · {item.id}</option>)}</select></label>
      <button type="submit" disabled={busy}>লিড সংরক্ষণ করুন</button>
    </form>
    {view.leads.length?<ul className={b.records}>{view.leads.map(lead=><li className={d.record} key={lead.id}>
      <strong>{lead.id}</strong><p>{label(lead.source)} · {label(lead.category)} · {label(lead.conversion)} · {label(lead.consent)}</p>
      {lead.campaignId&&<small>ক্যাম্পেইন {lead.campaignId}</small>}
      {lead.orderId&&<small>অর্ডার {lead.orderId}</small>}
      <small>ফলো-আপ {lead.followUpEligible?'যোগ্য':'স্থগিত'}</small>
      <div className={s.buttons}>
        {lead.contactRef&&marketingConsents.filter(value=>value!=='unknown'&&value!==lead.consent).map(consent=>
          <button key={consent} type="button" disabled={busy} onClick={()=>send({action:'lead.consent',id:lead.id,consent})}>{label(consent)}</button>)}
      </div>
      {lead.category!=='partner_application'&&!lead.orderId&&view.linkChoices.some(choice=>choice.contactRef===lead.contactRef)&&
        <form className={s.form} onSubmit={event=>formAction(event,input=>send({action:'lead.link',id:lead.id,orderId:input.get('orderId')}))}>
          <label>যাচাইকৃত নমুনা অর্ডার<select name="orderId">{view.linkChoices.filter(choice=>choice.contactRef===lead.contactRef)
            .map(choice=><option key={choice.orderId}>{choice.orderId}</option>)}</select></label>
          <button disabled={busy} type="submit">অর্ডার যুক্ত করুন</button>
        </form>}
    </li>)}</ul>:empty('এই পরিসরে কোনো নমুনা লিড নেই।')}
  </>;
}
function BudgetAllocation({budget}: {budget: MarketingView['budget']}) {
  return <figure className={d.figure+' '+panels.allocation}>
    <h3><ChartPie size={20} aria-hidden="true"/>পরিকল্পনার বাজেট ভাগ</h3>
    <meter min={0} max={100} value={budget.customerPercent} aria-label="গ্রাহক পরিকল্পনার শতাংশ">
      {bn.format(budget.customerPercent)}%
    </meter>
    <figcaption>
      <span>গ্রাহক {bn.format(budget.customerPercent)}%</span>
      <span>পার্টনার {bn.format(budget.partnerPercent)}%</span>
    </figcaption>
  </figure>;
}
function Budget({view,send,busy}:SectionProps){
  const {budget}=view;
  return <>
    <MedicalMetrics items={[[ 'গ্রাহক বরাদ্দ',bn.format(budget.customerPercent)+'%'],['পার্টনার বরাদ্দ',bn.format(budget.partnerPercent)+'%'],
      ['প্রস্তাবিত মোট বাজেট',money(budget.totalMinor)],['গ্রাহক পরিকল্পনা',money(budget.customerMinor)],['পার্টনার পরিকল্পনা',money(budget.partnerMinor)]]}/>
    <BudgetAllocation budget={budget}/>
    <form className={b.filters} onSubmit={event=>formAction(event,input=>send({
      action:'budget.propose',totalMinor:amount(input.get('amount')),customerPercent:Number(input.get('percent')),
    }))}>
      <label>মোট বাজেট (BDT)<input name="amount" required inputMode="decimal" maxLength={14}/></label>
      <label>গ্রাহক বরাদ্দ (%)<input name="percent" type="number" min={0} max={100} required defaultValue={budget.customerPercent}/></label>
      <button type="submit" disabled={busy}>বাজেট প্রস্তাব করুন</button>
    </form>
    {budget.proposals.length>0&&<ul className={b.records}>{budget.proposals.map(plan=><li className={d.record} key={plan.id}>
      <strong>{money(plan.totalMinor)} · {label(plan.status)}</strong>
      <p>গ্রাহক {money(plan.customerMinor)} · পার্টনার {money(plan.partnerMinor)}</p>{review(plan,'budget',send,busy)}
    </li>)}</ul>}
  </>;
}
function Geography({view}:{view:MarketingView}){
  const [district,setDistrict]=useState('');
  const rows=view.geography.filter(row=>district?row.district===district:row.reasons.length||row.orders);
  return <>
    <label className={b.resource}>কোন জেলা?<select value={district} onChange={event=>setDistrict(event.target.value)}>
      <option value="">চাহিদা বা ঘাটতি আছে এমন জেলা</option>
      {view.geography.map(row=><option key={row.district} value={row.district}>{row.districtBn}</option>)}</select></label>
    {rows.length?<ul className={b.records}>{rows.map(row=><li className={d.record} key={row.district}>
      <div className={b.rowHeading}><strong>{row.districtBn}</strong><StatusTag tone={row.recommendation==='recruit'?'warn':
        row.recommendation==='insufficient_evidence'?'neutral':'info'}>{label(row.recommendation)}</StatusTag></div>
      <p>অর্ডার {metricsValue(row.orders)} · উপলভ্য স্লট {metricsValue(row.availableSlots)} · বরাদ্দ ব্যর্থতা {metricsValue(row.repeatedFailures)}</p>
      {row.reasons.length>0&&<small>{row.reasons.map(label).join(' · ')}</small>}
    </li>)}</ul>:empty('নিয়োগের সুপারিশ করার মতো পর্যাপ্ত নমুনা প্রমাণ নেই।')}
  </>;
}
export default function MedicalMarketingRecords({section,...props}:{section:MedicalMarketingSection}&SectionProps):ReactNode{
  const {view,send,busy}=props;
  switch(section){
    case 'customer-campaigns':return <Campaigns stream="customer" {...props}/>;
    case 'partner-campaigns':return <Campaigns stream="partner" {...props}/>;
    case 'campaigns':return <Campaigns {...props}/>;
    case 'leads':return <Leads {...props}/>;
    case 'budget':return <Budget {...props}/>;
    case 'geography':return <Geography view={view}/>;
    case 'content':return <>
      <form className={b.filters} onSubmit={event=>formAction(event,input=>send({action:'content.create',asset:input.get('asset')}))}>
        <label>কনটেন্টের ধরন<select name="asset">{options(marketingAssets)}</select></label>
        <button type="submit" disabled={busy}>কনটেন্ট খসড়া তৈরি করুন</button>
      </form>
      {view.content.length?<ul className={b.records}>{view.content.map(item=><li className={d.record} key={item.id}>
        <strong>{label(item.asset)} · {label(item.status)}</strong><p>{item.copy}</p>{review(item,'content',send,busy)}
      </li>)}</ul>:empty('কনটেন্ট লাইব্রেরি এখনও খালি।')}
    </>;
    case 'analytics':{
      const a=view.analytics;
      return <>
        <figure className={d.figure}>
          <h3>ক্যাম্পেইনের সঙ্গে যুক্ত ফলাফল</h3>
          <dl>
            <div><dt>নিশ্চিত অর্ডার</dt><dd>{metricsValue(a.attributedOrders)}</dd>
              {a.attributedOrders>0&&<meter min={0} max={a.attributedOrders} value={a.attributedOrders} aria-hidden="true"/>}</div>
            <div><dt>যাচাইকৃত পেমেন্ট</dt><dd>{metricsValue(a.attributedPaid)}</dd>
              {a.attributedOrders>0&&<meter min={0} max={a.attributedOrders} value={a.attributedPaid} aria-hidden="true"/>}</div>
          </dl>
          <figcaption>স্কেলের ভিত্তি: ক্যাম্পেইনের সঙ্গে যুক্ত নিশ্চিত অর্ডার।</figcaption>
        </figure>
        <MedicalMetrics items={[
        ['ইম্প্রেশন',a.impressions],['গ্রাহক জিজ্ঞাসা',a.inquiries],['ওয়েবসাইট ভিজিট',a.visits],
        ['মেডিকেল আবেদন',a.applications],['নিশ্চিত অর্ডার',a.confirmedOrders],['যাচাইকৃত পেমেন্ট',a.verifiedPayments],
        ['লিড',a.leads],['ক্যাম্পেইনে যুক্ত অর্ডার',a.attributedOrders],['ক্যাম্পেইনে যুক্ত পেমেন্ট',a.attributedPaid],
        ['লিড প্রতি খরচ',money(a.costPerLeadMinor)],['গ্রাহক অর্জন খরচ',money(a.customerAcquisitionCostMinor)],
        ['কনভার্সন',a.conversionRate===null?null:bn.format(a.conversionRate*100)+'%'],['বিজ্ঞাপন ব্যয়',money(a.spendMinor)],
        ['ROAS',a.returnOnAdSpend],['পার্টনার ক্যাম্পেইন',a.partnerCampaigns],['পার্টনার লিড',a.partnerLeads],['পার্টনার আবেদন',a.partnerApplications],
        ]}/>
      </>;
    }
    default:return <div className={panels.overview}>
      <MedicalMetrics items={[
        ['নিশ্চিত নমুনা অর্ডার',view.analytics.confirmedOrders],['যাচাইকৃত নমুনা পেমেন্ট',view.analytics.verifiedPayments],
      ]}/>
      <BudgetAllocation budget={view.budget}/>
    </div>;
  }
}
