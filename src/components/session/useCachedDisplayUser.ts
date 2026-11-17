'use client';
import {useMemo, useSyncExternalStore} from 'react';
export type CachedDisplayUser={id?:string|number;name?:string;username?:string;role?:string;is_remote?:boolean};
const unavailable='__DISPLAY_CACHE_UNAVAILABLE__';
function readCache(){try{return localStorage.getItem('currentUser')??'';}catch{return unavailable;}}
function subscribe(listener:()=>void){window.addEventListener('storage',listener);window.addEventListener('focus',listener);return()=>{window.removeEventListener('storage',listener);window.removeEventListener('focus',listener);};}
/** Legacy UI display metadata only. This cache never establishes server authorization. */
export function useCachedDisplayUser(){
  const raw=useSyncExternalStore(subscribe,readCache,()=>null);
  return useMemo(()=>{if(raw===null)return {ready:false,user:null,error:false};try{if(raw===unavailable)throw Error();const value:unknown=raw?JSON.parse(raw):null;if(!value||typeof value!=='object')return {ready:true,user:null,error:false};const row=value as Record<string,unknown>;const user:CachedDisplayUser={id:typeof row.id==='string'||typeof row.id==='number'?row.id:undefined,name:typeof row.name==='string'?row.name:undefined,username:typeof row.username==='string'?row.username:undefined,role:typeof row.role==='string'?row.role:undefined,is_remote:typeof row.is_remote==='boolean'?row.is_remote:undefined};return {ready:true,user,error:false};}catch{return {ready:true,user:null,error:true};}},[raw]);
}
