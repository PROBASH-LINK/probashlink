'use client';
import {useSyncExternalStore} from 'react';

export type OperationsLanguage='bn'|'en';
const storageKey='probashlink-operations-language';
const changedEvent='probashlink-operations-language-changed';
let memoryLanguage:OperationsLanguage|undefined;

function readLanguage():OperationsLanguage {
  if(memoryLanguage)return memoryLanguage;
  try{return localStorage.getItem(storageKey)==='en'?'en':'bn';}catch{return 'bn';}
}
function subscribe(callback:()=>void){
  const storage=(event:StorageEvent)=>{if(event.key===storageKey||event.key===null){memoryLanguage=undefined;callback();}};
  window.addEventListener(changedEvent,callback);
  window.addEventListener('storage',storage);
  return()=>{window.removeEventListener(changedEvent,callback);window.removeEventListener('storage',storage);};
}
function setLanguage(value:OperationsLanguage){
  if(value!=='bn'&&value!=='en')return;
  memoryLanguage=value;
  try{localStorage.setItem(storageKey,value);memoryLanguage=undefined;}catch{/* Keep the preference for this tab when storage is unavailable. */}
  window.dispatchEvent(new Event(changedEvent));
}
const serverLanguage=():OperationsLanguage=>'bn';

/** Shared by the shell and overview; changing language does not reset company data. */
export function useOperationsLanguage():{language:OperationsLanguage;setLanguage:(value:OperationsLanguage)=>void}{
  const language=useSyncExternalStore(subscribe,readLanguage,serverLanguage);
  return {language,setLanguage};
}
