'use client';
import {useSyncExternalStore} from 'react';
function subscribe(listener:()=>void){window.addEventListener('popstate',listener);window.addEventListener('hashchange',listener);return()=>{window.removeEventListener('popstate',listener);window.removeEventListener('hashchange',listener);};}
const read=()=>window.location.href;
/** Stable browser URL snapshot with an empty server snapshot for hydration. */
export function useBrowserLocation(){const href=useSyncExternalStore(subscribe,read,()=>null);const url=href?new URL(href):null;return {hostname:url?.hostname??'',search:url?.search??''};}
