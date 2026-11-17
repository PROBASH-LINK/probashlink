'use client';
import {useCallback, useMemo, useState, useSyncExternalStore} from 'react';
const changed='probashlink-finance-recovery-changed';
const unreadable='__UNREADABLE_RECOVERY_STORAGE__';
function rawValue(key:string){try{return localStorage.getItem(key);}catch{return unreadable;}}
function subscribe(listener:()=>void){window.addEventListener('storage',listener);window.addEventListener(changed,listener);return()=>{window.removeEventListener('storage',listener);window.removeEventListener(changed,listener);};}
/** Durable recovery is external state. A local override retains a confirmed result if storage fails. */
export function usePendingRecovery<T>(key:string,restore:()=>T|null){
  const raw=useSyncExternalStore(subscribe,useCallback(()=>rawValue(key),[key]),()=>null);
  const recovered=useMemo(()=>{if(raw===null)return {pending:null,error:false};try{if(raw===unreadable)throw Error();return {pending:restore(),error:false};}catch{return {pending:null,error:true};}},[raw,restore]);
  const [override,setOverride]=useState<{key:string;raw:string|null;pending:T|null}|null>(null);
  const setPending=useCallback((pending:T|null)=>{setOverride({key,raw:rawValue(key),pending});window.dispatchEvent(new Event(changed));},[key]);
  return {pending:override?.key===key&&override.raw===raw?override.pending:recovered.pending,setPending,error:recovered.error};
}
