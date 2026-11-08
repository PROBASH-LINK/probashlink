'use client';
import Link from 'next/link';
import {usePathname,useSearchParams} from 'next/navigation';
import {useEffect,useRef} from 'react';
import {FileText,LayoutDashboard,Wallet,PhoneCall,Workflow,type LucideIcon} from 'lucide-react';
import {activeModule as defaultActive,moduleHref as defaultHref,navigationGroups as defaultGroups,visibleModules as defaultVisible} from './modules';
import css from './group-navigation.module.css';
export type ManagementProfile={id:string|number;name:string;username?:string;role?:string;image?:string};
export type NavigationCounts={unread:number|null;overdue:number|null;newLeads:number|null;groupUnread:number|null;total:number|null;passportsThisMonth?:number|null;receiptsPending?:number|null};
const icons:Record<string,LucideIcon>={overview:LayoutDashboard,leads:PhoneCall,passports:FileText,workflow:Workflow,finance:Wallet};
export type NavigationAdapter={key:string;queryKey:string;activeModule:typeof defaultActive;moduleHref:typeof defaultHref;navigationGroups:typeof defaultGroups;visibleModules:typeof defaultVisible};
export default function ManagementNavigation({currentUser,closeSidebar,compact=false,workspace,counts={unread:null,overdue:null,newLeads:null,groupUnread:null,total:null}}:{currentUser:ManagementProfile;closeSidebar:()=>void;compact?:boolean;counts?:NavigationCounts;workspace?:NavigationAdapter}){
 const {activeModule=defaultActive,moduleHref=defaultHref,navigationGroups=defaultGroups,visibleModules=defaultVisible}=workspace??{};
 const pathname=usePathname(),searchParams=useSearchParams(),view=searchParams.get(workspace?.queryKey??'view'),current=activeModule(pathname,view);
 const key=`${workspace?.key??'alislah'}-nav-groups:${currentUser.id}`;
 const root=useRef<HTMLElement>(null);
 const available=visibleModules(currentUser);
 useEffect(()=>{try{const y=Number(sessionStorage.getItem(`${key}:scroll`)||0);if(root.current)root.current.scrollTop=y;}catch{}},[pathname,view,key]);
 return <nav ref={root} className={css.navigation} data-compact={compact} aria-label="Workspace modules" onScroll={e=>{try{sessionStorage.setItem(`${key}:scroll`,String(e.currentTarget.scrollTop));}catch{}}}>
 {navigationGroups.map(group=>{
 const item=available.find(item=>group.paths.includes(item[1]));if(!item)return null;
 const Icon=icons[group.id]||FileText;
 const label=currentUser.role==='Operations'&&group.id==='workflow'?'PP workflow':group.label;
 const count=group.id==='leads'?counts.total:group.id==='passports'?counts.passportsThisMonth:group.id==='finance'?counts.receiptsPending:null;
 const badgeLabel=group.id==='passports'?'passports this month':group.id==='finance'?'pending receipts':'pending items';
 const attentionLabel=group.id==='leads'&&(workspace?.key==='mahmuda'||workspace?.key==='ayman')?`${count==null?'Pending attention count not yet available':`${count} pending attention items`}: unread messages, new leads, overdue follow-ups and unread team messages`:undefined;
 return <Link className={css.mainLink} key={group.id} href={moduleHref(item[1])} aria-label={attentionLabel?`${label}. ${attentionLabel}`:label} aria-current={item[1]===current?.[1]?'page':undefined} title={attentionLabel??(compact?label:undefined)} onClick={closeSidebar}><Icon size={19}/>{!compact&&<span>{label}</span>}{count!=null&&(count>0||group.id!=='leads'||(workspace?.key==='mahmuda'||workspace?.key==='ayman'))&&<small className={css.chatCount} aria-label={`${count} ${badgeLabel}`}>{count.toLocaleString()}</small>}</Link>;
 })}
 
 </nav>;
}
