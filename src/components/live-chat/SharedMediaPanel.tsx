'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Download,FileText,ImageIcon,Link2,Play,X} from 'lucide-react';
import {mediaLabel,type ChatMessage} from '@/lib/live-chat/messages';
import {sharedMedia} from '@/lib/live-chat/shared-media';
import {MediaViewer} from './MediaViewer';
import styles from './SharedMediaPanel.module.css';

export function SharedMediaPanel({messages,name,hasMore,loadingOlder,onLoadOlder,onClose,mediaSource,compact=false}:{messages:ChatMessage[];name:string;hasMore:boolean;loadingOlder:boolean;onLoadOlder:()=>Promise<void>;onClose:()=>void;mediaSource?:(message:ChatMessage)=>string;compact?:boolean}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [tab,setTab]=useState<'visual'|'documents'|'links'>('visual'),[selected,setSelected]=useState<ChatMessage|null>(null);
 const items=useMemo(()=>sharedMedia(messages),[messages]);
 useEffect(()=>{const el=dialog.current;el?.showModal();return()=>el?.close();},[]);
 const source=mediaSource??((m:ChatMessage)=>`/api/live-chat/media/${m.id}`);
 return <>
  <dialog ref={dialog} className={`${styles.panel}${compact?` ${styles.compact}`:''}`} aria-labelledby="shared-media-title" onCancel={e=>{e.preventDefault();e.stopPropagation();onClose();}} onKeyDown={e=>e.stopPropagation()}>
   <header><div><h2 id="shared-media-title">{compact?'Files & links':'Media, links and docs'}</h2><p title={compact?name:undefined}>{name}</p></div><button autoFocus type="button" aria-label={compact?'Close files and links':'Close shared media'} onClick={onClose}><X size={22}/></button></header>
   <nav aria-label="Shared content filters">{(['visual','documents','links'] as const).map(key=><button key={key} type="button" aria-pressed={tab===key} onClick={()=>setTab(key)}>{key==='visual'?(compact?'Photos & videos':'Media'):key==='documents'?(compact?'Documents':'Docs'):'Links'} <span>{items[key].length}</span></button>)}</nav>
   <div className={styles.content}>
    {tab==='visual'&&<div className={styles.grid}>{items.visual.map(m=><button key={m.id} type="button" aria-label={`Open ${mediaLabel(m)} preview`} onClick={()=>setSelected(m)}>{m.message_type==='video'?<span className={styles.video}><Play size={28}/>Video</span>:<>
     {/* Same-origin authenticated media; browser lazy loading preserves inbox speed. */}
     {/* eslint-disable-next-line @next/next/no-img-element */}
     <img src={source(m)} alt={mediaLabel(m)} loading="lazy" decoding="async"/>
    </>}</button>)}</div>}
    {tab==='documents'&&items.documents.map(m=><a key={m.id} className={styles.row} href={source(m)} download><FileText size={28}/><span><strong>{mediaLabel(m)}</strong><small>{new Date(m.created_at).toLocaleDateString()}</small></span><Download size={20}/></a>)}
    {tab==='links'&&items.links.map(link=><a key={link.href} className={styles.row} href={link.href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Link2 size={25}/><span><strong>{new URL(link.href).hostname}</strong><small>{link.href}</small></span></a>)}
    {!items[tab].length&&<div className={styles.empty}>{tab==='visual'?<ImageIcon size={38}/>:tab==='documents'?<FileText size={38}/>:<Link2 size={38}/>}<p>No {tab==='visual'?(compact?'photos or videos':'media'):tab==='documents'?'documents':'links'} in loaded messages</p></div>}
   </div>
   <footer><span>{compact?'From loaded messages':hasMore?'Showing loaded history. Load earlier messages to see more.':'All loaded conversation history is included.'}</span>{hasMore&&<button type="button" disabled={loadingOlder} onClick={()=>void onLoadOlder()}>{loadingOlder?'Loading…':compact?'Show older':'Load earlier messages'}</button>}</footer>
  </dialog>
  {selected&&<MediaViewer key={selected.id} source={source(selected)} type={selected.message_type==='video'?'video':'image'} label={mediaLabel(selected)} caption={/^\[.*\]$/.test(selected.content)?'':selected.content} onClose={()=>setSelected(null)}/>}
 </>;
}
