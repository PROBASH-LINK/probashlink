'use client';

import {useEffect,useState,type ReactNode} from 'react';
import {flushSync} from 'react-dom';
import {usePathname} from 'next/navigation';
import {useQueryClient} from '@tanstack/react-query';
import {createClient} from '@/utils/supabase/client';
import {isIsolatedCompanyId} from '@/lib/companies/catalog';
import {isMasterOperationsPath} from '@/lib/medical/operations-preview';

function scopeEndpoint(path:string) {
  if (path === '/marketing-dashboard') return '/api/marketing-dashboard/context';
  if (path === '/staff-dashboard') return '/api/staff-dashboard/context';
  if (path === '/agency-invitations') return '/api/agency-admin/invitations';
  if (/^\/agency-admin(?:\/|$)/.test(path)) return '/api/agency-admin/context';
  if (/^\/central(?:\/|$)/.test(path)) return '/api/central/assignments';
  if (/^\/grand-master(?:\/|$)/.test(path)) return '/api/auth/profile?view=grand-master-scope';
  if (/^\/admin(?:\/|$)/.test(path)) return '/api/auth/profile?view=master-scope';
  if (/^\/management\/dashboard(?:\/|$)/.test(path)) return '/api/auth/profile?portal=management&view=workspace-scope';
  const company=path.match(/^\/management\/agencies\/([^/]+)(?:\/|$)/)?.[1];
  return isIsolatedCompanyId(company) ? '/api/auth/profile?view=workspace-scope&company='+company : null;
}

/** Re-enter the normal server access checks when an open workspace changes hands. */
export default function WorkspaceSessionBoundary({children,scope:workspaceScope,allowMedicalOperationsFixture=false}:{children:ReactNode;scope?:'ksa';allowMedicalOperationsFixture?:boolean}) {
  const pathname=usePathname()??'', endpoint=workspaceScope==='ksa'?'/api/auth/profile?portal=ksa&view=workspace-scope':scopeEndpoint(pathname);
  const cache=useQueryClient();
  const [leaving,setLeaving]=useState(false);
  useEffect(()=>{
    if(!endpoint)return;
    // Only the opted-in Medical fixture pages use their own purpose-bound session.
    // The page and its API independently check the server-side loopback gate.
    if(allowMedicalOperationsFixture&&isMasterOperationsPath(pathname)&&
      ['localhost:3000','127.0.0.1:3000'].includes(window.location.host))return;
    let active=true, navigating=false, sessionUser:string|null|undefined, scope:string|undefined;
    let inFlight:AbortController|undefined, unsubscribe:(()=>void)|undefined;
    function leave(login:boolean, workspaceHome?:string){
      if(!active||navigating)return;
      navigating=true;
      inFlight?.abort();
      flushSync(()=>setLeaving(true));
      cache.clear();
      try {
        for(const key of ['currentUser','ksaUser','escalatedLeads'])localStorage.removeItem(key);
      } catch { /* Access to device storage can be disabled. */ }
      if(login)window.location.replace(endpoint?.endsWith('grand-master-scope')?'/login?workspace=grand-master':'/login');
      else if(workspaceHome)window.location.replace(workspaceHome);
      else window.location.reload();
    }
    async function verify(){
      if(!active||navigating||inFlight||document.visibilityState==='hidden')return;
      const controller=new AbortController();inFlight=controller;
      try{
        const query=new URLSearchParams(window.location.search);
        const platform=pathname==='/admin' && (query.has('section') || !['view','company','scope'].some(key=>query.has(key)));
        const activeEndpoint=platform?'/api/auth/profile?view=platform-scope':endpoint!;
        const r=await fetch(activeEndpoint,{cache:'no-store',credentials:'same-origin',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});
        if(!active||controller.signal.aborted)return;
        if(r.status===401||r.status===403){leave(r.status===401||workspaceScope!=='ksa'&&!endpoint!.endsWith('grand-master-scope'));return;}
        if(!r.ok)return;
        const v=await r.json();
        if(!active||controller.signal.aborted||!v||typeof v.userId!=='string'||typeof v.binding!=='string')return;
        const next=JSON.stringify([v.userId,v.binding]);
        if((sessionUser!==undefined&&v.userId!==sessionUser)||(scope!==undefined&&scope!==next)){
          const selected = query.get('agency');
          const workspaceHome = activeEndpoint === '/api/central/assignments' ? '/central'
            : activeEndpoint === '/api/agency-admin/context' ? '/agency-admin'
            : activeEndpoint === '/api/marketing-dashboard/context' ? '/marketing-dashboard'
            : activeEndpoint === '/api/staff-dashboard/context' ? '/staff-dashboard' : undefined;
          const lostSelection = workspaceHome && selected !== null
            && Array.isArray(v.assignments) && !v.assignments.some((row:{agencyId?:unknown;role?:unknown})=>
              row?.agencyId===selected && (workspaceHome!=='/staff-dashboard' || row.role===query.get('role')));
          leave(false,lostSelection ? workspaceHome : undefined);return;
        }
        sessionUser=v.userId;scope=next;
      }catch{/* Ordinary data requests keep their own denial and retry handling. */}
      finally{if(inFlight===controller)inFlight=undefined;}
    }
    void verify();
    void createClient().then(client=>{
      if(!active)return;
      const subscription=client.auth.onAuthStateChange((event,session)=>{
        if(!active||navigating)return;
        if(event==='SIGNED_OUT'){leave(true);return;}
        const next=session?.user.id;
        if(!next)return;
        if(sessionUser!==undefined&&sessionUser!==next){leave(false);return;}
        sessionUser=next;
      }).data.subscription;
      unsubscribe=()=>subscription.unsubscribe();
    }).catch(()=>{});
    // Re-read membership on return and while a page stays open. An Auth token can
    // continue to identify the same person after their database role is revoked.
    const focus=()=>{void verify();};
    const restored=(event:PageTransitionEvent)=>{if(event.persisted)leave(false);};
    window.addEventListener('focus',focus);
    document.addEventListener('visibilitychange',focus);
    window.addEventListener('pageshow',restored);
    const timer=window.setInterval(focus,60000);
    return ()=>{active=false;inFlight?.abort();unsubscribe?.();clearInterval(timer);window.removeEventListener('focus',focus);document.removeEventListener('visibilitychange',focus);window.removeEventListener('pageshow',restored);};
  },[pathname,endpoint,cache,workspaceScope,allowMedicalOperationsFixture]);
  return leaving?null:children;
}
