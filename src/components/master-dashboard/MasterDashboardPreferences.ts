'use client';

import {useSyncExternalStore} from 'react';
import type {Language} from '@/lib/master-dashboard/control-center';

const languageKey='probashlink-master-language';
let memoryLanguage:Language|undefined;

function readLanguage():Language{
 if(memoryLanguage)return memoryLanguage;
 try{return localStorage.getItem(languageKey)==='bn'?'bn':'en';}catch{return 'en';}
}
function subscribeLanguage(callback:()=>void){
 const storage=(event:StorageEvent)=>{if(event.key===languageKey||event.key===null){memoryLanguage=undefined;callback();}};
 window.addEventListener(languageKey,callback);
 window.addEventListener('storage',storage);
 return()=>{window.removeEventListener(languageKey,callback);window.removeEventListener('storage',storage);};
}
function setLanguage(next:Language){
 memoryLanguage=next;
 try{localStorage.setItem(languageKey,next);memoryLanguage=undefined;}catch{/* Keep this tab's preference when storage is unavailable. */}
 window.dispatchEvent(new Event(languageKey));
}
const serverLanguage=():Language=>'en';

/** The Master shell and its embedded workflows share one existing preference. */
export function useMasterLanguage(){
 const language=useSyncExternalStore(subscribeLanguage,readLanguage,serverLanguage);
 return {language,setLanguage};
}
