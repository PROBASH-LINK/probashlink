'use client';

import {useEffect,useSyncExternalStore} from 'react';

const railEvent='probashlink:rail';
function subscribe(notify:()=>void) {
  window.addEventListener(railEvent,notify);
  return ()=>window.removeEventListener(railEvent,notify);
}
const transient=new Map<string,boolean>();
export function useCollapsedRail(role:'master'|'founder') {
  const key='probashlink.rail.'+role;
  function read() {
    try{return sessionStorage.getItem(key)==='collapsed';}
    catch{return transient.get(key)??false;}
  }
  const collapsed=useSyncExternalStore(subscribe,read,()=>false);
  function toggle() {
    const next=!read();
    transient.set(key,next);
    try{sessionStorage.setItem(key,next?'collapsed':'expanded');}catch{}
    window.dispatchEvent(new Event(railEvent));
  }
  return [collapsed,toggle] as const;
}

export default function AuroraNavigation() {
  useEffect(()=>{
    const root=document.documentElement;
    let timer:number|undefined;
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    let scroller:EventTarget|null=document;
    let lastY=window.scrollY;
    function reveal(){delete root.dataset.auroraScrolling;}
    function scroll(event:Event) {
      const target=event.target;
      if(target!==document && !(target instanceof HTMLElement && target.matches('main,[data-workspace-scroll]'))) return;
      if(motion.matches)return;
      const y=target instanceof HTMLElement?target.scrollTop:window.scrollY;
      if(target!==scroller){scroller=target;lastY=y;reveal();return;}
      const delta=y-lastY;
      if(Math.abs(delta)<2)return;
      lastY=y;
      if(y>60&&delta>0)root.dataset.auroraScrolling='true';
      else reveal();
      window.clearTimeout(timer);
      timer=window.setTimeout(reveal,170);
    }
    motion.addEventListener('change',reveal);
    document.addEventListener('scroll',scroll,{passive:true,capture:true});
    return ()=>{motion.removeEventListener('change',reveal);document.removeEventListener('scroll',scroll,true);window.clearTimeout(timer);reveal();};
  },[]);
  return null;
}
