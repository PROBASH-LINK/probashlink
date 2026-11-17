'use client';

import {useId, useLayoutEffect, useRef, type ReactNode, type RefObject} from 'react';
import styles from '@/components/workflow/workflow-dialog.module.css';
import css from './master-work-ledger.module.css';

export default function MasterLedgerDialog({title, closeLabel, onClose, busy, wide, fallbackFocus, children}:{
  title:string; closeLabel:string; onClose:()=>void; busy?:boolean; wide?:boolean; fallbackFocus:RefObject<HTMLHeadingElement|null>; children:ReactNode;
}) {
  const ref=useRef<HTMLDialogElement>(null);
  const titleId=useId();
  const heading=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{
    const dialog=ref.current;
    const trigger=document.activeElement;
    const fallback=fallbackFocus.current;
    if (!dialog) return;
    dialog.showModal();
    return ()=>{
      dialog.close();
      const target=trigger instanceof HTMLElement && trigger.isConnected && !trigger.matches(':disabled') ? trigger : fallback;
      target?.focus({preventScroll:true});
    };
  },[fallbackFocus]);
  useLayoutEffect(()=>{heading.current?.focus({preventScroll:true});},[title]);
  return <dialog ref={ref} aria-labelledby={titleId} aria-busy={busy || undefined} className={`${styles.dialog} ${wide?css.wideDialog:css.ledgerDialog}`}
    onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
    <header className={styles.header}><h2 ref={heading} id={titleId} tabIndex={-1}>{title}</h2><button type="button" className={styles.close} aria-label={closeLabel} disabled={busy} onClick={onClose}>×</button></header>
    <div className={`${styles.body} ${css.modalBody}`}>{children}</div>
  </dialog>;
}
