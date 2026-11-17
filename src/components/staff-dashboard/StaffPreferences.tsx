'use client';
import {useSyncExternalStore} from 'react';

export type StaffLanguage='bn'|'en';
const storageKey='probashlink-staff-language';
const changedEvent='probashlink-staff-language-changed';
let memoryLanguage:StaffLanguage|undefined;

function readLanguage():StaffLanguage {
  if(memoryLanguage)return memoryLanguage;
  try{return localStorage.getItem(storageKey)==='en'?'en':'bn';}catch{return 'bn';}
}
function subscribe(callback:()=>void){
  const storage=(event:StorageEvent)=>{if(event.key===storageKey||event.key===null){memoryLanguage=undefined;callback();}};
  window.addEventListener(changedEvent,callback);
  window.addEventListener('storage',storage);
  return()=>{window.removeEventListener(changedEvent,callback);window.removeEventListener('storage',storage);};
}
function setLanguage(value:StaffLanguage){
  if(value!=='bn'&&value!=='en')return;
  memoryLanguage=value;
  try{localStorage.setItem(storageKey,value);memoryLanguage=undefined;}catch{/* Keep the preference for this tab when storage is unavailable. */}
  window.dispatchEvent(new Event(changedEvent));
}
const serverLanguage=():StaffLanguage=>'bn';

/** Shared by the shell and overview; changing language does not reset company data. */
export function useStaffLanguage():{language:StaffLanguage;setLanguage:(value:StaffLanguage)=>void}{
  const language=useSyncExternalStore(subscribe,readLanguage,serverLanguage);
  return {language,setLanguage};
}
