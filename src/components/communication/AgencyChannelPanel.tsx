'use client';

import type {ReactNode} from 'react';
import {Activity,ChartColumn,Globe2,List,Mail,MessageCircle,Radio,TriangleAlert} from 'lucide-react';
import {Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {useAgencyLabel} from '@/components/master-dashboard/AgencyAccordion';
import {useAgencyCommunicationObservation} from '@/components/master-dashboard/AgencyCommunicationObservation';
import {PremiumDonut,PremiumKpis,PremiumPanel,PremiumTabs} from '@/components/master-dashboard/AgencyPremiumPanels';
import {useManagementSectionVisible} from '@/components/master-dashboard/AgencySectionVisibility';
import s from '@/components/master-dashboard/agency-record-widgets.module.css';
import {MetaActivityRecords,useMetaActivity} from './MetaChannelActivity';
import WhatsAppDelivery from './WhatsAppDelivery';

export type ChannelTab='whatsapp'|'messenger'|'website'|'activity';
type Props={agency:string;tab:ChannelTab;onTab:(tab:ChannelTab)=>void;reportControls:ReactNode;observed:ReactNode;leadAds:ReactNode};

export default function AgencyChannelPanel({agency,tab,onTab,reportControls,observed,leadAds}:Props) {
  const label=useAgencyLabel(),locale=label(['bn-BD','en-GB']);
  const visible=useManagementSectionVisible();
  const shared=useAgencyCommunicationObservation();
  const observation=shared?.scope===agency?shared:null;
  const meta=useMetaActivity(agency);
  const snapshot=meta.data,channels=snapshot?.channels;
  const absent=label(['তথ্য নেই','Unavailable']);
  const count=(n:number|undefined)=>n===undefined?'—':n.toLocaleString(locale);
  const timestamp=(value?:string|null,short=false)=>{
    if(!value) return '—';
    const parsed=new Date(value);
    if(!Number.isFinite(parsed.getTime())) return '—';
    return new Intl.DateTimeFormat(locale,{timeZone:'Asia/Dhaka',dateStyle:'short',...(short?{}:{timeStyle:'short'})}).format(parsed);
  };
  const periods=label(['গত ৩০ দিন','Last 30 days']);
  const incoming=label(['প্রাপ্ত বার্তা','Incoming messages']),attempts=label(['পাঠানোর চেষ্টা','Send attempts']);
  const chartRows=channels?[
    {name:'WhatsApp',incoming:channels.whatsapp.incoming,attempts:channels.whatsapp.outgoingAttempts},
    {name:'Messenger',incoming:channels.messenger.incoming,attempts:channels.messenger.outgoingAttempts},
  ]:[];
  const segments=chartRows.map(row=>({label:row.name,value:row.incoming,color:row.name==='WhatsApp'?'var(--agency-green)':'var(--agency-blue)'}));
  const total=channels?channels.whatsapp.incoming+channels.messenger.incoming:undefined;
  const failed=channels?channels.whatsapp.failed+channels.messenger.failed:undefined;
  const volume=chartRows.some(row=>row.incoming||row.attempts);
  const tabs=[
    {id:'whatsapp',label:'WhatsApp',icon:MessageCircle},
    {id:'messenger',label:'Messenger',icon:Mail},
    {id:'website',label:label(['ওয়েবসাইট','Website']),icon:Globe2},
    {id:'activity',label:label(['কার্যক্রমের লগ','Activity log']),icon:List},
  ] as const;
  const metaStatus=meta.error==='META_ACTIVITY_DENIED'?label(['চ্যানেল রিপোর্ট দেখার অনুমতি নেই।','Permission denied for this channel report.']):
    meta.error==='META_ACTIVITY_SESSION'?label(['মাস্টার অ্যাকাউন্টে আবার সাইন ইন করুন।','Sign in to the Master account again.']):
    meta.failed?label(['Meta কার্যক্রমের রিপোর্ট পাওয়া যায়নি।','Meta activity report unavailable.']):label(['Meta কার্যক্রম লোড হচ্ছে…','Loading Meta activity…']);
  const facts=(id:'whatsapp'|'messenger'|'website')=><dl className={s.facts}>
    <div><dt>{label(['সর্বশেষ গ্রাহক বার্তা · ঢাকা','Last incoming message · Dhaka'])}</dt><dd>{timestamp(observation?.activity[id])}</dd></div>
    {id!=='website'&&<div><dt>{label(['সর্বশেষ ডেলিভারি রসিদ · ঢাকা','Last delivery receipt · Dhaka'])}</dt><dd>{timestamp(observation?.receipts[id])}</dd></div>}
  </dl>;

  return <div className={s.widget}>
    <PremiumKpis items={[
      {label:'WhatsApp',value:count(channels?.whatsapp.incoming),icon:MessageCircle,hint:incoming+' · '+periods,onClick:()=>onTab('whatsapp')},
      {label:'Messenger',value:count(channels?.messenger.incoming),icon:Mail,hint:incoming+' · '+periods,onClick:()=>onTab('messenger')},
      {label:tabs[2].label,value:timestamp(observation?.activity.website,true),icon:Globe2,hint:label(['সর্বশেষ প্রাপ্ত বার্তা · ঢাকা','Last incoming · Dhaka']),onClick:()=>onTab('website')},
      {label:label(['ব্যর্থ ডেলিভারি','Delivery failures']),value:count(failed),icon:TriangleAlert,hint:'Meta · '+periods,onClick:()=>onTab('activity')},
    ]}/>
    <div className={s.analytics}>
      <PremiumPanel title={label(['Meta বার্তার পরিমাণ','Meta message volume'])} icon={ChartColumn}>
        <p className={s.muted}>{periods}</p>
        {channels?<>{volume&&visible&&<div aria-hidden="true"><ResponsiveContainer width="100%" height={110} minWidth={0}>
          <BarChart data={chartRows} margin={{left:0,right:4,top:4,bottom:0}}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--agency-line)" vertical={false}/>
            <XAxis dataKey="name" tick={{fontSize:10,fill:'var(--agency-muted)'}} stroke="var(--agency-line)"/>
            <YAxis allowDecimals={false} width={27} tick={{fontSize:10,fill:'var(--agency-muted)'}} stroke="var(--agency-line)"/>
            <Tooltip contentStyle={{background:'var(--agency-surface)',borderColor:'var(--agency-line)',color:'var(--agency-ink)'}}/>
            <Bar dataKey="incoming" name={incoming} fill="var(--agency-blue)" isAnimationActive={false}/>
            <Bar dataKey="attempts" name={attempts} fill="var(--agency-purple)" isAnimationActive={false}/>
          </BarChart>
        </ResponsiveContainer></div>}
        <div className={s.scroll}><table className={s.table} aria-label={label(['চ্যানেলের বার্তা গণনা','Channel message counts'])}><thead>
          <tr><th>{label(['চ্যানেল','Channel'])}</th><th>{incoming}</th><th>{attempts}</th></tr></thead><tbody>
          {chartRows.map(row=><tr key={row.name}><th scope="row">{row.name}</th><td>{count(row.incoming)}</td><td>{count(row.attempts)}</td></tr>)}
        </tbody></table></div></>:<div className={s.emptyChart} role={meta.failed?'alert':'status'}>{metaStatus}
          {meta.failed&&!['META_ACTIVITY_DENIED','META_ACTIVITY_SESSION'].includes(meta.error??'')&&<button type="button" onClick={()=>void meta.refresh()}>{label(['আবার চেষ্টা','Retry'])}</button>}</div>}
      </PremiumPanel>
      <PremiumPanel title={label(['প্রাপ্ত Meta বার্তার বণ্টন','Incoming Meta distribution'])} icon={Radio}>
        <p className={s.muted}>WhatsApp · Messenger · {periods}</p>
        <PremiumDonut segments={segments} value={count(total)} caption={incoming}
          emptyLabel={channels?label(['এই সময়ে Meta বার্তা পাওয়া যায়নি।','No incoming Meta messages in this period.']):metaStatus}/>
      </PremiumPanel>
    </div>
    <PremiumTabs tabs={tabs} value={tab} onChange={onTab} label={label(['চ্যানেল কার্যক্রম','Channel activity'])} idPrefix="agency-channel"/>
    <div id={'agency-channel-panel-'+tab} role="tabpanel" aria-labelledby={'agency-channel-tab-'+tab} className={s.section}>
      {tab==='whatsapp'&&<PremiumPanel title={label(['WhatsApp পাঠানো ও ডেলিভারি','WhatsApp sends & delivery'])} icon={MessageCircle}>
        {facts('whatsapp')}<p className={s.muted}>{periods}</p><WhatsAppDelivery agency={agency} embedded/>
      </PremiumPanel>}
      {tab==='messenger'&&<PremiumPanel title={label(['Messenger সংযোগ','Messenger connection'])} icon={Mail}>
        {facts('messenger')}<dl className={s.facts}>
          <div><dt>{label(['কেন্দ্রীয় Page সংযোগ','Central Page binding'])}</dt><dd>{observation?.controls.facebookEnabled==null?absent:
            observation.controls.facebookEnabled?label(['চালু','Enabled']):label(['বন্ধ','Disabled'])}</dd></div>
          <div><dt>{label(['কেন্দ্রীয় webhook যাচাই · ঢাকা','Central webhook verification · Dhaka'])}</dt><dd>{timestamp(observation?.controls.facebookVerifiedAt)}</dd></div>
        </dl>{leadAds}
      </PremiumPanel>}
      {tab==='website'&&<PremiumPanel title={label(['ওয়েবসাইটের কার্যক্রম','Website activity'])} icon={Globe2}>{facts('website')}</PremiumPanel>}
      {tab==='activity'&&<><PremiumPanel title={label(['চ্যানেলের সাম্প্রতিক কার্যক্রম','Recent channel activity'])} icon={Activity}>{observed}</PremiumPanel>
        {snapshot&&<details><summary>{label(['Meta ডেলিভারি ও পুনঃপ্রক্রিয়াকরণ','Meta delivery & recovery details'])}</summary>
          <div className={s.scroll}><MetaActivityRecords agency={agency} activity={meta}/></div></details>}</>}
      {reportControls}
    </div>
  </div>;
}
