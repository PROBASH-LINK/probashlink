"use client";
import {useRef,useState} from 'react';
import {chatProfileName} from '@/lib/live-chat/chat-identity';
import styles from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';

export function EditableChatName({name,disabled,onSave}:{name:string;disabled:boolean;onSave:(name:string)=>Promise<void>}) {
  const [editing,setEditing]=useState(false),[draft,setDraft]=useState(name),[saving,setSaving]=useState(false),[error,setError]=useState('');
  const pending=useRef(false);
  const start=()=>{if(disabled||pending.current)return;setDraft(name);setError('');setEditing(true);};
  async function save(){
    if(pending.current)return;
    const next=chatProfileName(draft);
    if(!next){setError('নাম লিখুন—সর্বোচ্চ ১৬০ অক্ষর, এক লাইনে।');return;}
    if(next===name){setEditing(false);return;}
    pending.current=true;setSaving(true);setError('');
    try{await onSave(next);setEditing(false);}catch(e){setError(e instanceof Error?e.message:'নাম সংরক্ষণ হয়নি। আবার চেষ্টা করুন।');}
    finally{pending.current=false;setSaving(false);}
  }
  if(!editing)return <strong className={styles.editableName} role={disabled?undefined:'button'} tabIndex={disabled?undefined:0} title={disabled?undefined:'নাম বদলাতে ডাবল-ক্লিক করুন'} aria-label={disabled?undefined:`Edit profile name: ${name}`} onDoubleClick={e=>{e.stopPropagation();start();}} onKeyDown={e=>{if(!disabled&&(e.key==='Enter'||e.key==='F2')){e.preventDefault();e.stopPropagation();start();}}}>{name}</strong>;
  return <span className={styles.nameEditor} onClick={e=>e.stopPropagation()} onDoubleClick={e=>e.stopPropagation()}>
    <span className={styles.nameEditorRow}>
      <input autoFocus aria-label="Profile name" value={draft} disabled={saving} onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{
        if(e.nativeEvent.isComposing)return;
        if(e.key==='Enter'){e.preventDefault();void save();}
        if(e.key==='Escape'&&!pending.current){e.preventDefault();setEditing(false);}
        e.stopPropagation();
      }}/>
      <button type="button" disabled={saving} onClick={()=>void save()}>{saving?'…':'Save'}</button>
      <button type="button" disabled={saving} onClick={()=>setEditing(false)}>Cancel</button>
    </span>
    {error&&<span role="alert" className={styles.nameError}>{error}</span>}
  </span>;
}
