'use client';
import {useSyncExternalStore} from 'react';
const key='probashlink-master-language';
const subscribe=(fn:()=>void)=>{window.addEventListener(key,fn);window.addEventListener('storage',fn);return()=>{window.removeEventListener(key,fn);window.removeEventListener('storage',fn);};};
export function useFinanceLanguage(){const language=useSyncExternalStore(subscribe,()=>localStorage.getItem(key)==='en'?'en':'bn',()=> 'bn');return {language,t:(bn:string,en:string)=>language==='en'?en:bn,setLanguage:(value:'bn'|'en')=>{localStorage.setItem(key,value);window.dispatchEvent(new Event(key));}};}
