'use client';
import {Phone} from 'lucide-react';
import {unlockChatAudio} from '@/lib/live-chat/notification-sound';
import {useCallingLauncherState} from './StaffCallingHost';

export type CallingLauncherProps={className?:string;iconOnly?:boolean;iconSize?:number;label?:string;beforeOpen?:()=>void;navigationItem?:boolean};
/** Navigation entry for the existing singleton call panel; never creates a call. */
export function CallingLauncher({className,iconOnly=false,iconSize=20,label='কল সেন্টার',beforeOpen,navigationItem=false}:CallingLauncherProps){
 const state=useCallingLauncherState();
 if(!state?.available)return null;
 const description=state.talking?'কথোপকথনে ফিরুন':state.callCount?`${label} · ${state.callCount}টি কল`:label;
 const open=()=>{
  unlockChatAudio();
  beforeOpen?.();
  // Let a closing menu finish its focus restoration before the call dialog opens.
  state.open(Boolean(beforeOpen));
 };
 return <button type="button" className={className} aria-label={description} title={description} aria-haspopup="dialog" aria-expanded={state.opened} onClick={open}>{navigationItem?<><span><Phone size={iconSize} aria-hidden="true"/></span><small>{label}</small></>:<><Phone size={iconSize} aria-hidden="true"/>{!iconOnly&&<span>{label}</span>}</>}</button>;
}
