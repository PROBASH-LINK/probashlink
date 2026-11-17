'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {createContext,useContext,useId,useState,type ReactNode} from 'react';
import {ChartNoAxesCombined,ChevronDown,Stamp,WalletCards,Workflow,Wrench} from 'lucide-react';
import type {CompanyId} from '@/lib/master-dashboard/companies';
import {masterModules,masterModuleHref,masterDestination} from '@/lib/master-dashboard/menu-routes';
import s from './master-dashboard.module.css';
const Scope=createContext<CompanyId|null>(null);
export function useMasterHref(){const company=useContext(Scope);return (href:string)=>company?masterDestination(href,company):href;}
export function MasterModuleContent({company,children}:{company:CompanyId;children:ReactNode}){
 const router=useRouter();
 return <Scope.Provider value={company}><div onClickCapture={event=>{
  if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const target=(event.target as Element).closest('a');
  if(!target||target.target||target.hasAttribute('download'))return;
  const href=target.getAttribute('href');if(!href)return;
  const next=masterDestination(href,company);if(next===href)return;
  event.preventDefault();event.stopPropagation();router.push(next);
 }}>{children}</div></Scope.Provider>;
}
const moduleGroups=[...new Set(masterModules.map(item=>item.group))];
const groupIcons={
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
     {masterModules.filter(item=>item.group===group&&(item.id!=='workflow'||company==='alislah')&&(item.id!=='work-categories'||company==='mahmuda'||company==='ayman')).map(item=>item[company]!==null?
      <Link className={s.moduleLink} prefetch={false} onNavigate={()=>onNavigate?.()} aria-current={module===item.id?'page':undefined} key={item.id} href={masterModuleHref(company,item.id)}>{item.label}</Link>:
      <span className={s.unavailableModule} key={item.id}>{item.label}<small>Not connected for this company</small></span>
     )}
    </div>
   </div>;
  })}
 </div>;
}
