'use client';

import {useEffect,useRef,type ReactNode} from 'react';
import {X} from 'lucide-react';
import styles from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';

/** Native modal focus, Escape and focus restoration also work inside the apps. */
export function ChatNavigationDialog({title,onClose,children}:{title:string;onClose:()=>void;children:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current;
    dialog?.showModal();
    return()=>dialog?.close();
  },[]);
  return <dialog ref={ref} className={styles.navigationDialog} aria-label={title} onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===event.currentTarget){const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)onClose();}}}>
    <header><h2>{title}</h2><button type="button" aria-label={`Close ${title}`} onClick={onClose}><X size={22}/></button></header>
    <div className={styles.navigationOptions}>{children}</div>
  </dialog>;
}
