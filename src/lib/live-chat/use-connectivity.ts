'use client';
import {useSyncExternalStore} from 'react';
const listeners=new Set<()=>void>();
const snapshot=()=>navigator.onLine!==false;
const serverSnapshot=()=>true;
const notify=()=>{for(const listener of listeners)listener();};
function subscribe(listener:()=>void){
 if(!listeners.size){window.addEventListener('online',notify);window.addEventListener('offline',notify);}
 listeners.add(listener);
 return()=>{listeners.delete(listener);if(!listeners.size){window.removeEventListener('online',notify);window.removeEventListener('offline',notify);}};
}
/** Connectivity is advisory. Reconnecting refreshes reads elsewhere, never sends. */
export function useConnectivity(){return useSyncExternalStore(subscribe,snapshot,serverSnapshot);}
