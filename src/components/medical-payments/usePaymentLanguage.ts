'use client';

import {useSyncExternalStore} from 'react';

export type PaymentLanguage='bn'|'en';
const key='probashlink-master-language';
let memoryLanguage:PaymentLanguage|undefined;
function readLanguage():PaymentLanguage{
 if(memoryLanguage)return memoryLanguage;
 try{return localStorage.getItem(key)==='en'?'en':'bn';}catch{return 'bn';}
}
function subscribe(callback:()=>void){
 const storage=(event:StorageEvent)=>{if(event.key===key||event.key===null){memoryLanguage=undefined;callback();}};
 window.addEventListener(key,callback);window.addEventListener('storage',storage);
 return()=>{window.removeEventListener(key,callback);window.removeEventListener('storage',storage);};
}
function setLanguage(language:PaymentLanguage){
 memoryLanguage=language;
 try{localStorage.setItem(key,language);memoryLanguage=undefined;}catch{/* Keep the selection in this page when storage is unavailable. */}
 window.dispatchEvent(new Event(key));
}
export function usePaymentLanguage(){
 const language=useSyncExternalStore(subscribe,readLanguage,()=> 'bn' as PaymentLanguage);
 return {language,setLanguage,t:(bn:string,en:string)=>language==='bn'?bn:en};
}
