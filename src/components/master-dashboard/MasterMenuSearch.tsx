'use client';
import {useEffect,useRef,type KeyboardEvent} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {ArrowUpRight,Search,X} from 'lucide-react';
import {companies,type CompanyId} from '@/lib/master-dashboard/companies';
import {searchMenus,MENU_SEARCH_QUERY_LENGTH} from '@/lib/master-dashboard/menu-search';
import s from './master-dashboard.module.css';

type Props={company:CompanyId;query:string;onQuery:(query:string)=>void;collapsed:boolean;onExpand:()=>void;onNavigate:()=>void};
export default function MasterMenuSearch({company,query,onQuery,collapsed,onExpand,onNavigate}:Props){
 const router=useRouter();
 const input=useRef<HTMLInputElement>(null),resultsRef=useRef<HTMLElement>(null),focusRequested=useRef(false),composing=useRef(false);
 const results=searchMenus(company,query),searching=query.trim().length>0;
 const groups=[...new Set(results.map(item=>item.group))];
 useEffect(()=>{if(!collapsed&&focusRequested.current){focusRequested.current=false;input.current?.focus();}},[collapsed]);
 function complete(){onQuery('');onNavigate();}
 function clear(){onQuery('');input.current?.focus();}
 function inputKey(event:KeyboardEvent<HTMLInputElement>){
  if(event.nativeEvent.isComposing||event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.key==='Escape'&&query){event.preventDefault();event.stopPropagation();clear();}
  else if(event.key==='ArrowDown'&&results.length){event.preventDefault();resultsRef.current?.querySelector<HTMLAnchorElement>('a')?.focus();}
 }
 function resultKey(event:KeyboardEvent<HTMLElement>){
  if(event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();clear();return;}
  if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
  const links=Array.from(resultsRef.current?.querySelectorAll<HTMLAnchorElement>('a')??[]);
  const current=links.indexOf(document.activeElement as HTMLAnchorElement);
  if(current<0)return;
  event.preventDefault();const next=current+(event.key==='ArrowDown'?1:-1);
  if(next<0||next>=links.length)input.current?.focus();else links[next].focus();
 }
 if(collapsed)return <button className={s.menuSearchExpand} type="button" aria-label="Search menus" title="Search menus" onClick={()=>{focusRequested.current=true;onExpand();}}><Search size={18}/></button>;
 return <div className={s.menuSearch}>
  <form role="search" aria-label="Navigation menu search" onSubmit={event=>{event.preventDefault();if(composing.current)return;if(results[0]){const href=results[0].href;complete();router.push(href);}}}>
   <div className={s.menuSearchField}><Search size={16} aria-hidden="true"/><input ref={input} type="search" aria-label="Search menus" placeholder="Search menus…" autoComplete="off" maxLength={MENU_SEARCH_QUERY_LENGTH} value={query} onChange={event=>onQuery(event.target.value)} onKeyDown={inputKey} onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;}}/>{query&&<button type="button" aria-label="Clear menu search" onClick={clear}><X size={16}/></button>}</div>
  </form>
  {searching&&<><p className={s.menuSearchCount} role="status">{results.length?`${results.length} ${results.length===1?'menu':'menus'}`:'No menus found'} · {companies[company].name}</p>
   {results.length?<nav ref={resultsRef} className={s.menuSearchResults} aria-label="Menu search results" onKeyDown={resultKey}>{groups.map(group=><section key={group}><h2>{group}</h2>{results.filter(item=>item.group===group).map(item=><Link prefetch={false} key={item.id} className={s.menuResult} href={item.href} onNavigate={complete}><span>{item.label}</span><ArrowUpRight size={14} aria-hidden="true"/></Link>)}</section>)}</nav>:<p className={s.menuSearchEmpty}>Try Visa, Finance, Reports or Staff Access.</p>}
  </>}
 </div>;
}
