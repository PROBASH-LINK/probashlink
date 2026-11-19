'use client';
import {Fragment,memo} from 'react';
import {Bot,Mic,Loader2} from 'lucide-react';
import assistanceStyle from './ChatReadingAssistant.module.css';
import {messageDate,type ChatMessage} from '@/lib/live-chat/messages';
import {websiteVoiceEndpoint} from '@/lib/live-chat/website-voice-delivery';
import type {CompanyId} from '@/lib/companies/catalog';
import type {ChatCompanyAdapter} from './ChatWorkspace';
import {MessageContent} from './MessageContent';
import {TeamReactions,type useTeamReactions} from './TeamReactions';
import {DeliveryStatus} from '@/components/ai-center/DeliveryStatus';
import chatTheme from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';
const timeFormat=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'});
type Props={readingStatus?:{id:string|null;phase:string};onReadMessage?:(id:string)=>void;messages:ChatMessage[];loading:boolean;error:boolean;threadSearch:string;searchMatchId:string|null;reactionMessage:string|null;onReactionChange:(id:string|null)=>void;reactions:ReturnType<typeof useTeamReactions>;preview:boolean;now:number;conversationId:string|null;phoneNumber:string;workspace?:ChatCompanyAdapter;voiceCompany?:CompanyId};
export function ChatMessageThreadView(p:Props){
 if(p.loading)return <p className={chatTheme.emptyMessages}>Loading messages…</p>;
 if(!p.messages.length)return <p className={chatTheme.emptyMessages}>{p.error?'Use Retry above to load messages.':'No messages yet.'}</p>;
 const needle=p.threadSearch.trim().toLocaleLowerCase(),days=new Map<string,string>(),today=new Date(p.now);
 const labels=p.messages.map(msg=>{const key=new Date(msg.created_at).toDateString();let day=days.get(key);if(day===undefined){day=messageDate(msg.created_at,today);days.set(key,day);}return day;});
 return p.messages.map((msg,index)=>{
  const customer=msg.sender_type==='customer',ai=msg.sender_type==='ai',date=new Date(msg.created_at),day=labels[index],newDay=index===0||day!==labels[index-1];
  const match=needle&&msg.content?.toLocaleLowerCase().includes(needle);
  const readable=Boolean(p.onReadMessage&&(!msg.message_type||msg.message_type==='text')&&msg.content?.trim());
  return <Fragment key={msg.id}>{newDay&&<div className={chatTheme.dateDivider}><span>{day}</span></div>}<div id={`chat-message-${msg.id}`} data-message-id={msg.id} className={`${chatTheme.messageRow} ${customer?chatTheme.received:chatTheme.outgoing} ${index>0&&p.messages[index-1].sender_type!==msg.sender_type?chatTheme.groupStart:''}`}>
   <div onClick={e=>{if(!p.workspace?.inboxReadOnly&&!(e.target as HTMLElement).closest('button,a,input,textarea,audio,video'))p.onReactionChange(msg.id);}} className={`${chatTheme.bubble} ${(!msg.message_type||msg.message_type==='text')?chatTheme.textBubble:''} ${match?chatTheme.searchMatch:''} ${msg.id===p.searchMatchId?chatTheme.currentMatch:''}`}>
    {ai&&<span className={chatTheme.aiLabel}><Bot size={11}/>AI</span>}
    <MessageContent outgoingAvatarSrc={p.workspace?.logo} companyMediaUnavailable={Boolean(p.workspace&&!p.workspace.mediaSource)} mediaSource={p.phoneNumber.startsWith('web:')&&msg.media?.website_voice===true&&p.voiceCompany?websiteVoiceEndpoint(p.voiceCompany,p.conversationId!,msg.id):p.workspace?.mediaSource?.(p.conversationId!,msg)} message={msg}/>
    {readable?<div className={assistanceStyle.readFooter}><button type="button" className={assistanceStyle.readButton} data-state={p.readingStatus?.id===msg.id?p.readingStatus.phase:'idle'} onClick={()=>p.onReadMessage?.(msg.id)} aria-label={p.readingStatus?.id===msg.id&&p.readingStatus.phase==='playing'?'শোনা বন্ধ করুন':'এই মেসেজ শুনুন'} aria-busy={p.readingStatus?.id===msg.id&&p.readingStatus.phase==='loading'} title="AI কণ্ঠে মেসেজ শুনুন">{p.readingStatus?.id===msg.id&&p.readingStatus.phase==='loading'?<Loader2 size={17} className={assistanceStyle.spin} aria-hidden="true"/>:<Mic size={17} aria-hidden="true"/>}</button><div data-reading-meta className={chatTheme.messageMeta}><time>{Number.isNaN(date.getTime())?date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):timeFormat.format(date)}</time>{!customer&&(p.phoneNumber.startsWith('web:')?<span title="Website message saved">Website</span>:<DeliveryStatus compact status={msg.status||''} errorCode={msg.delivery_error_code} createdAt={msg.created_at} now={p.now}/>)}</div></div>:<div className={chatTheme.messageMeta}><time>{Number.isNaN(date.getTime())?date.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}):timeFormat.format(date)}</time>{!customer&&(p.phoneNumber.startsWith('web:')?<span title="Website message saved">Website</span>:<DeliveryStatus compact status={msg.status||''} errorCode={msg.delivery_error_code} createdAt={msg.created_at} now={p.now}/>)}</div>}

    {!p.workspace?.inboxReadOnly&&<TeamReactions id={msg.id} state={p.reactions} open={p.reactionMessage===msg.id} onOpen={()=>p.onReactionChange(msg.id)} onClose={()=>p.onReactionChange(null)} preview={p.preview}/>}
   </div>
  </div></Fragment>;
 });
}
/** Composer keystrokes do not rerender an unchanged message history. No data cache or permission bypass. */
export const ChatMessageThread=memo(ChatMessageThreadView);
