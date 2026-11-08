'use client';
import { useState, type ReactNode } from 'react';
import styles from './hover-navigation.module.css';
/** Native disclosure semantics, keyboard access and touch click remain available. */
export default function HoverDetails({open:active=false,className='',children}:{open?:boolean;className?:string;children:ReactNode}) {
  const [pinned,setPinned]=useState<boolean|null>(null),[hover,setHover]=useState(false),[focused,setFocused]=useState(false);
  const expanded=pinned??(active||hover||focused);
  return <details className={`${styles.group} ${className}`} open={expanded}
    onPointerEnter={event=>{if(event.pointerType==='mouse'&&window.matchMedia('(hover: hover) and (pointer: fine)').matches){setPinned(null);setHover(true);}}}
    onPointerLeave={()=>setHover(false)}
    onFocusCapture={event=>{if(event.target.matches(':focus-visible'))setFocused(true);}}
    onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget)){setFocused(false);}}}
    onClick={event=>{if((event.target as HTMLElement).closest('summary')){event.preventDefault();setPinned(!expanded);}}}
    onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setPinned(false);setHover(false);setFocused(false);event.currentTarget.querySelector('summary')?.focus();}}}>
    {children}
  </details>;
}
