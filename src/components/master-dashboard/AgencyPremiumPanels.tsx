'use client';

import {useContext,type KeyboardEvent,type ReactNode} from 'react';
import type {LucideIcon} from 'lucide-react';
import {Cell,Pie,PieChart} from 'recharts';
import {AgencyLanguage} from './AgencyAccordion';
import s from './agency-record-widgets.module.css';

export type AccessTab='users'|'roles'|'permissions'|'approvals';
export type DatabaseTab='mappings'|'totals'|'health'|'backup';

type Metric={label:string;value:string;icon:LucideIcon;hint?:string;onClick?:()=>void};
export function PremiumKpis({items}:{items:readonly Metric[]}) {
  return <div className={s.kpis}>{items.map(({label,value,icon:Icon,hint,onClick})=>{
    const content=<><span className={s.metricIcon}><Icon size={22} aria-hidden="true"/></span>
      <span className={s.metricText}><span className={s.metricLabel}>{label}</span>
        <strong className={s.metricValue} data-text={value.length>7||undefined}>{value}</strong>
        {hint&&<small>{hint}</small>}
      </span></>;
    return onClick?<button key={label} className={s.metric} type="button" onClick={onClick}>{content}</button>:
      <div key={label} className={s.metric}>{content}</div>;
  })}</div>;
}

type Tab<T>={id:T;label:string;icon:LucideIcon};
export function PremiumTabs<T extends string>({tabs,value,onChange,label,idPrefix}:{
  tabs:readonly Tab<T>[];value:T;onChange:(id:T)=>void;label:string;idPrefix:string;
}) {
  function navigate(event:KeyboardEvent<HTMLButtonElement>,index:number) {
    let next;
    switch(event.key) {
      case 'ArrowRight': next=(index+1)%tabs.length; break;
      case 'ArrowLeft': next=(index+tabs.length-1)%tabs.length; break;
      case 'Home': next=0; break;
      case 'End': next=tabs.length-1; break;
      default:return;
    }
    event.preventDefault();
    onChange(tabs[next].id);
    document.getElementById(idPrefix+'-tab-'+tabs[next].id)?.focus();
  }
  return <div role="tablist" aria-label={label} className={s.tabs}>{tabs.map(({id,label,icon:Icon},index)=>
    <button type="button" role="tab" key={id} id={idPrefix+'-tab-'+id} tabIndex={value===id?0:-1}
      aria-selected={value===id} aria-controls={value===id?idPrefix+'-panel-'+id:undefined}
      onClick={()=>onChange(id)} onKeyDown={e=>navigate(e,index)}>
      <Icon size={16} aria-hidden="true"/><span>{label}</span>
    </button>)}</div>;
}

export function PremiumPanel({title,icon:Icon,children}:{title:string;icon?:LucideIcon;children:ReactNode}) {
  return <section className={s.panel}><h4 className={s.panelTitle}>{Icon&&<Icon size={15} aria-hidden="true"/>}{title}</h4>{children}</section>;
}

type Segment={label:string;value:number;color:string};
export function PremiumDonut({segments,value,caption,emptyLabel,legend}:{
  segments:readonly Segment[];value:string;caption:string;emptyLabel:string;legend?:ReactNode;
}) {
  const locale=useContext(AgencyLanguage)==='bn'?'bn-BD':'en-GB';
  const slices=segments.filter(segment=>Number.isFinite(segment.value)&&segment.value>0);
  const total=slices.reduce((sum,slice)=>sum+slice.value,0);
  if(!total) return <div className={s.donutLayout}><p className={s.donutEmpty}>{emptyLabel}</p>{legend}</div>;
  const numbers=new Intl.NumberFormat(locale);
  const percentages=new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:0});
  return <div className={s.donutLayout}>
    <div className={s.donut}>
      <div aria-hidden="true"><PieChart width={100} height={100} accessibilityLayer={false}>
        <Pie data={slices} dataKey="value" nameKey="label" cx="50%" cy="50%" innerRadius={36} outerRadius={48}
          startAngle={90} endAngle={-270} stroke="none" isAnimationActive={false}>
          {slices.map(slice=><Cell key={slice.label} fill={slice.color}/>)}
        </Pie>
      </PieChart></div>
      <span className={s.donutCenter}><strong>{value}</strong><small>{caption}</small></span>
    </div>
    {legend??<ul className={s.legend}>{slices.map(({label,color,value:amount})=>
      <li key={label}><i aria-hidden="true" style={{backgroundColor:color}}/><span>{label}</span>
        <strong>{numbers.format(amount)} <small>({percentages.format(amount/total)})</small></strong></li>)}</ul>}
  </div>;
}
