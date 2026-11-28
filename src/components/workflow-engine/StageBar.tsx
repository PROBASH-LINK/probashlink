'use client';
import type {StageCount} from '@/lib/workflow-engine/contracts';
import {useBoardText} from './shared';
import s from './workflow-engine.module.css';

const segments=[
 {key:'pending',tone:'pending',bn:'অপেক্ষমাণ',en:'Pending'},
 {key:'scheduled',tone:'scheduled',bn:'নির্ধারিত',en:'Scheduled'},
 {key:'inProgress',tone:'progress',bn:'চলছে',en:'In progress'},
 {key:'done',tone:'done',bn:'সম্পন্ন',en:'Done'},
 {key:'failed',tone:'failed',bn:'ব্যর্থ',en:'Failed'},
 {key:'notApplicable',tone:'na',bn:'প্রযোজ্য নয়',en:'Not applicable'},
] as const;

/** One stage's passports as a 100% bar split by status. Statuses are independent per stage: a bar is never a funnel. */
export default function StageBar({count,small}:{count:StageCount|undefined;small?:boolean}){
 const {t,n}=useBoardText();
 const total=count?segments.reduce((sum,seg)=>sum+count[seg.key],0):0;
 if(!count||total===0)return <span className={s.barEmpty} data-small={small?'':undefined}/>;
 const label=segments.filter(seg=>count[seg.key]>0).map(seg=>`${t(seg.bn,seg.en)} ${n(count[seg.key])}`).join(', ');
 return <span className={s.bar} data-small={small?'':undefined} role="img" aria-label={label} title={label}>
  {segments.filter(seg=>count[seg.key]>0).map(seg=><i key={seg.key} data-tone={seg.tone} style={{flexGrow:count[seg.key]}}/>)}
 </span>;
}

export function StageLegend(){
 const {t}=useBoardText();
 return <div className={s.legend} aria-hidden="true">{segments.map(seg=><span key={seg.key}><b data-tone={seg.tone}/>{t(seg.bn,seg.en)}</span>)}</div>;
}
