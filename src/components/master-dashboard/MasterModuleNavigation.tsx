'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {createContext,useCallback,useContext,useId,useState,type ReactNode} from 'react';
import {MessageCircle,ChartNoAxesCombined,ChevronDown,Stamp,WalletCards,Workflow,Wrench} from 'lucide-react';
import type {CompanyId} from '@/lib/master-dashboard/companies';
import {masterModules,masterModuleHref,masterDestination} from '@/lib/master-dashboard/menu-routes';
import s from './master-dashboard.module.css';
const Scope=createContext<CompanyId|null>(null);
export function useMasterCompany(){return useContext(Scope);}
export function useMasterHref(){const company=useMasterCompany();return useCallback((href:string)=>company?masterDestination(href,company):href,[company]);}
type LinkEvent={defaultPrevented:boolean;target:EventTarget|null};
function scopedModuleLink(event:LinkEvent,company:CompanyId){
 if(event.defaultPrevented)return null;
 const element=event.target as Element|null;
 const anchor=element?.closest?.('a');
 if(!anchor||anchor.hasAttribute('download'))return null;
 const href=anchor.getAttribute('href');if(!href)return null;
 let next:string;
 try{next=masterDestination(href,company);}catch{return null;}
 // A native action may have already scoped the DOM href. Keep intercepting
 // ordinary clicks too: Next Link can still hold the original href in props.
 if(next===href&&!href.startsWith(`/admin/companies/${company}/`))return null;
 return {anchor,next};
}
export function MasterModuleContent({company,children}:{company:CompanyId;children:ReactNode}){
 const router=useRouter();
 const prepareNativeLink=(event:LinkEvent)=>{
  const link=scopedModuleLink(event,company);
  if(link)link.anchor.setAttribute('href',link.next);
 };
 return <Scope.Provider value={company}><div
  onContextMenuCapture={prepareNativeLink}
  onAuxClickCapture={event=>{if(event.button===1)prepareNativeLink(event);}}
  onClickCapture={event=>{
   if(event.button!==0)return;
   const link=scopedModuleLink(event,company);if(!link)return;
   const target=link.anchor.getAttribute('target');
   if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||(target&&target!=='_self')){
    link.anchor.setAttribute('href',link.next);return;
   }
   event.preventDefault();event.stopPropagation();router.push(link.next);
  }}
 >{children}</div></Scope.Provider>;
}
const moduleGroups=[...new Set(masterModules.map(item=>item.group))];
const groupIcons={
 CRM:MessageCircle,
 'Visa & Workflow':Stamp,
 Finance:WalletCards,
 'Team & Operations':Workflow,
 Tools:Wrench,
 'Reports & Settings':ChartNoAxesCombined,
};
type ModuleNavigationProps={
 company:CompanyId;
 module?:string;
 collapsed?:boolean;
 onExpand?:()=>void;
 onNavigate?:()=>void;
};
export default function MasterModuleNavigation({company,module,collapsed=false,onExpand,onNavigate}:ModuleNavigationProps){
 const id=useId();
 const activeGroup=masterModules.find(item=>item.id===module)?.group??null;
 const routeKey=`${company}:${module??''}`;
 const [selection,setSelection]=useState<{routeKey:string;group:string|null}>(()=>({routeKey,group:activeGroup}));
 // A new company/module destination takes precedence over the previous accordion choice.
 const openGroup=selection.routeKey===routeKey?selection.group:activeGroup;
 return <div className={s.moduleNavigation}>
  {moduleGroups.map((group,index)=>{
   const Icon=groupIcons[group];
   const isCurrent=activeGroup===group;
   const isOpen=!collapsed&&openGroup===group;
   const toggleId=`${id}-group-${index}`;
   const panelId=`${id}-panel-${index}`;
   return <div className={s.moduleGroup} key={group}>
    <button
     type="button"
     id={toggleId}
     className={`${s.moduleGroupToggle}${isCurrent?` ${s.moduleGroupCurrent}`:''}${collapsed?` ${s.moduleGroupIconOnly}`:''}`}
     aria-label={collapsed?`Open ${group}`:undefined}
     title={collapsed?group:undefined}
     aria-expanded={isOpen}
     aria-controls={panelId}
     onClick={()=>{
      if(collapsed){onExpand?.();setSelection({routeKey,group});}
      else setSelection({routeKey,group:isOpen?null:group});
     }}
    >
     <Icon size={18} aria-hidden="true"/>
     {!collapsed&&<><span>{group}</span><ChevronDown size={14} className={s.moduleGroupChevron} aria-hidden="true"/></>}
    </button>
    <div id={panelId} className={s.moduleGroupItems} aria-labelledby={toggleId} hidden={!isOpen}>
     {masterModules.filter(item=>item.group===group&&(item.id!=='work-categories'||company==='mahmuda'||company==='ayman')).map(item=>item[company]!==null?
      <Link className={s.moduleLink} prefetch={false} onNavigate={()=>onNavigate?.()} aria-current={module===item.id?'page':undefined} key={item.id} href={masterModuleHref(company,item.id)}>{item.label}</Link>:
      <span className={s.unavailableModule} key={item.id}>{item.label}<small>Not connected for this agency</small></span>
     )}
    </div>
   </div>;
  })}
 </div>;
}
