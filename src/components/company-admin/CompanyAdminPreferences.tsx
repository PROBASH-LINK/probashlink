'use client';
import {createContext,useContext,useSyncExternalStore,type ReactNode} from 'react';

export type CompanyAdminLanguage='bn'|'en';
type LanguagePreference={language:CompanyAdminLanguage;setLanguage:(value:CompanyAdminLanguage)=>void};
const LanguageOverride=createContext<LanguagePreference|null>(null);

/** An embedded workspace can follow its owning shell without changing Company preferences. */
export function CompanyAdminLanguageProvider({value,children}:{value:LanguagePreference;children:ReactNode}){
  return <LanguageOverride.Provider value={value}>{children}</LanguageOverride.Provider>;
}
const storageKey='probashlink-company-admin-language';
const changedEvent='probashlink-company-admin-language-changed';
let memoryLanguage:CompanyAdminLanguage|undefined;

function readLanguage():CompanyAdminLanguage {
  if(memoryLanguage)return memoryLanguage;
  try{return localStorage.getItem(storageKey)==='en'?'en':'bn';}catch{return 'bn';}
}
function subscribe(callback:()=>void){
  const storage=(event:StorageEvent)=>{if(event.key===storageKey||event.key===null){memoryLanguage=undefined;callback();}};
  window.addEventListener(changedEvent,callback);
  window.addEventListener('storage',storage);
  return()=>{window.removeEventListener(changedEvent,callback);window.removeEventListener('storage',storage);};
}
function setLanguage(value:CompanyAdminLanguage){
  if(value!=='bn'&&value!=='en')return;
  memoryLanguage=value;
  try{localStorage.setItem(storageKey,value);memoryLanguage=undefined;}catch{/* Keep the preference for this tab when storage is unavailable. */}
  window.dispatchEvent(new Event(changedEvent));
}
const serverLanguage=():CompanyAdminLanguage=>'bn';

/** Shared by the shell and overview; changing language does not reset company data. */
export function useCompanyAdminLanguage():LanguagePreference{
  const override=useContext(LanguageOverride);
  const language=useSyncExternalStore(subscribe,readLanguage,serverLanguage);
  return override??{language,setLanguage};
}
