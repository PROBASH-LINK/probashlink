'use client';

import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {connectedMedicalDevices,medicalBrowserRequest,type MedicalBrowserState} from './medical-browser-client';

type MedicalBrowserContextValue={
 available:boolean;state:MedicalBrowserState|null;connected:boolean;loading:boolean;busy:boolean;error:string;
 refresh:()=>Promise<void>;revoke:(deviceId:string)=>Promise<void>;
};
const MedicalBrowserContext=createContext<MedicalBrowserContextValue>({available:false,state:null,connected:false,loading:false,busy:false,error:'',refresh:async()=>{},revoke:async()=>{}});
export const useMedicalBrowser=()=>useContext(MedicalBrowserContext);

/** The isolated Chrome content script owns pairing and presence. This provider
 * only marks a Master page and reads authenticated connection status. It never
 * receives reports, holds extension keys or refreshes a device's presence. */
export default function MedicalBrowserBridge({children}:{children:ReactNode}) {
 const [state,setState]=useState<MedicalBrowserState|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [observedAt,setObservedAt]=useState(0);
 const alive=useRef(false),reading=useRef(false),mutating=useRef(false);
 const readAbort=useRef<AbortController|null>(null),writeAbort=useRef<AbortController|null>(null);
 const refresh=useCallback(async()=>{
  if(reading.current||mutating.current)return;
  reading.current=true;
  const abort=new AbortController();readAbort.current=abort;
  try{
   const next=await medicalBrowserRequest({signal:abort.signal});
   if(alive.current&&!abort.signal.aborted){setState(next);setError('');setObservedAt(Date.now());}
  }catch(issue){
   if(alive.current&&!abort.signal.aborted){setState(null);setError(issue instanceof Error?issue.message:'Chrome সংযোগ যাচাই করা যায়নি।');setObservedAt(Date.now());}
  }finally{reading.current=false;if(readAbort.current===abort)readAbort.current=null;if(alive.current)setLoading(false);}
 },[]);
 useEffect(()=>{
  alive.current=true;
  const initial=window.setTimeout(()=>void refresh(),0);
  const timer=window.setInterval(()=>{setObservedAt(Date.now());void refresh();},30_000);
  const wake=()=>void refresh();
  window.addEventListener('online',wake);window.addEventListener('pageshow',wake);window.addEventListener('focus',wake);
  return()=>{alive.current=false;window.clearTimeout(initial);window.clearInterval(timer);readAbort.current?.abort();writeAbort.current?.abort();window.removeEventListener('online',wake);window.removeEventListener('pageshow',wake);window.removeEventListener('focus',wake);};
 },[refresh]);
 const revoke=useCallback(async(deviceId:string)=>{
  if(mutating.current)return;
  mutating.current=true;readAbort.current?.abort();setBusy(true);setError('');
  const abort=new AbortController();writeAbort.current=abort;
  try{
   const next=await medicalBrowserRequest({revokeDeviceId:deviceId,signal:abort.signal});
   if(alive.current&&!abort.signal.aborted){setState(next);setObservedAt(Date.now());}
  }catch(issue){if(alive.current&&!abort.signal.aborted){setState(null);setError(issue instanceof Error?issue.message:'Chrome সংযোগের ফল পাওয়া যায়নি।');}}
  finally{mutating.current=false;if(writeAbort.current===abort)writeAbort.current=null;if(alive.current){setBusy(false);void refresh();}}
 },[refresh]);
 const connected=connectedMedicalDevices(state,observedAt).length>0;
 return <MedicalBrowserContext.Provider value={{available:true,state,connected,loading,busy,error,refresh,revoke}}>
  <span hidden data-probashlink-medical-master="v1" aria-hidden="true"/>
  {children}
 </MedicalBrowserContext.Provider>;
}
