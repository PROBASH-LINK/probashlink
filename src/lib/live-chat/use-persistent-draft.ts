'use client';
import {useCallback,useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {createClient} from '@/utils/supabase/client';
import {useConnectivity} from './use-connectivity';
import {createDraftStore,draftClearEvent,draftScopeKey,validDraftConversation,type DraftAttempt,type DraftScope} from './draft-store';
const emptySnapshot={entry:null,saved:false,enabled:true};
const noEntry=()=>emptySnapshot;

export function usePersistentDraft(scope:DraftScope|null,conversation:string){
 const scopeKey=draftScopeKey(scope),validConversation=validDraftConversation(conversation);
 const store=useMemo(()=>scopeKey&&scope?createDraftStore(()=>window.localStorage,scope):null,[scopeKey,scope]);
 const [temporary,setTemporary]=useState<{scope:string|null;conversation:string;text:string}>({scope:null,conversation:'',text:''});
 const subscribe=useCallback((notify:()=>void)=>store?store.subscribe(notify):()=>{},[store]);
 const snapshot=useCallback(()=>store&&validConversation?store.snapshot(conversation):emptySnapshot,[store,validConversation,conversation]);
 const state=useSyncExternalStore(subscribe,snapshot,noEntry),entry=state.entry;
 const online=useConnectivity();
 useEffect(()=>{
  const clear=()=>store?.disable();window.addEventListener(draftClearEvent,clear);
  return()=>window.removeEventListener(draftClearEvent,clear);
 },[store]);
 useEffect(()=>{
  if(!store||!scope)return;let active=true,unsubscribe:(()=>void)|undefined;
  // The server supplies the scope. Auth events can only revoke that local
  // display binding; they never grant access to another account's drafts.
  void createClient().then(client=>{
   if(!active)return;
   const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
    if(!active)return;
    if(event==='SIGNED_OUT'){
     // Expiry revokes the visible binding but retains unsent work. Only the
     // successful explicit sign-out path deletes stored drafts.
     store.disable();
    }else if(session?.user.id&&session.user.id.toLowerCase()!==scope.userId.toLowerCase())store.disable();
   });unsubscribe=()=>subscription.unsubscribe();
  }).catch(()=>{/* An unavailable Auth transport does not prove revocation. */});
  return()=>{active=false;unsubscribe?.();};
 },[store,scope]);
 const text=store&&validConversation?entry?.text||'':temporary.scope===scopeKey&&temporary.conversation===conversation?temporary.text:'';
 const write=useCallback((value:string|((previous:string)=>string))=>{
  if(store&&validConversation){const previous=store.load(conversation)?.text||'';store.write(conversation,typeof value==='function'?value(previous):value);}
  else setTemporary(previous=>({scope:scopeKey,conversation,text:typeof value==='function'?value(previous.scope===scopeKey&&previous.conversation===conversation?previous.text:''):value}));
 },[store,validConversation,conversation,scopeKey]);
 const prepare=useCallback((reviewPrevious=false)=>{if(!store||!validConversation)throw Error('Waiting to verify your account before sending.');return store.prepare(conversation,reviewPrevious,reviewPrevious?undefined:text);},[store,validConversation,conversation,text]);
 const finish=useCallback((attempt:DraftAttempt,state:'success'|'failed'|'needs_review')=>{if(store&&attempt.scope===store.scope)store.finish(attempt,state);},[store]);
 const status=store&&!state.enabled?'Sign in again to write a reply.':!online?(text?(store&&state.saved?'Offline · draft saved on this device':'Offline · draft is only kept while this page stays open'):'Offline · reconnect before sending'):text?(store&&state.saved?'Draft saved on this device':store?'Could not save on this device. Keep this page open to retain your draft.':'Verifying draft storage…'):null;
 return {text,entry,write,prepare,finish,online,status};
}
