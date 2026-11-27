'use client';

import {useEffect,useRef,type ReactNode} from 'react';
import motion from './premium-dashboard-motion.module.css';

export default function DashboardNavDrawer({id,label,open,onClose,desktopQuery,className,children}:{
 id:string;label:string;open:boolean;onClose:()=>void;desktopQuery:string;className?:string;children:ReactNode;
}){
 const dialog=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const element=dialog.current;
  if(!element)return;
  if(open&&!element.open)element.showModal();
  if(!open&&element.open)element.close();
 },[open]);
 useEffect(()=>{
  if(!open)return;
  const desktop=window.matchMedia(desktopQuery);
  const closeOnDesktop=()=>{if(desktop.matches)onClose();};
  closeOnDesktop();
  desktop.addEventListener('change',closeOnDesktop);
  return ()=>desktop.removeEventListener('change',closeOnDesktop);
 },[desktopQuery,onClose,open]);
 return <dialog ref={dialog} id={id} aria-label={label} className={`${motion.drawer} ${className??''}`}
  onCancel={event=>{event.preventDefault();onClose();}}
  onClick={event=>{
   if(event.target!==event.currentTarget)return;
   const bounds=event.currentTarget.getBoundingClientRect();
   if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)onClose();
  }}>{children}</dialog>;
}
