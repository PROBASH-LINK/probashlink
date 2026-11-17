import {MessageCircle} from 'lucide-react';
import {staffChatNumber} from '@/lib/live-chat/chat-identity';
import chatTheme from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';
export function StaffChatAvatar({number}:{number:unknown}){
  const id=staffChatNumber(number),label=id===null?null:String(id);
  return <span className={chatTheme.leadAvatar} role="img" aria-label={label?`ID #${label}`:'Chat ID not assigned'} title={label?`ID #${label}`:'New assignment ID will appear after assignment'}>
    <span className={chatTheme.leadAvatarLabel}>{label?'ID':'CHAT'}</span>
    {label?<span className={chatTheme.leadAvatarNumber} style={{fontSize:label.length>7?'8px':label.length>5?'10px':undefined}}>#{label}</span>:<MessageCircle size={18} aria-hidden="true"/>}
  </span>;
}
