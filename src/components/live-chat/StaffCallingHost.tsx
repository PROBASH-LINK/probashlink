'use client';
import {createContext,useCallback,useContext,useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import dynamic from 'next/dynamic';
import {usePathname} from 'next/navigation';
import {callingWorkspace,callUuid} from '@/lib/live-chat/human-calling';

import {callingPathCompany,type CallingCompany} from '@/lib/live-chat/calling-company';

const Center=dynamic(()=>import('./WhatsAppCallingCenter').then(m=>m.WhatsAppCallingCenter),{ssr:false});
type Target={conversation:string|null;name:string;company?:CallingCompany;pathname:string};
const TargetContext=createContext<((value:Target|null)=>void)|null>(null);
export type CallingLauncherState={company:CallingCompany;available:boolean;opened:boolean;callCount:number;talking:boolean};
export type CallingLauncherContextValue=CallingLauncherState&{open:(afterMenu?:boolean)=>void};
export const CallingLauncherContext=createContext<CallingLauncherContextValue|null>(null);
export const useCallingLauncherState=()=>useContext(CallingLauncherContext);
const readOnlyPreview=process.env.NODE_ENV==='development'&&process.env.NEXT_PUBLIC_SUPABASE_URL==='http://127.0.0.1:54329';
/** One host survives internal dashboard navigation; there is never one peer per chat view. */
export function StaffCallingHost({children,allowThawabetCalling}:{children:ReactNode;allowThawabetCalling:boolean}){
 const parent=useContext(TargetContext);
 const pathname=usePathname()||'', [target,setTarget]=useState<Target|null>(null);
 // A target from the previous route must never select the next company's host.
 const currentTarget=target?.pathname===pathname?target:null;
 const company=currentTarget?.company??callingPathCompany(pathname);
 const enabled=callingWorkspace(pathname)&&!readOnlyPreview&&(company!=='thawabet'||allowThawabetCalling);
 const activeScope=enabled?company:null;
 const [scope,setScope]=useState(activeScope);
 const [published,setPublished]=useState<CallingLauncherState|null>(null);
 const pendingOpen=useRef<ReturnType<typeof setTimeout>|null>(null);
 if(scope!==activeScope){setScope(activeScope);setPublished(null);}
 useEffect(()=>()=>{if(pendingOpen.current!==null){clearTimeout(pendingOpen.current);pendingOpen.current=null;}},[activeScope]);
 const open=useCallback((afterMenu=false)=>{
  if(pendingOpen.current!==null)clearTimeout(pendingOpen.current);
  const dispatch=()=>{pendingOpen.current=null;window.dispatchEvent(new Event('alislah-call-open'));};
  // This timer belongs to the persistent host, not the menu being dismissed.
  if(afterMenu)pendingOpen.current=setTimeout(dispatch,0);else dispatch();
 },[]);
 const publish=useCallback((state:CallingLauncherState)=>{
  setPublished(previous=>previous?.company===state.company&&previous.available===state.available&&previous.opened===state.opened&&previous.callCount===state.callCount&&previous.talking===state.talking?previous:state);
 },[]);
 const launcher=useMemo(()=>enabled&&published?.company===company?{...published,open}:null,[enabled,published,company,open]);
 if(parent)return <>{children}</>;
 return <TargetContext.Provider value={setTarget}><CallingLauncherContext.Provider value={launcher}>{children}{enabled&&<Center key={company} company={company} conversation={currentTarget?.conversation??null} name={currentTarget?.name??''} onLauncherStateChange={publish}/>}</CallingLauncherContext.Provider></TargetContext.Provider>;
}
export function WhatsAppCallTarget({conversation,name,company}:{conversation:string|null;name:string;company?:CallingCompany}){
 const setTarget=useContext(TargetContext);
 const pathname=usePathname()||'';
 useLayoutEffect(()=>{setTarget?.({conversation:callUuid(conversation)?conversation:null,name,company,pathname});return()=>setTarget?.(null);},[conversation,name,company,pathname,setTarget]);
 return null;
}
