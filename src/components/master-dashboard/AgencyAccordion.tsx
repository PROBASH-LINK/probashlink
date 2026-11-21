'use client';

import {createContext,useContext,type ComponentPropsWithRef,type ReactNode} from 'react';
import {ChevronDown,type LucideIcon} from 'lucide-react';
import type {Language} from '@/lib/master-dashboard/control-center';
import s from './agency-dashboard.module.css';
import layout from './agency-management.module.css';

export type AgencyLabel = readonly [bn:string,en:string];
export const AgencyLanguage = createContext<Language>('bn');

export function useAgencyLabel() {
  const index = useContext(AgencyLanguage)==='bn' ? 0 : 1;
  return (label:AgencyLabel) => label[index];
}

type Props = ComponentPropsWithRef<'details'> & {
  label:AgencyLabel;
  icon:LucideIcon;
  featured?:boolean;
  subtitle?:AgencyLabel;
  statusLine?:string;
  expanded?:boolean;
  actionsInPanel?:boolean;
  quickActions?:ReactNode;
};

export default function AgencyAccordion({label,icon:Icon,featured,className,children,subtitle,statusLine,expanded,quickActions,actionsInPanel,...details}:Props) {
  const translate = useAgencyLabel();
  const actions=quickActions&&<div className={layout.actionBar}>
    {statusLine&&<p className={`${s.sectionCopy} ${layout.statusLine}`}>{statusLine}</p>}
    {quickActions}
  </div>;
  const content=<><summary className={s.summary}>
      <span className={s.sectionIcon}><Icon size={17} aria-hidden="true"/></span>
      <span>{translate(label)}{subtitle&&<span className={`${s.sectionCopy} ${layout.subtitle}`}>{translate(subtitle)}</span>}</span>
      <ChevronDown className={s.chevron} size={19} aria-hidden="true"/>
    </summary>
    {expanded&&!actionsInPanel&&actions}
    <div className={s.accordionBody}>{children}</div>
  </>;
  const frame=[s.accordion,className].filter(Boolean).join(' ');
  if(quickActions) return <section className={frame}>
    <details {...details} data-featured={featured||undefined}>{content}</details>
    {!expanded&&actions}
  </section>;
  return <details {...details} className={frame} data-featured={featured||undefined}>{content}</details>;
}
