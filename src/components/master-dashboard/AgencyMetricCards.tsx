import type {LucideIcon} from 'lucide-react';
import s from './agency-record-widgets.module.css';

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
