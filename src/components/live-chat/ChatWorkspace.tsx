"use client";
import {useStaffRuntime} from '@/components/staff-dashboard/StaffRuntime';
import BrandLogo from '@/components/branding/BrandLogo';
import {StaffChatAvatar} from './StaffChatAvatar';
import {EditableChatName} from './EditableChatName';
import {staffChatNumber} from '@/lib/live-chat/chat-identity';
import {eligibleReassignment} from '@/lib/staff-work/tasks';
import NotificationBell from '@/components/notifications/NotificationCenter';

import {startReadMarkerSync} from '@/lib/live-chat/read-marker';
import {notificationsChanged} from '@/components/notifications/events';
import {createRefreshScheduler,bindRefreshVisibility} from '@/lib/live-chat/refresh-scheduler';
import {previewWriteMessage} from '@/lib/security/preview-write-policy';
import {useQueryClient} from '@tanstack/react-query';
import {incomingUnread,playChatAlert,unreadTotalIncreased,type UnreadTotal} from '@/lib/live-chat/notification-sound';
import {bindChatViewport} from '@/lib/live-chat/chat-viewport';
import {captureInboxScroll,restoreInboxScroll,type InboxScrollPosition} from '@/lib/live-chat/inbox-scroll';
import {draftScopeKey,validDraftConversation,type DraftScope} from '@/lib/live-chat/draft-store';
import {createClient as createAuthClient} from '@/utils/supabase/client';
import {websiteVoiceEndpoint} from '@/lib/live-chat/website-voice-delivery';
import {isCompanyId,type CompanyId} from '@/lib/companies/catalog';
import {usePersistentDraft} from '@/lib/live-chat/use-persistent-draft';
import {InquiryChatRowButton,MahmudaInquiryThread,useMahmudaChatFeed,type InquiryChatAccess} from './MahmudaInquiryChats';
import NativeWhatsAppReply, {type NativeWhatsAppScope} from './NativeWhatsAppReply';
import {textSendOutcome} from '@/lib/live-chat/send-outcome';
import {bindComposerSize,cancelTopChatDialog,consumeMobileChatBack,mobileLeadListLocation,navigateConversationHistory,pushConversationHistory,returnConversationToInbox,submitComposerOnEnter} from '@/lib/live-chat/mobile-layout';
import dynamic from 'next/dynamic';
const FollowUpsWorkspace=dynamic(()=>import('@/components/live-chat/FollowUpsWorkspace'),{loading:()=> <p role="status" className="p-6">Loading follow-ups…</p>});
const SharedMediaPanel=dynamic(()=>import('@/components/live-chat/SharedMediaPanel').then(m=>m.SharedMediaPanel),{ssr:false});
const loadLeadReports=()=>import('@/components/live-chat/LeadReports');
const LeadReports=dynamic(()=>import('@/components/live-chat/LeadReports'),{loading:()=> <p role="status" className="p-6">Loading reports…</p>});
import {useSearchParams} from 'next/navigation';
import {useNavigationCounts} from '@/components/command-center/useNavigationCounts';
import {LeadCountBadge} from './LeadCountBadge';
import {CompanyLeadTotal} from './CompanyLeadTotal';
import {useLeadInboxFeed} from '@/components/live-chat/lead-inbox-feed';
const loadLeadInbox=()=>import('@/components/live-chat/LeadInbox');
const LeadInbox=dynamic(()=>loadLeadInbox().then(m=>m.LeadInbox),{loading:()=> <p role="status" className="p-6">Loading leads…</p>});
import {useMasterCompany,useMasterHref} from '@/components/master-dashboard/MasterModuleNavigation';
import {leadInboxHref,leadInboxPath} from '@/lib/leads/navigation';
import { useState, useEffect, useLayoutEffect, useRef, useDeferredValue, useMemo, useCallback, Suspense } from "react";
import { supabase, isReadOnlyPreview } from "@/lib/supabase";
import { ChatAssignmentHealth } from '@/components/ai-center/ChatAssignmentHealth';
import { DeliveryStatus } from '@/components/ai-center/DeliveryStatus';
import chatTheme from '@/app/management/dashboard/whatsapp-chat/chat-theme.module.css';
import {CallingLauncher} from './CallingLauncher';
import type {CompanyMessageReader} from '@/lib/live-chat/useConversationMessages';
import type {LeadInboxWorkspace} from '@/components/live-chat/LeadInbox';
import type {FollowUpsAdapter} from '@/components/live-chat/FollowUpsWorkspace';
import type {ReactNode} from 'react';
export type ChatCompanyAdapter=GroupWorkspace & {inboxReadOnly?:true;readInboxPage?:(query:InboxQuery,cursor:string|null,conversation:string|null,signal:AbortSignal)=>Promise<InboxPayload<Conversation>>;callingCompany?:'mahmuda'|'ayman'|'thawabet';showZeroLeadCount?:boolean;leadCountScope?:string;assignmentHealth?:()=>Promise<import('@/components/ai-center/ChatAssignmentHealth').AssignmentHealth>;action?:(action:string,data:Record<string,unknown>)=>Promise<unknown>;reactions?:(conversation:string)=>import('./TeamReactions').ReactionAdapter;internalReactions?:(conversation:string)=>import('./TeamReactions').ReactionAdapter;customerPanel?:CustomerPanelAdapter;shortName?:string;name:string;logo:string;home:string;href:(href:string)=>string;list:()=>Promise<ChatInboxData>;staff:()=>Promise<StaffContact[]>;messages:CompanyMessageReader;deliveryFetch?:typeof fetch;markRead?:(id:string,through:string)=>Promise<void>;mediaSource?:(conversationId:string,message:{id:string;created_at:string})=>string;send?:(conversationId:string,body:string,requestId:string,channel?:string)=>Promise<Response>;leads:LeadInboxWorkspace;followups:FollowUpsAdapter;reports:ReactNode};
import {useConversationMessages} from '@/lib/live-chat/useConversationMessages';
import {inboxTime} from '@/lib/live-chat/messages';
import {createRefreshQueue} from '@/lib/live-chat/refresh-queue';
import {createInboxPagination,inboxListUrl,inboxQueryKey,verifyInboxPayload,InboxAccessError,type InboxQuery,type InboxState,type InboxPayload} from '@/lib/live-chat/inbox-pagination';
import {ChatNavigationDialog} from '@/components/live-chat/ChatNavigationDialog';
import {StaffGroup,type GroupWorkspace} from '@/components/live-chat/StaffGroup';
import {useTeamReactions} from '@/components/live-chat/TeamReactions';
import {WhatsAppCallingInfo} from '@/components/live-chat/WhatsAppCallingInfo';
const WhatsAppCallingCenter=dynamic(()=>import('@/components/live-chat/StaffCallingHost').then(m=>m.WhatsAppCallTarget),{ssr:false});
import {ChatMessageThread} from '@/components/live-chat/ChatMessageThread';
import {checkMediaPermission,pendingMediaPermission,mediaPermissionText,type MediaPermission} from '@/lib/live-chat/media-permission';
import {VoiceRecorder} from '@/components/live-chat/VoiceRecorder';
const ChatReadingAssistant=dynamic(()=>import('@/components/live-chat/ChatReadingAssistant'),{ssr:false});
import {ComposerTools} from '@/components/live-chat/ComposerTools';
import type {CustomerPanelAdapter} from '@/components/live-chat/CustomerPanel';
const CustomerPanel=dynamic(()=>import('@/components/live-chat/CustomerPanel').then(module=>module.CustomerPanel),{loading:()=> <p role="status">Loading customer details…</p>});
import {channelOf,emptyWork,dueAt,matchesInbox,type CustomerContext,type WorkState} from '@/lib/live-chat/workspace';
import Image from 'next/image';
import Link from 'next/link';
import {useTheme} from '@/components/theme/ThemeProvider';
import { normalizePhone } from '@/lib/phone';
import toast from "react-hot-toast";
import { Toaster } from "@/components/theme/ThemedToaster";
import { Search, Phone, Bot, ChartNoAxesCombined, Loader2, RefreshCw, ChevronLeft, MessageCircle, PanelRight, Clock3, ArrowUp, LayoutDashboard, MoreVertical, SlidersHorizontal, MessagesSquare,   Plus, X, ChevronDown, ChevronUp, ClipboardList, Images, Settings, BriefcaseBusiness } from "lucide-react";

async function alChatWorkspace(action:string,data:Record<string,unknown>={}){
  if(isReadOnlyPreview&&action!=='list')throw Error(previewWriteMessage);
  const response=await fetch(action==='list'&&typeof data.id==='string'?`/api/live-chat?conversation=${encodeURIComponent(data.id)}`:'/api/live-chat',{method:action==='list'?'GET':'POST',cache:'no-store',headers:action==='list'?undefined:{'Content-Type':'application/json'},body:action==='list'?undefined:JSON.stringify({action,data})});
  if(!response.ok){const result=await response.json().catch(()=>null);throw new Error(result?.error==='CHAT_NAME_CHANGED'?'নামটি ইতিমধ্যে বদলেছে। চ্যাট রিফ্রেশ করে আবার চেষ্টা করুন।':'Could not update chat. Please retry.');}
  return response.json();
}
function LeadAvatar({leadId}:{leadId?:number|null}){
  const label=leadId!=null&&Number.isSafeInteger(leadId)&&leadId>0?String(leadId):null;
  return <span className={chatTheme.leadAvatar} role="img" aria-label={label?`Lead #${label}`:'New chat · lead not assigned yet'} title={label?`Lead #${label}`:'Lead number will appear after assignment'}>
    <span className={chatTheme.leadAvatarLabel}>{label?'LEAD':'NEW'}</span>
    {label?<span className={chatTheme.leadAvatarNumber} style={{fontSize:label.length>7?'8px':label.length>5?'10px':undefined}}>#{label}</span>:<MessageCircle size={18} aria-hidden="true"/>}
  </span>;
}
export type Conversation = {
  work?: WorkState;
  lead_id?: number | null;
  assigned_at?: string | null;
  staff_chat_id?: number | null;
  unread_count?: number;
  assignment_issue?: string | null;
  staff_image?: string | null;
  staff_contact?: boolean;
  id: string | null;
  phone_number: string;
  contact_name: string | null;
  last_message: string | null;
  last_message_at: string | null;
  last_customer_message_at?: string | null;
  is_ai_active: boolean;
  assigned_staff?: string | null;
};
export type ChatInboxData={rows:Conversation[];draftScope?:DraftScope|null;controlsAvailable?:boolean;counts?:ReturnType<typeof useNavigationCounts>;actor:{username:string;name:string;admin:boolean};eligible?:{username:string;name:string}[]};
type StaffContact={id:number;name:string;phone:string|null;image:string|null};
type VoiceCaptureOwner={key:string;userId:string;company:CompanyId;conversation:string};
function voiceRouteKey(location:{pathname:string;search:string}){
  const query=new URLSearchParams(location.search);
  return JSON.stringify([location.pathname,...['company','conversation','view','lead','module'].map(key=>query.get(key))]);
}
function StaffAvatar({src,fallback='/images/logo.png'}:{src?:string|null;fallback?:string}){
  const [failed,setFailed]=useState(false);
  return <Image src={!failed&&src?src:fallback} alt="" width={44} height={44} unoptimized onError={()=>setFailed(true)} className={`h-full w-full rounded-full ${!failed&&src?'object-cover':'bg-white object-contain p-1'}`}/>;
}

function navigateWorkspace(href:string,push=true){
  // This page reads its views client-side. Native history updates search params
  // immediately through Next.js without waiting for another server render.
  if(push)window.history.pushState(null,'',href);else window.history.replaceState(null,'',href);
}

type ChatWorkspaceProps={embedded?:boolean;centralChats?:InquiryChatAccess;workspace?:ChatCompanyAdapter;assignedInboxLink?:ReactNode;nativeWhatsApp?:NativeWhatsAppScope};
export default function ChatWorkspace(props:ChatWorkspaceProps={}){
  return <Suspense fallback={<div role="status" className="p-8">Loading workspace…</div>}><WhatsAppLiveInbox key={props.workspace?.leadCountScope||props.workspace?.leads.key||'alislah'} {...props}/></Suspense>;
}
function WhatsAppLiveInbox({embedded=false,workspace,assignedInboxLink,nativeWhatsApp,centralChats}:ChatWorkspaceProps) {
  const usesPagedInbox=!workspace||Boolean(workspace.readInboxPage);
  const workspaceRoot = useRef<HTMLDivElement>(null);
  useEffect(() => { if (workspaceRoot.current) return bindChatViewport(workspaceRoot.current); }, []);
  const masterCompany=useMasterCompany();
  const masterHref=useMasterHref();
  const masterCrm=masterCompany!==null;
  const hasCustomerPanel=Boolean(workspace?.customerPanel)||masterCompany==='alislah';
  const inboxUrl=useCallback((href:string)=>masterHref(workspace?workspace.href(href):href),[masterHref,workspace]);
  const navigateInbox=useCallback((href:string,push=true)=>navigateWorkspace(inboxUrl(href),push),[inboxUrl]);
  const chatWorkspace=useCallback(async(action:string,data:Record<string,unknown>={})=>{if(workspace){if(action==='list')return workspace.list();if(isReadOnlyPreview)throw Error(previewWriteMessage);if(workspace.action)return workspace.action(action,data);throw Error('This action is unavailable.');}return alChatWorkspace(action,data);},[workspace]);
  const searchParams=useSearchParams();
  const leadInboxOpen=searchParams.get('view')==='leads';
  const workspacePanelOpen=!workspace?.inboxReadOnly&&['followups','reports'].includes(searchParams.get('view')||'');
  const showFollowUps=()=>{setStaffGroupOpen(false);navigateInbox(`${leadInboxPath}?view=followups`);};
  const leadId=searchParams.get('lead');
  const threadParam=searchParams.get('conversation');
  const inquiryId=centralChats&&/^inquiry:[1-9]\d{0,17}$/.test(threadParam||'')?threadParam!.slice(8):null;
  const linkedConversationId=inquiryId?null:threadParam;
  const [consumedConversationLink,setConsumedConversationLink]=useState<string|null>(null);
  const showChats=()=>navigateInbox(leadInboxPath);
  const showLeads=()=>{setStaffGroupOpen(false);navigateInbox(leadInboxHref());};
  const {theme}=useTheme();
  const staffRuntime=useStaffRuntime();
  // Share only the chat's appearance with the native shell's camera-safe area.
  useEffect(()=>{
    if(!navigator.userAgent.includes('ProbashLinkShell/1'))return;
    const host=workspaceRoot.current;
    host?.setAttribute('data-native-chat-shell','');
    console.warn(`PROBASHLINK_CHAT_SURFACE:${theme==='dark'?'dark':'light'}`);
    return ()=>{host?.removeAttribute('data-native-chat-shell');console.warn('PROBASHLINK_CHAT_SURFACE:reset');};
  },[theme]);
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [workMenuOpen,setWorkMenuOpen]=useState(false);
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [actionsOpen,setActionsOpen]=useState(false);
  const assignmentLock=useRef(false);
  const [assignmentSaving,setAssignmentSaving]=useState(false);
  const [sharedMediaOpen,setSharedMediaOpen]=useState(false);
  const [composerTools,setComposerTools]=useState(false);
  const [emojiOpen,setEmojiOpen]=useState(false);
  const [threadSearchOpen,setThreadSearchOpen]=useState(false);
  const [threadSearch,setThreadSearch]=useState('');
  const [searchMatchId,setSearchMatchId]=useState<string|null>(null);
  const [mediaCheck,setMediaCheck]=useState<{conversation:string;state:MediaPermission}|null>(null);
  const [mediaRetry,setMediaRetry]=useState(0);
  const composerRef=useRef<HTMLTextAreaElement>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [staffGroupOpen,setStaffGroupOpen]=useState(false);
  const conversationPanelActive=!leadInboxOpen&&!staffGroupOpen&&!workspacePanelOpen;
  const {messages,loading:historyLoading,error:historyError,hasMore:historyHasMore,loadingOlder:historyLoadingOlder,connected:historyConnected,away:historyAway,newCount:historyNewCount,scrollerRef:messageScrollerRef,contentRef:messageContentRef,onScroll:historyOnScroll,jump:historyJump,refresh:historyRefresh,loadOlder:historyLoadOlder,stopFollowing:historyStopFollowing}=useConversationMessages(activeConv?.id||null,conversationPanelActive,workspace?.messages);
  const [reactionMessage,setReactionMessage]=useState<string|null>(null);
  const companyReactions=useMemo(()=>activeConv?.id?(channelOf(activeConv.phone_number)==='WhatsApp'?workspace?.reactions?.(activeConv.id):workspace?.internalReactions?.(activeConv.id)):undefined,[workspace,activeConv]);
  const teamReactions=useTeamReactions('conversation',messages.map(m=>m.id),isReadOnlyPreview,activeConv?.id||'',Boolean(activeConv&&channelOf(activeConv.phone_number)==='WhatsApp'),Boolean(workspace),companyReactions,conversationPanelActive);
  const [draftScope,setDraftScope]=useState<DraftScope|null>(null);
  const draftKey=activeConv?.id||activeConv?.phone_number||'';
  const draft=usePersistentDraft(draftScope,draftKey);
  const inputText=draft.text;
  const setInputText=draft.write;
  const insertEmoji=(emoji:string)=>{
    const input=composerRef.current,start=input?.selectionStart??inputText.length,end=input?.selectionEnd??start;
    const value=inputText.slice(0,start)+emoji+inputText.slice(end);if(value.length>1900)return;
    setInputText(value);setEmojiOpen(false);requestAnimationFrame(()=>{input?.focus();input?.setSelectionRange(start+emoji.length,start+emoji.length);});
  };
  const [searchTerm, setSearchTerm] = useState("");
  const [channelFilter,setChannelFilter]=useState('all');
  const [inboxFilter,setInboxFilter]=useState('all');
  const [actor,setActor]=useState<{username:string;name:string;admin:boolean}|null>(null);
  const assistanceCandidate=!workspace&&!isReadOnlyPreview&&Boolean(draftScope?.userId)&&['momin','dulal'].includes(actor?.username?.toLowerCase()??'');
  const assistanceScope=JSON.stringify([draftScopeKey(draftScope),activeConv?.id,actor?.username]);
  const [assistanceEligibility,setAssistanceEligibility]=useState({scope:'',enabled:false});
  const [assistanceRead,setAssistanceRead]=useState<{id:string;nonce:string;scope:string}|null>(null);
  const [assistanceStatus,setAssistanceStatus]=useState<{scope:string;id:string|null;phase:'idle'|'loading'|'playing'|'ready'|'error'}>({scope:'',id:null,phase:'idle'});
  const assistanceEnabled=assistanceCandidate&&assistanceEligibility.scope===assistanceScope&&assistanceEligibility.enabled;
  const requestAssistanceRead=useCallback((id:string)=>setAssistanceRead({id,nonce:crypto.randomUUID(),scope:assistanceScope}),[assistanceScope]);
  const assistancePlayback=useCallback((status:{id:string|null;phase:'idle'|'loading'|'playing'|'ready'|'error'})=>setAssistanceStatus({scope:assistanceScope,...status}),[assistanceScope]);

  useLeadInboxFeed(workspace?null:actor,draftScope?.userId);
  const originalCounts=useNavigationCounts(workspace?null:actor);
  const [companyCounts,setCompanyCounts]=useState(originalCounts);
  const centerCounts=workspace?companyCounts:originalCounts;
  const queryCache=useQueryClient();
  const unreadSnapshot=useRef<{actor:string;query?:string;rows:Map<string,number>}|null>(null);
  const [takingOver,setTakingOver]=useState(false);
  const [controlsAvailable,setControlsAvailable]=useState(!workspace);
  const [eligible,setEligible]=useState<{username:string;name:string}[]>([]);
  const eligibleOptions=eligible;

  const [customerContexts,setCustomerContexts]=useState<Record<string,CustomerContext>>({});
  const [showDetails,setShowDetails]=useState(false);
  const [followupFocus,setFollowupFocus]=useState(false);
  const [staffFilter,setStaffFilter]=useState('all');
  const [stageFilter,setStageFilter]=useState('all');
  const [serverSearch,setServerSearch]=useState('');
  useEffect(()=>{const timer=setTimeout(()=>setServerSearch(searchTerm.trim()),250);return()=>clearTimeout(timer);},[searchTerm]);
  const alInboxQuery=useMemo<InboxQuery>(()=>({q:serverSearch,channel:channelFilter==='staff'?'all':channelFilter,inbox:inboxFilter,staff:staffFilter,stage:stageFilter}),[serverSearch,channelFilter,inboxFilter,staffFilter,stageFilter]);
  const centralFiltersMatch=['all','whatsapp'].includes(channelFilter)&&['all','mine','unread'].includes(inboxFilter)&&staffFilter==='all'&&stageFilter==='all';
  const centralQuery=new URLSearchParams();
  if(serverSearch)centralQuery.set('q',serverSearch);
  if(inboxFilter==='unread')centralQuery.set('unread','1');
  if(inboxFilter==='mine')centralQuery.set('mine','1');
  const [companyAccessError,setCompanyAccessError]=useState<string|null>(null);
  // The Central feed stays live while another panel is open, so a new assignment still rings and counts.
  const centralFeed=useMahmudaChatFeed(!companyAccessError?centralChats:undefined,centralFiltersMatch?centralQuery.toString():'');
  const unreadCount=centerCounts.unread==null?undefined:centerCounts.unread+(centralFeed.page?.unreadTotal??0);
  const countText=`${unreadCount===undefined?'…':unreadCount} unread messages`;
  const alInboxKey=inboxQueryKey(alInboxQuery);
  const [alInboxState,setAlInboxState]=useState<InboxState<Conversation>|null>(null);
  const applyInboxSnapshot=useRef<(state:InboxState<Conversation>)=>void>(()=>{});
  const inboxPagerRef=useRef<ReturnType<typeof createInboxPagination<Conversation>>|null>(null);
  useLayoutEffect(()=>{const pager=createInboxPagination<Conversation>({read:async(query,cursor,conversation,signal)=>{
    if(workspace?.readInboxPage)return workspace.readInboxPage(query,cursor,conversation,signal);
    const response=await fetch(inboxListUrl(query,{cursor,conversation,deferEligibility:true}),{cache:'no-store',signal});
    if(response.status===401||response.status===403)throw new InboxAccessError('Chat access is unavailable. Sign in again or refresh your access.');
    if(!response.ok)throw Error('Could not load chats. Please retry.');
    return response.json() as Promise<InboxPayload<Conversation>>;
  },changed:state=>{setAlInboxState(state);applyInboxSnapshot.current(state);}});
   inboxPagerRef.current=pager;
   return()=>{pager.cancel();if(inboxPagerRef.current===pager)inboxPagerRef.current=null;};
  },[workspace]);
  const alInboxPager=useMemo(()=>({
   refresh:(id:string|null)=>inboxPagerRef.current?.refresh(id)??Promise.resolve(undefined),
   more:(id:string|null)=>inboxPagerRef.current?.more(id)??Promise.resolve(undefined),
   configure:(query:InboxQuery)=>inboxPagerRef.current?.configure(query)??false,
   cancel:()=>inboxPagerRef.current?.cancel(),
   snapshot:()=>{if(!inboxPagerRef.current)throw Error('INBOX_NOT_READY');return inboxPagerRef.current.snapshot();},
  }),[]);
  const activeConversationRef=useRef(activeConv);
  const requestedConversationRef=useRef<string|null>(null);
  const leadConversationRequest=useRef(0);
  useLayoutEffect(()=>{activeConversationRef.current=activeConv;},[activeConv]);
  const selectedConversationId=useCallback(()=>{
    const id=requestedConversationRef.current||new URLSearchParams(window.location.search).get('conversation');
    return centralChats&&id?.startsWith('inquiry:')?null:id||activeConversationRef.current?.id||null;
  },[centralChats]);
  useEffect(()=>{
    if(!actor)return;
    if(usesPagedInbox&&(!alInboxState?.payload||alInboxState.key!==alInboxKey||alInboxState.rows!==conversations))return;
    const sameQuery=!usesPagedInbox||unreadSnapshot.current?.query===alInboxKey;
    const previous=unreadSnapshot.current?.actor===actor.username&&sameQuery&&(!usesPagedInbox||alInboxState?.change==='refresh')?unreadSnapshot.current.rows:null;
    if(incomingUnread(previous,conversations))playChatAlert();
    unreadSnapshot.current={actor:actor.username,query:usesPagedInbox?alInboxKey:undefined,rows:new Map(conversations.filter(row=>row.id).map(row=>[row.id!,row.unread_count||0]))};
  },[actor,conversations,workspace,usesPagedInbox,alInboxKey,alInboxState]);
  // A new Central assignment or customer message rings like a native chat.
  const centralUnreadSnapshot=useRef<UnreadTotal|null>(null);
  const centralUnreadTotal=centralFeed.page?.unreadTotal;
  const centralUnreadRows=centralFeed.rows;
  // The reader key covers account, scope, the ownership filter and the loaded page size: each changes which chats are counted.
  const centralUnreadOwner=centralChats?centralChats.actor+':'+centralChats.scope+':'+(centralFiltersMatch&&inboxFilter==='mine')+':'+(centralFeed.page?.next?'more':'all'):null;
  useEffect(()=>{
    if(!centralUnreadOwner||typeof centralUnreadTotal!=='number')return;
    const next={owner:centralUnreadOwner,total:centralUnreadTotal,rows:centralUnreadRows.map(row=>({id:row.id,unread:row.unread,lastAt:row.lastAt}))};
    if(unreadTotalIncreased(centralUnreadSnapshot.current,next))playChatAlert();
    centralUnreadSnapshot.current=next;
  },[centralUnreadOwner,centralUnreadTotal,centralUnreadRows]);
  const [mobileThread,setMobileThread]=useState(Boolean(inquiryId));
  const [voiceFile,setVoiceFile]=useState<{owner:VoiceCaptureOwner;file:File}|null>(null);
  const [voiceActive,setVoiceActive]=useState(false);
  const [voicePending,setVoicePending]=useState(false);
  const [voiceAuthUser,setVoiceAuthUser]=useState<string|null|undefined>(undefined);
  const voiceDraftScope=draftScopeKey(draftScope),voiceCompany=workspace?.leads.key||'alislah';
  const voiceVerifiedUser=draftScope?.userId.toLowerCase(),voiceVerifiedCompany=draftScope?.company;
  const voiceLocation=typeof window==='undefined'?null:voiceRouteKey(window.location);
  const voiceRouteCompany=typeof window==='undefined'?null:new URLSearchParams(window.location.search).get('company')||/^\/management\/agencies\/([^/]+)/.exec(window.location.pathname)?.[1];
  const voiceIdentity=voiceDraftScope&&draftScope?.company===voiceCompany&&
    (!voiceRouteCompany||voiceRouteCompany===voiceCompany)&&
    (voiceAuthUser===undefined||voiceAuthUser===draftScope.userId.toLowerCase())&&
    activeConv?.id&&validDraftConversation(activeConv.id)&&!staffGroupOpen&&!leadInboxOpen&&!workspacePanelOpen&&
    (mobileThread||(typeof window!=='undefined'&&!window.matchMedia('(max-width: 767px)').matches))
    ?JSON.stringify([voiceDraftScope,activeConv.id,activeConv.phone_number,voiceLocation]):null;
  const nextVoiceOwner:VoiceCaptureOwner|null=voiceIdentity&&voiceVerifiedUser&&voiceVerifiedCompany&&activeConv?.id
    ?{key:voiceIdentity,userId:voiceVerifiedUser,company:voiceVerifiedCompany,conversation:activeConv.id}:null;
  const [voiceOwner,setVoiceOwner]=useState(nextVoiceOwner);
  if(voiceOwner?.key!==nextVoiceOwner?.key){setVoiceOwner(nextVoiceOwner);setVoiceFile(null);setVoiceActive(false);setVoicePending(false);}
  const composerIdentity=JSON.stringify([voiceDraftScope,voiceAuthUser===undefined?voiceVerifiedUser:voiceAuthUser,voiceCompany,activeConv?.id,activeConv?.phone_number]);
  const committedVoiceOwner=useRef<{owner:VoiceCaptureOwner;route:string}|null>(null);
  useLayoutEffect(()=>{
    const binding=voiceOwner?{owner:voiceOwner,route:voiceRouteKey(window.location)}:null;
    committedVoiceOwner.current=binding;
    return()=>{if(committedVoiceOwner.current===binding)committedVoiceOwner.current=null;};
  },[voiceOwner]);
  useEffect(()=>{
    let active=true,unsubscribe:(()=>void)|undefined;
    // Auth events can revoke a server-verified capture owner; they cannot grant
    // another user's company or conversation permission.
    void createAuthClient().then(client=>{
      if(!active)return;
      const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
        if(!active)return;
        const next=session?.user.id?.toLowerCase();
        if(next||event==='SIGNED_OUT'){
          if(committedVoiceOwner.current?.owner.userId!==next)committedVoiceOwner.current=null;
          setVoiceAuthUser(next||null);
        }
      });unsubscribe=()=>subscription.unsubscribe();
    }).catch(()=>{/* An unavailable Auth transport does not prove revocation. */});
    return()=>{active=false;unsubscribe?.();};
  },[]);
  const isCurrentVoiceOwner=useCallback((owner:VoiceCaptureOwner|null)=>Boolean(owner&&
    committedVoiceOwner.current?.owner===owner&&
    committedVoiceOwner.current.route===voiceRouteKey(window.location)&&
    selectedConversationId()===owner.conversation),[selectedConversationId]);
  const nativeThread=Boolean(nativeWhatsApp && activeConv && channelOf(activeConv.phone_number)==='WhatsApp');
  const isCurrentNativeThread=useCallback(()=>isCurrentVoiceOwner(voiceOwner),[isCurrentVoiceOwner,voiceOwner]);
  const nativeActorVerified=Boolean(!isReadOnlyPreview && nativeWhatsApp?.actorId && voiceOwner &&
    nativeWhatsApp.actorId===voiceAuthUser && voiceOwner.userId===voiceAuthUser && voiceOwner.company===nativeWhatsApp.company);
  const receiveRecordedVoice=useCallback((owner:VoiceCaptureOwner|null,file:File)=>{
    if(!owner||!isCurrentVoiceOwner(owner))return;
    setVoiceFile({owner,file});setComposerTools(false);setEmojiOpen(false);
  },[isCurrentVoiceOwner]);
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),60000);return()=>clearInterval(timer);},[]);
  const initializedView=useRef(false);
  const loadStaffDirectory=!workspace?.inboxReadOnly||channelFilter==='staff';
  const directoryScope=loadStaffDirectory?(workspace??'alislah'):null;
  const [previousDirectoryScope,setPreviousDirectoryScope]=useState(directoryScope);
  const [staff,setStaff]=useState<StaffContact[]>([]);
  const [staffLoading,setStaffLoading]=useState(loadStaffDirectory);
  const [staffError,setStaffError]=useState(false);
  if(previousDirectoryScope!==directoryScope){
    setPreviousDirectoryScope(directoryScope);setStaff([]);setStaffLoading(loadStaffDirectory);setStaffError(false);
  }
  useEffect(()=>{
    if(!loadStaffDirectory)return;
    let active=true;const controller=new AbortController();

    if(workspace){void workspace.staff().then(rows=>{if(active)setStaff(rows);}).catch(()=>{if(active)setStaffError(true);}).finally(()=>{if(active)setStaffLoading(false);});return()=>{active=false;};}
    void fetch('/api/live-chat/staff',{cache:'no-store',signal:controller.signal}).then(async response=>{
      if(!response.ok)throw Error('Staff directory unavailable');return response.json();
    }).then(data=>{if(active){setStaffError(false);setStaff(data.rows as StaffContact[]||[]);}}).catch(()=>{if(active){setStaffError(true);setStaff([]);}}).finally(()=>{if(active)setStaffLoading(false);});
    return()=>{active=false;controller.abort();};
  },[workspace,loadStaffDirectory]);
  const mediaPermission:MediaPermission=workspace&&!workspace.deliveryFetch?{status:'unavailable',attachments:false,aiMedia:false}:mediaCheck&&mediaCheck.conversation===activeConv?.id?mediaCheck.state:pendingMediaPermission;
  const canUseManualMedia=mediaPermission.attachments;
  // The operator AI composer currently has only an AL ISLAH transport. A
  // company capability must not accidentally send its recipient to that route.
  const websiteVoiceOwner=!workspace?.inboxReadOnly&&activeConv?.phone_number.startsWith('web:')?voiceOwner:null;
  const [websiteVoicePermission,setWebsiteVoicePermission]=useState<{owner:VoiceCaptureOwner;status:'loading'|'ready'|'unavailable'|'temporary'|'signed_out'}|null>(null);
  useEffect(()=>{
    if(!websiteVoiceOwner)return;
    const owner=websiteVoiceOwner,controller=new AbortController();let live=true;
    const timeout=setTimeout(()=>{controller.abort();if(live&&isCurrentVoiceOwner(owner))setWebsiteVoicePermission({owner,status:'temporary'});},8000);
    void fetch(websiteVoiceEndpoint(owner.company,owner.conversation),{cache:'no-store',signal:controller.signal}).then(async response=>{
      const status=response.status===401?'signed_out':response.status===403?'unavailable':!response.ok?'temporary':
        (await response.json()).composerVoiceEnabled===true?'ready':'unavailable';
      if(live&&!controller.signal.aborted&&isCurrentVoiceOwner(owner))setWebsiteVoicePermission({owner,status});
    }).catch(()=>{if(live&&!controller.signal.aborted&&isCurrentVoiceOwner(owner))setWebsiteVoicePermission({owner,status:'temporary'});}).finally(()=>clearTimeout(timeout));
    return()=>{live=false;clearTimeout(timeout);controller.abort();};
  },[websiteVoiceOwner,mediaRetry,isCurrentVoiceOwner]);
  const websiteVoiceStatus=websiteVoicePermission?.owner===websiteVoiceOwner?websiteVoicePermission?.status:'loading';
  const canUseWebsiteVoice=Boolean(websiteVoiceOwner&&websiteVoiceStatus==='ready');
  const canRecordManualVoice=Boolean(voiceOwner&&(websiteVoiceOwner?canUseWebsiteVoice:canUseManualMedia&&activeConv&&['WhatsApp','Messenger'].includes(channelOf(activeConv.phone_number))));
  const latestIncoming=[...messages].reverse().find(message=>message.sender_type==='customer')?.id;
  useEffect(()=>{
    if(!activeConv?.id)return;
    if(workspace&&!workspace.deliveryFetch)return;
    const conversation=activeConv.id;
    return checkMediaPermission(conversation,state=>setMediaCheck({conversation,state}),{fetcher:workspace?.deliveryFetch});
  },[activeConv?.id,activeConv?.last_customer_message_at,latestIncoming,mediaRetry,workspace]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [newChatPhone, setNewChatPhone] = useState("");
  const [isNewChatModal, setIsNewChatModal] = useState(false);
  const [newChatChecking,setNewChatChecking]=useState(false);
  const newChatLookup=useRef<AbortController|null>(null);
  const newChatInput=useRef({phone:newChatPhone,open:isNewChatModal,workspace});
  useLayoutEffect(()=>{newChatInput.current={phone:newChatPhone,open:isNewChatModal,workspace};},[newChatPhone,isNewChatModal,workspace]);
  useEffect(()=>{if(!isNewChatModal||!usesPagedInbox)newChatLookup.current?.abort();},[isNewChatModal,workspace,usesPagedInbox]);
  if(newChatChecking&&(!isNewChatModal||!usesPagedInbox))setNewChatChecking(false);
  useEffect(()=>()=>newChatLookup.current?.abort(),[]);
  const deferredSearch=useDeferredValue(searchTerm.trim().toLocaleLowerCase());

  const readThrough=useRef(new Map<string,string>());
  const [readSyncFailed,setReadSyncFailed]=useState(false);
  const readSyncRetry=useRef<(()=>void)|null>(null);
  const sendLock=useRef(false);
  const listSnapshot=useRef<string|null>(null);
  const realtimeCountsRefreshed=useRef(false);
  const alCountsAlreadyRefreshed=useRef(false);

  const refreshQueue=useRef<(()=>Promise<Conversation[]|undefined>)|null>(null);
  useLayoutEffect(()=>{
   const queue=createRefreshQueue(async():Promise<Conversation[]|undefined> => {
    if(usesPagedInbox){alCountsAlreadyRefreshed.current=realtimeCountsRefreshed.current;realtimeCountsRefreshed.current=false;return alInboxPager.refresh(selectedConversationId());}
    const countsRefreshed=realtimeCountsRefreshed.current;realtimeCountsRefreshed.current=false;
    let data;let error;try{data=await chatWorkspace('list',{id:new URLSearchParams(window.location.search).get('conversation')});}catch(e){error=e;}
    if (data) {
      const rows=data.rows as Conversation[];
      setDraftScope(previous=>draftScopeKey(previous)===draftScopeKey(data.draftScope)?previous:draftScopeKey(data.draftScope)?data.draftScope:null);
      setControlsAvailable(!workspace||data.controlsAvailable===true);
      if(workspace&&data.counts)setCompanyCounts(data.counts);
      setActor(previous=>JSON.stringify(previous)===JSON.stringify(data.actor)?previous:data.actor);
      setEligible(previous=>JSON.stringify(previous)===JSON.stringify(data.eligible||[])?previous:data.eligible||[]);
      if(!initializedView.current){initializedView.current=true;setInboxFilter('all');const id=new URLSearchParams(window.location.search).get('conversation');const linked=rows.find(c=>c.id===id);if(linked){setActiveConv(linked);setMobileThread(true);}}
      const snapshot=JSON.stringify([data.actor,rows]);
      if(snapshot!==listSnapshot.current){
        const hadSnapshot=listSnapshot.current!==null;
        listSnapshot.current=snapshot;setConversations(rows);
        // The first actor enables counts itself. Unchanged recovery polling
        // should not start another counts request after the list request.
        if(!workspace&&hadSnapshot&&!countsRefreshed&&!realtimeCountsRefreshed.current)void queryCache.invalidateQueries({queryKey:['lead-center-counts']});
        setActiveConv(previous=>previous?rows.find(c=>c.id===previous.id)||(!previous.id?previous:null):null);
      }
    }
    if(error)toast.error('Could not load chats. Please retry.',{id:'inbox-read-error'});
    return data?.rows as Conversation[]|undefined;
  });
   refreshQueue.current=queue;
   return()=>{if(refreshQueue.current===queue)refreshQueue.current=null;};
  },[queryCache,workspace,usesPagedInbox,alInboxPager,selectedConversationId,chatWorkspace]);
  const refreshConversations=useCallback(()=>refreshQueue.current?.()??Promise.resolve(undefined),[]);
  const fetchConversations = useCallback(async(showLoading = true) => {
    if(showLoading&&!usesPagedInbox)setLoading(true);
    try{return await refreshConversations();}
    finally{if(showLoading&&!usesPagedInbox)setLoading(false);}
  },[refreshConversations,usesPagedInbox]);

  useEffect(()=>{if(!usesPagedInbox){alInboxPager.cancel();return;}if(alInboxPager.configure(alInboxQuery)){listSnapshot.current=null;void refreshConversations();}},[usesPagedInbox,alInboxPager,alInboxQuery,refreshConversations]);
  useEffect(()=>()=>alInboxPager.cancel(),[alInboxPager]);
  useLayoutEffect(()=>{applyInboxSnapshot.current=(alInboxState)=>{
    if(!usesPagedInbox||!alInboxState||alInboxState.key!==alInboxKey)return;
    setLoading(alInboxState.loading);
    if(alInboxState.accessReset){
     if(workspace&&alInboxState.error){
      setCompanyAccessError(alInboxState.error);
      queryCache.removeQueries({queryKey:['lead-inbox']});
     }
     setMobileThread(false);setDraftScope(null);setActor(null);setEligible([]);setControlsAvailable(false);
     setCompanyCounts({unread:null,overdue:null,newLeads:null,groupUnread:null,total:null});
     setConversations([]);setActiveConv(null);setCustomerContexts({});unreadSnapshot.current=null;
     listSnapshot.current=null;setConsumedConversationLink(null);return;
    }
    if(!alInboxState.payload){setConversations(alInboxState.rows);return;}
    const data=alInboxState.payload;
    if(workspace)setCompanyAccessError(null);
    setDraftScope(previous=>draftScopeKey(previous)===draftScopeKey(data.draftScope)?previous:draftScopeKey(data.draftScope)?data.draftScope as DraftScope:null);
    setActor(previous=>JSON.stringify(previous)===JSON.stringify(data.actor)?previous:data.actor as typeof previous);
    if(data.eligibleDeferred!==true)setEligible(previous=>JSON.stringify(previous)===JSON.stringify(data.eligible||[])?previous:(data.eligible||[]) as typeof previous);
    setControlsAvailable(workspace?data.controlsAvailable===true:true);
    if(workspace&&data.counts)setCompanyCounts(data.counts as typeof originalCounts);
    const snapshot=JSON.stringify([data.actor,alInboxState.rows]);
    if(snapshot!==listSnapshot.current){const hadSnapshot=listSnapshot.current!==null;listSnapshot.current=snapshot;setConversations(alInboxState.rows);if(!workspace&&hadSnapshot&&alInboxState.change==='refresh'&&!alCountsAlreadyRefreshed.current&&!realtimeCountsRefreshed.current)void queryCache.invalidateQueries({queryKey:['lead-center-counts']});alCountsAlreadyRefreshed.current=false;}
    const selectedId=selectedConversationId();
    if(alInboxState.selectedId!==selectedId)return;
    if(selectedId){
      const selected=data.selected?.id===selectedId?data.selected:null;
      setActiveConv(previous=>previous?.id===selectedId?selected:previous);
      if(!leadInboxOpen&&!workspacePanelOpen&&linkedConversationId===selectedId&&consumedConversationLink!==selectedId){if(selected)setConsumedConversationLink(selectedId);setActiveConv(selected);if(selected)setMobileThread(true);}
    }
  };},[workspace,usesPagedInbox,alInboxKey,queryCache,leadInboxOpen,workspacePanelOpen,linkedConversationId,selectedConversationId,consumedConversationLink]);

  const loadMoreConversations=async()=>{if(!usesPagedInbox)return;await alInboxPager.more(selectedConversationId());};

  useEffect(() => {
    let first=true;
    const scheduler=createRefreshScheduler(async()=>{const result=await fetchConversations(first);first=false;return Boolean(result);},{visible:()=>document.visibilityState==='visible'});
    const unbind=bindRefreshVisibility(scheduler);scheduler.start();
    let realtimeTimer:ReturnType<typeof setTimeout>|undefined;
    const realtimeRefresh=()=>{
      if(realtimeTimer||document.visibilityState!=='visible')return;
      realtimeTimer=setTimeout(()=>{
        realtimeTimer=undefined;realtimeCountsRefreshed.current=true;
        // Aggregate badges include conversations beyond the loaded page. Refresh
        // them alongside the list, even when this batch leaves that list equal.
        if(!workspace)void queryCache.invalidateQueries({queryKey:['lead-center-counts']});
        scheduler.request();
      },120);
    };
    if(workspace)window.addEventListener('alislah-navigation-counts-refresh',realtimeRefresh);
    const cleanup=()=>{unbind();clearTimeout(realtimeTimer);if(workspace)window.removeEventListener('alislah-navigation-counts-refresh',realtimeRefresh);};
    if(workspace||isReadOnlyPreview)return cleanup;

    // ⚡ ১. সমস্ত নতুন কনভারসেশনের লাইভ লিসেনার
    const convChannel = supabase
      .channel(`realtime-conversations-list:${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "whatsapp_conversations" },
        realtimeRefresh
      )
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'whatsapp_messages'},realtimeRefresh)
      .subscribe(status=>{scheduler.setRealtime(status==='SUBSCRIBED');if(status==='SUBSCRIBED')realtimeRefresh();});

    return () => {
      cleanup();supabase.removeChannel(convChannel);
    };
  }, [fetchConversations,queryCache,workspace]);



  const [uiConversation,setUiConversation]=useState(activeConv?.id);
  if(uiConversation!==activeConv?.id){
    setUiConversation(activeConv?.id);setSharedMediaOpen(false);setVoiceActive(false);setActionsOpen(false);setComposerTools(false);setThreadSearchOpen(false);setThreadSearch('');setSearchMatchId(null);setEmojiOpen(false);
  }

  const readScope=draftScopeKey(draftScope);
  const readStatusScope=JSON.stringify([readScope,activeConv?.id,historyAway,mobileThread,leadInboxOpen,staffGroupOpen,workspacePanelOpen,messages.at(-1)?.id]);
  const [previousReadStatusScope,setPreviousReadStatusScope]=useState(readStatusScope);
  if(previousReadStatusScope!==readStatusScope){setPreviousReadStatusScope(readStatusScope);setReadSyncFailed(false);}
  useEffect(()=>{
    readSyncRetry.current=null;
    const id=activeConv?.id;
    if((workspace&&!workspace.markRead)||isReadOnlyPreview||leadInboxOpen||staffGroupOpen||workspacePanelOpen||!id||historyAway||!readScope)return;
    const through=messages.filter(m=>m.sender_type==='customer').at(-1)?.created_at;
    const key=`${readScope}:${id}`;
    if(!through||Date.parse(readThrough.current.get(key)||'')>=Date.parse(through))return;
    const sync=startReadMarkerSync({
      canSend:()=>document.visibilityState==='visible'&&navigator.onLine&&(mobileThread||window.innerWidth>=768),
      send:()=>workspace?.markRead?workspace.markRead(id,through):chatWorkspace('read',{id,through}),
      acknowledged:()=>{readThrough.current.set(key,through);window.dispatchEvent(new Event('alislah-navigation-counts-refresh'));notificationsChanged();void fetchConversations(false);},
      status:state=>setReadSyncFailed(state==='failed'),
    });
    readSyncRetry.current=sync.retry;
    const recover=()=>{if(document.visibilityState==='visible')sync.retry();};
    window.addEventListener('online',recover);window.addEventListener('focus',recover);document.addEventListener('visibilitychange',recover);
    return()=>{sync.dispose();readSyncRetry.current=null;window.removeEventListener('online',recover);window.removeEventListener('focus',recover);document.removeEventListener('visibilitychange',recover);};
  },[activeConv?.id,messages,historyAway,mobileThread,leadInboxOpen,staffGroupOpen,workspacePanelOpen,fetchConversations,readScope,workspace,chatWorkspace]);


  const handleSendMessage = async (e: React.SyntheticEvent,reviewPrevious=false) => {
    e.preventDefault();
    if(nativeThread || (workspace&&!workspace.send)){toast.error('Messaging is not connected for this agency yet.');return;}
    const reply=reviewPrevious?draft.entry?.submission?.body:inputText;
    if (!reply?.trim() || !activeConv || sendLock.current) return;
    if(!draft.online){toast.error('You are offline. Your draft is kept; send it when the connection returns.');return;}

    const text = reply.trim();
    if(!activeConv.id){toast.error('Wait for a customer message before replying.');return;}
    if(text.length>1900){toast.error('Keep your reply within 1,900 characters.');return;}
    let attempt;try{attempt=draft.prepare(reviewPrevious);}catch(error){toast.error((error as Error).message);return;}
    sendLock.current=true;
    setSending(true);
    const conversation=activeConv.id;

    try {
      const res = workspace?.send ? await workspace.send(conversation,attempt.body,attempt.requestId,channelOf(activeConv.phone_number)==='Website'?'website':channelOf(activeConv.phone_number)==='Messenger'?'messenger':'whatsapp') : await fetch("/api/whatsapp-official/send", {
        method: "POST",
        signal: AbortSignal.timeout(55000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversation_id: activeConv.id,
          message_text: attempt.body,
          request_id: attempt.requestId
        })
      });

      const data = await res.json();
      const outcome=textSendOutcome(res.ok,data,attempt.previousUncertain);
      if (outcome!=='success') {
        draft.finish(attempt,outcome);
        toast.error(data.error==='PREVIEW_READ_ONLY'?'Preview only. Your draft is kept.':data.error==='WRITES_NOT_ENABLED'?'Messaging is awaiting activation. Your draft is kept.':data.error==='RESPONSE_WINDOW_CLOSED'?'Reply window closed. Wait for a customer message.':outcome==='needs_review'?'Send status is uncertain. Check delivery before sending again.':'Message not sent. Your draft is kept.');
      } else {
        draft.finish(attempt,'success');void historyRefresh();void fetchConversations(false);
      }
    } catch {
      draft.finish(attempt,'needs_review');
      toast.error("Send status is uncertain. Check delivery before sending again.");
    } finally {
      sendLock.current=false;setSending(false);
    }
  };

  const toggleAISwitch = async (convId: string, currentStatus: boolean) => {
    if(!workspace)return;
    const newStatus = !currentStatus;
    try {
      setTakingOver(true);
      await chatWorkspace('takeover',{id:convId,active:newStatus});
      setActiveConv(prev => prev ? ({ ...prev, is_ai_active: newStatus }) : prev);
      setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, is_ai_active: newStatus } : c)));
      toast.success(newStatus ? "AI replies enabled for the current channel mode" : "Human mode · AI paused");
    }catch(error){toast.error((error as Error).message);}finally{setTakingOver(false);}
  };

  const handleStartNewChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (workspace?.inboxReadOnly || !newChatPhone.trim()) return;
    let clean = newChatPhone.replace(/\D/g, "");
    if (clean.startsWith("01")) clean = "88" + clean;

    let existing = conversations.find((c) => c.phone_number === clean);
    if(usesPagedInbox&&!existing){
      newChatLookup.current?.abort();const controller=new AbortController();newChatLookup.current=controller;
      const submitted=newChatPhone;setNewChatChecking(true);
      try{
        const query={q:clean,channel:'whatsapp',inbox:'all',staff:'all',stage:'all'};
        let data:InboxPayload<Conversation>;
        if(workspace?.readInboxPage)data=verifyInboxPayload(await workspace.readInboxPage(query,null,null,controller.signal));
        else{const response=await fetch(inboxListUrl(query,{deferEligibility:true}),{cache:'no-store',signal:controller.signal});
          if(!response.ok)throw Error('Could not check existing chats. Your number is kept. Please retry.');
          data=verifyInboxPayload(await response.json() as InboxPayload<Conversation>);}
        if(controller.signal.aborted||!newChatInput.current.open||newChatInput.current.phone!==submitted||newChatInput.current.workspace!==workspace)return;
        existing=data.rows.find(row=>row.phone_number===clean);
      }catch{if(!controller.signal.aborted)toast.error('Could not check existing chats. Your number is kept. Please retry.');return;}
      finally{if(newChatLookup.current===controller){newChatLookup.current=null;setNewChatChecking(false);}}
    }
    if (existing) {
      chooseConversation(existing);
    } else {
      chooseConversation({
        id: null,
        phone_number: clean,
        contact_name: clean,
        is_ai_active: false,
        last_message: "",
        last_message_at: null
      });
    }
    setIsNewChatModal(false);
    setMobileThread(true);
    setNewChatPhone("");
  };

  const staffByPhone=useMemo(()=>new Map(staff.filter(s=>s.phone).map(s=>[normalizePhone(String(s.phone)),s])),[staff]);
  const namedConversations=useMemo(()=>conversations.map(c=>{
    const person=(c.phone_number.startsWith('fb:')||c.phone_number.startsWith('web:'))?undefined:staffByPhone.get(normalizePhone(c.phone_number));
    return person?{...c,contact_name:person.name,staff_contact:true,staff_image:person.image}:c;
  }),[conversations,staffByPhone]);
  const staffConversations=useMemo<Conversation[]>(()=>staff.filter(s=>s.phone&&normalizePhone(String(s.phone))).map(s=>{
    const phone=normalizePhone(String(s.phone));
    return {...(namedConversations.find(c=>!c.phone_number.startsWith('fb:')&&normalizePhone(c.phone_number)===phone)||{id:null,phone_number:phone,last_message:null,last_message_at:null,is_ai_active:false}),contact_name:s.name,staff_contact:true,staff_image:s.image};
  }),[staff,namedConversations]);
  const activeStaff=activeConv&&!activeConv.phone_number.startsWith('fb:')&&!activeConv.phone_number.startsWith('web:')?staffByPhone.get(normalizePhone(activeConv.phone_number)):undefined;
  const alInboxCurrent=alInboxState?.key===alInboxKey;
  const snapshotAt=workspace?.inboxReadOnly&&alInboxCurrent?alInboxState?.payload?.asOf:null;
  const searchPending=usesPagedInbox&&serverSearch!==searchTerm.trim();
  const inboxLoading=usesPagedInbox&&channelFilter!=='staff'?(searchPending||!alInboxCurrent||Boolean(alInboxState?.loading)):loading;
  const filteredConversations = useMemo(()=>usesPagedInbox&&channelFilter!=='staff'?(alInboxCurrent&&!searchPending?namedConversations:[]):(channelFilter==='staff'?staffConversations:namedConversations).filter(
    (c) =>
      (channelFilter==='staff'||matchesInbox(inboxFilter,c,customerContexts[c.id||'']?.work||c.work||emptyWork,actor?.username)) &&
      (staffFilter==='all'||c.assigned_staff===staffFilter) &&
      (stageFilter==='all'||(Boolean((customerContexts[c.id||'']?.work||c.work)?.version)&&(customerContexts[c.id||'']?.work||c.work)?.stage===stageFilter)) &&
      (channelFilter!=='instagram') && (channelFilter==='all'||channelFilter==='staff'||(channelFilter==='website'?String(c.phone_number).startsWith('web:'):channelFilter==='messenger'?String(c.phone_number).startsWith('fb:'):!String(c.phone_number).startsWith('fb:')&&!String(c.phone_number).startsWith('web:'))) && (c.contact_name?.toLocaleLowerCase().includes(deferredSearch) ||
      c.phone_number?.includes(deferredSearch) ||
      c.last_message?.toLocaleLowerCase().includes(deferredSearch))
  ).sort((a,b)=>Number(dueAt(customerContexts[b.id||'']?.work||b.work||emptyWork,now))-Number(dueAt(customerContexts[a.id||'']?.work||a.work||emptyWork,now))),[usesPagedInbox,alInboxCurrent,searchPending,channelFilter,staffConversations,namedConversations,inboxFilter,customerContexts,actor?.username,staffFilter,stageFilter,deferredSearch,now]);
  const summary={unread:conversations.filter(c=>(c.unread_count||0)>0).length,unassigned:conversations.filter(c=>!c.assigned_staff).length,followup:conversations.filter(c=>dueAt(customerContexts[c.id||'']?.work||c.work||emptyWork,now)).length};
  const openDetails=(followup=false)=>{if(!hasCustomerPanel)return;setShowDetails(true);setFollowupFocus(followup);};
  const inboxListRef=useRef<HTMLDivElement>(null);
  const inboxPosition=useRef<InboxScrollPosition|null>(null);
  const [inboxTopVisible,setInboxTopVisible]=useState(false);
  const inboxTopVisibleRef=useRef(false);
  const updateInboxTop=useCallback(()=>{
    const list=inboxListRef.current;
    const visible=Boolean(list&&list.clientHeight>0&&list.scrollTop>Math.max(600,list.clientHeight));
    if(visible!==inboxTopVisibleRef.current){inboxTopVisibleRef.current=visible;setInboxTopVisible(visible);}
  },[]);
  useEffect(()=>{window.addEventListener('resize',updateInboxTop);return()=>window.removeEventListener('resize',updateInboxTop);},[updateInboxTop]);
  const returnInboxToTop=()=>{
    const list=inboxListRef.current;if(!list)return;
    inboxPosition.current=null;
    list.querySelector<HTMLButtonElement>('[data-inbox-row]')?.focus({preventScroll:true});
    list.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  };
  const inboxScrollScope=JSON.stringify([workspace?.leads.key||'alislah',actor?.username,actor?.admin,searchTerm.trim(),channelFilter,inboxFilter,staffFilter,stageFilter]);
  useLayoutEffect(()=>{
    const saved=inboxPosition.current;
    if(!saved)return;
    if(saved.scope!==inboxScrollScope){inboxPosition.current=null;return;}
    if(mobileThread||inboxLoading)return;
    if(restoreInboxScroll(inboxListRef.current,inboxScrollScope,saved))inboxPosition.current=null;
  },[mobileThread,inboxLoading,inboxScrollScope,filteredConversations]);
  useLayoutEffect(()=>{updateInboxTop();},[mobileThread,inboxLoading,inboxScrollScope,filteredConversations,updateInboxTop]);
  const [dismissedProfile,setDismissedProfile]=useState<string|null>(null);
  const profileKey=activeConv?.id||null;
  const autoProfile=masterCrm&&profileKey!==null&&dismissedProfile!==profileKey&&!showDetails;
  const profileVisible=hasCustomerPanel&&Boolean(activeConv)&&(autoProfile||showDetails);
  function closeCustomerPanel(){
    setShowDetails(false);
    setDismissedProfile(profileKey);
    requestAnimationFrame(()=>{
      workspaceRoot.current?.querySelector<HTMLButtonElement>('[aria-label="Open customer and lead details"]')?.focus({preventScroll:true});
    });
  }
  const returnToInbox=useCallback(()=>{
    const focused=document.activeElement;
    if(focused instanceof HTMLElement&&workspaceRoot.current?.contains(focused))focused.blur();
    setMobileThread(false);setShowDetails(false);setSharedMediaOpen(false);setActionsOpen(false);
    setComposerTools(false);setEmojiOpen(false);setReactionMessage(null);
    setThreadSearchOpen(false);setThreadSearch('');setSearchMatchId(null);setIsNewChatModal(false);
    setWorkMenuOpen(false);setSettingsOpen(false);setFiltersOpen(false);setStaffGroupOpen(false);
    setConsumedConversationLink(null);
    returnConversationToInbox(window.history,window.location.href);
  },[]);
  useEffect(()=>{
    const back=(event:Event)=>consumeMobileChatBack(event,window.matchMedia('(max-width: 767px)').matches,[
      ()=>Boolean(workspaceRoot.current&&cancelTopChatDialog(workspaceRoot.current)),
      ()=>{const minimize=workspaceRoot.current?.querySelector<HTMLButtonElement>('[role="dialog"][aria-modal="true"] button[aria-label="Minimize call panel"]');if(!minimize)return false;minimize.click();return true;},
      ()=>{if(!isNewChatModal)return false;setIsNewChatModal(false);return true;},
      ()=>{if(!sharedMediaOpen)return false;setSharedMediaOpen(false);return true;},
      ()=>{if(!showDetails)return false;setShowDetails(false);return true;},
      ()=>{if(!reactionMessage)return false;setReactionMessage(null);return true;},
      ()=>{if(!composerTools&&!emojiOpen)return false;setComposerTools(false);setEmojiOpen(false);return true;},
      ()=>{if(!actionsOpen)return false;setActionsOpen(false);return true;},
      ()=>{if(!threadSearchOpen)return false;setThreadSearchOpen(false);setThreadSearch('');setSearchMatchId(null);return true;},
      ()=>{if(!filtersOpen)return false;setFiltersOpen(false);return true;},
      ()=>{if(!leadInboxOpen||!leadId)return false;navigateWorkspace(mobileLeadListLocation(window.location.href),false);return true;},
      ()=>{if(!mobileThread&&!staffGroupOpen&&!leadInboxOpen&&!workspacePanelOpen)return false;returnToInbox();return true;},
    ]);
    window.addEventListener('probashlink-back',back);
    return()=>window.removeEventListener('probashlink-back',back);
  },[isNewChatModal,sharedMediaOpen,showDetails,reactionMessage,composerTools,emojiOpen,actionsOpen,threadSearchOpen,filtersOpen,mobileThread,staffGroupOpen,leadInboxOpen,leadId,workspacePanelOpen,returnToInbox]);
  const chooseConversation=useCallback((conversation:Conversation,push=false)=>{
    if(window.matchMedia('(max-width: 767px)').matches)inboxPosition.current=captureInboxScroll(inboxListRef.current,inboxScrollScope);
    // The previous deep link has been handled. Polling during navigation must
    // not move an explicit selection back to that earlier customer.
    setConsumedConversationLink(linkedConversationId);
    setActiveConv(conversation);setMobileThread(true);setShowDetails(false);setDismissedProfile(null);
    const href=conversation.id?`${leadInboxPath}?conversation=${encodeURIComponent(conversation.id)}`:leadInboxPath;
    const mobile=window.matchMedia('(max-width: 767px)').matches;
    navigateConversationHistory(window.history,window.location.href,inboxUrl(href),pushConversationHistory(push,mobile,mobileThread,conversation.id),mobile);
  },[linkedConversationId,mobileThread,inboxUrl,inboxScrollScope,setMobileThread]);
  const chooseInquiry=(id:string)=>{
    if(!workspace||!centralChats)return;
    setActiveConv(null);setMobileThread(true);setShowDetails(false);setSharedMediaOpen(false);
    const mobile=window.matchMedia('(max-width: 767px)').matches;
    if(mobile)inboxPosition.current=captureInboxScroll(inboxListRef.current,inboxScrollScope);
    navigateConversationHistory(window.history,window.location.href,inboxUrl(leadInboxPath+'?conversation=inquiry:'+id),
      pushConversationHistory(false,mobile,mobileThread,id),mobile);
  };
  const navigationScope=JSON.stringify([threadParam,leadInboxOpen,workspacePanelOpen]);
  const [previousNavigationScope,setPreviousNavigationScope]=useState(navigationScope);
  if(previousNavigationScope!==navigationScope){
    setPreviousNavigationScope(navigationScope);
    if(inquiryId){setActiveConv(null);setMobileThread(true);}
    if(!threadParam&&!leadInboxOpen&&!workspacePanelOpen&&typeof window!=='undefined'&&window.matchMedia('(max-width: 767px)').matches)setMobileThread(false);
  }
  const canSelectLinked=!leadInboxOpen&&!workspacePanelOpen&&Boolean(linkedConversationId)&&!(usesPagedInbox&&alInboxState?.accessReset);
  const linkedSelection=canSelectLinked?conversations.find(item=>item.id===linkedConversationId):undefined;
  if(!canSelectLinked&&consumedConversationLink!==null)setConsumedConversationLink(null);
  if(linkedSelection&&consumedConversationLink!==linkedConversationId){setConsumedConversationLink(linkedConversationId);setActiveConv(linkedSelection);setMobileThread(true);}
  useEffect(()=>{
    if(canSelectLinked&&!linkedSelection&&usesPagedInbox)void refreshConversations();
  },[canSelectLinked,linkedSelection,usesPagedInbox,linkedConversationId,refreshConversations]);
  const conversationRows=useMemo(()=>filteredConversations.map(conv=>{
              const work=customerContexts[conv.id||'']?.work||conv.work;
              return <button key={conv.id||conv.phone_number} data-inbox-row={conv.id||conv.phone_number} className={`${chatTheme.conversation} ${!workspace?chatTheme.compactConversation:''} ${activeConv?.phone_number===conv.phone_number?chatTheme.selected:''}`} aria-label={`Open conversation with ${conv.contact_name||conv.phone_number}`} aria-pressed={activeConv?.phone_number===conv.phone_number} onClick={()=>chooseConversation(conv)}>
                <span className={chatTheme.avatar}>{conv.staff_contact?<StaffAvatar key={conv.staff_image} src={conv.staff_image} fallback={workspace?.logo}/>:workspace?<LeadAvatar leadId={conv.lead_id}/>:<StaffChatAvatar number={conv.staff_chat_id}/>}</span>
                <span className={chatTheme.conversationBody}>
                  <span className={chatTheme.conversationTop}><strong>{conv.contact_name||conv.phone_number}</strong><time className={conv.unread_count?chatTheme.unreadTime:''}>{channelFilter!=='staff'?inboxTime(conv.last_message_at,new Date(now)):''}</time></span>
                  <span className={chatTheme.previewLine}><span>{channelFilter==='staff'?conv.phone_number:conv.last_message||'No messages yet'}</span>{channelFilter!=='staff'&&Boolean(conv.unread_count)&&<b className={chatTheme.unread}>{conv.unread_count}</b>}</span>
                  {channelFilter!=='staff'&&<span className={chatTheme.contextLine}>{workspace?<>{channelOf(conv.phone_number)} · {conv.assigned_staff||'Unassigned'}</>:<span className={chatTheme.inboxContextText} title={`${channelOf(conv.phone_number)} · ${conv.assigned_staff||'Unassigned'}`}>{channelOf(conv.phone_number)} · {conv.assigned_staff||'Unassigned'}</span>}{work&&dueAt(work,now)?(workspace?<span className={chatTheme.due}>Follow-up due</span>:null):conv.is_ai_active?<Bot size={12} aria-label="AI active"/>:null}</span>}
                </span>
              </button>;
            }),[filteredConversations,customerContexts,activeConv?.phone_number,channelFilter,now,chooseConversation,workspace]);
  const visibleInquiries=centralFiltersMatch&&serverSearch===searchTerm.trim()?centralFeed.rows:[];
  const combinedRows=visibleInquiries.length?[
    ...conversationRows.map((node,index)=>({at:Date.parse(filteredConversations[index].last_message_at||'')||0,node})),
    ...visibleInquiries.map(row=>({at:Date.parse(row.lastAt)||0,node:<InquiryChatRowButton key={'inquiry:'+row.id} row={row} active={inquiryId===row.id} onSelect={()=>chooseInquiry(row.id)}/>})),
  ].sort((a,b)=>b.at-a.at).map(item=>item.node):conversationRows;
  useLayoutEffect(() => {
    const input = composerRef.current;
    if (!input || !workspaceRoot.current) return;
    return bindComposerSize(input,workspaceRoot.current);
  }, [inputText, draftKey, mobileThread, voiceActive]);
  const chooseChannel=(value:string)=>{setChannelFilter(value);setMobileThread(false);};
  const threadMatches=useMemo(()=>threadSearch.trim()?messages.filter(m=>m.content?.toLocaleLowerCase().includes(threadSearch.trim().toLocaleLowerCase())).map(m=>m.id).reverse():[],[messages,threadSearch]);
  const searchIndex=searchMatchId?threadMatches.indexOf(searchMatchId):-1;
  const findInThread=(step=1)=>{if(!threadMatches.length)return;const index=searchIndex<0?0:(searchIndex+step+threadMatches.length)%threadMatches.length;const id=threadMatches[index];setSearchMatchId(id);historyStopFollowing();document.getElementById(`chat-message-${id}`)?.scrollIntoView({block:'center',behavior:'instant'});historyOnScroll();};
  useEffect(()=>{
    const close=(event:KeyboardEvent)=>{if(event.key==='Escape'){setActionsOpen(false);setComposerTools(false);setEmojiOpen(false);setFiltersOpen(false);setShowDetails(false);setThreadSearchOpen(false);setIsNewChatModal(false);}};
    window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);
  },[]);


  async function reassignConversation(username:string){
    if(!workspace?.action||workspace.inboxReadOnly||!actor?.admin||!controlsAvailable||!activeConv||assignmentLock.current)return;
    const action=eligibleReassignment(activeConv,username,eligibleOptions);
    if(!action)return;
    assignmentLock.current=true;setAssignmentSaving(true);
    try{
      await chatWorkspace('reassign',action);
      await fetchConversations(false);
    }catch(error){toast.error(error instanceof Error?error.message:'Assignment could not be confirmed.');}
    finally{assignmentLock.current=false;setAssignmentSaving(false);}
  }

  return (
    <div ref={workspaceRoot} className={chatTheme.root} data-workspace-embedded={embedded||staffRuntime?.profile.role==='Staff'||undefined} data-staff-embedded={staffRuntime?.profile.role==='Staff'||undefined} data-master-crm={masterCrm||undefined} data-company={workspace?.leads.key} data-offline={!draft.online||undefined}>
      <Toaster position="top-center" />
      {(!workspace||workspace.callingCompany)&&<WhatsAppCallingCenter company={workspace?.callingCompany} conversation={activeConv&&channelOf(activeConv.phone_number)==='WhatsApp'?activeConv.id:null} name={activeConv?.contact_name||activeConv?.phone_number||''}/>}
      <nav className={chatTheme.rail} aria-label="Chat navigation">
        <button className={`${chatTheme.icon} ${chatTheme.chatsRail} ${!staffGroupOpen&&!leadInboxOpen&&!workspacePanelOpen?chatTheme.railActive:''}`} aria-label={`All chats, ${countText}`} title={countText} onClick={()=>{showChats();setStaffGroupOpen(false);chooseChannel('all');setInboxFilter('all');}}><MessageCircle size={24}/>{!!unreadCount&&<span className={chatTheme.chatUnread} aria-label={`${unreadCount} unread messages`}>{unreadCount>99?'99+':unreadCount}</span>}</button>
        {(workspace||masterCrm)&&<button className={`${chatTheme.icon} ${chatTheme.leadRail} ${leadInboxOpen?chatTheme.railActive:''}`} aria-label={`Lead Inbox${centerCounts.newLeads===null?'':`, ${centerCounts.newLeads} new leads`}`} title="Lead Inbox" onPointerEnter={()=>{void loadLeadInbox();}} onFocus={()=>{void loadLeadInbox();}} onClick={showLeads}><ClipboardList size={23}/><LeadCountBadge count={centerCounts.newLeads} showZero={workspace?.showZeroLeadCount}/></button>}
        {!workspace?.inboxReadOnly&&<button className={`${chatTheme.icon} ${staffGroupOpen&&!leadInboxOpen&&!workspacePanelOpen?chatTheme.railActive:''}`} aria-label={`Staff Group, ${centerCounts.groupUnread??'…'} unread messages`} title="Staff Group" onClick={()=>{showChats();setStaffGroupOpen(true);}}><MessagesSquare size={23}/>{!!centerCounts.groupUnread&&<span className={chatTheme.chatUnread}>{centerCounts.groupUnread>99?'99+':centerCounts.groupUnread}</span>}</button>}
        {(!workspace||workspace.callingCompany)&&<CallingLauncher className={chatTheme.icon} iconOnly iconSize={23} label="Call center"/>}
        {(workspace||masterCrm)&&!workspace?.inboxReadOnly&&<button className={`${chatTheme.icon} ${searchParams.get('view')==='followups'?chatTheme.railActive:''}`} aria-label={`Follow-ups, ${centerCounts.overdue??'…'} missed / overdue`} title="Follow-ups" onClick={showFollowUps}><Clock3 size={23}/>{!!centerCounts.overdue&&<span className={chatTheme.chatUnread}>{centerCounts.overdue>99?'99+':centerCounts.overdue}</span>}</button>}
        {(workspace||masterCrm)&&!workspace?.inboxReadOnly&&<button className={`${chatTheme.icon} ${searchParams.get('view')==='reports'?chatTheme.railActive:''}`} aria-label="Work reports" title="Work reports" onPointerEnter={()=>{void loadLeadReports();}} onFocus={()=>{void loadLeadReports();}} onClick={()=>navigateInbox(`${leadInboxPath}?view=reports`)}><ChartNoAxesCombined size={23}/></button>}
        <div className={chatTheme.railBottom}>

          <button className={chatTheme.icon} aria-label="Open chat settings" title="Settings" aria-haspopup="dialog" onClick={()=>setSettingsOpen(true)}><Settings size={22}/></button>
          {workspace&&<Link className={chatTheme.icon} href={workspace.home} aria-label="Back to dashboard" title="Back to dashboard"><LayoutDashboard size={22}/></Link>}
          <span className={chatTheme.brandAvatar} title={workspace?.name??'AL ISLAH INTERNATIONAL'}><BrandLogo role="staff" theme={theme} mode="mark"/></span>
        </div>
      </nav>
      {masterCrm&&<nav className={chatTheme.crmTabs} data-thread={mobileThread&&!leadInboxOpen&&!workspacePanelOpen||undefined} aria-label="Organization CRM">
        <Link prefetch={false} href="/admin?view=inbox&scope=all">All organizations</Link>
        <button type="button" aria-current={!leadInboxOpen&&!workspacePanelOpen&&!staffGroupOpen?'page':undefined} onClick={()=>{showChats();setStaffGroupOpen(false);}}>Unified inbox</button>
        <button type="button" aria-current={leadInboxOpen?'page':undefined} onClick={showLeads}>Leads</button>
        {!workspace?.inboxReadOnly&&<>
          <button type="button" aria-current={searchParams.get('view')==='followups'?'page':undefined} onClick={showFollowUps}>Follow-ups</button>
          <button type="button" aria-current={searchParams.get('view')==='reports'?'page':undefined} onClick={()=>navigateInbox(leadInboxPath+'?view=reports')}>Performance</button>
        </>}
        {!workspace?.inboxReadOnly&&<button type="button" aria-current={staffGroupOpen?'page':undefined} onClick={()=>{showChats();setStaffGroupOpen(true);}}>Staff group</button>}
        {(!workspace||workspace.callingCompany)&&<CallingLauncher className={chatTheme.icon} iconOnly iconSize={20} label="Call center"/>}
        <button type="button" aria-haspopup="dialog" onClick={()=>setSettingsOpen(true)}>Chat settings</button>
      </nav>}
      {workspacePanelOpen?<section className={chatTheme.embeddedWorkspace} aria-label={searchParams.get('view')==='followups'?'Follow-ups workspace':'Work reports'}><header className={chatTheme.embeddedHeader}><button onClick={showChats}><ChevronLeft size={20}/> Back to chats</button><Link href={workspace?.home??"/management/dashboard"}>Dashboard</Link></header>{searchParams.get('view')==='followups'?<FollowUpsWorkspace workspace={workspace?.followups} teamView={actor?.admin===true}/>:(workspace?workspace.reports:<LeadReports/>)}</section>:leadInboxOpen?<LeadInbox workspace={workspace?.leads} readAccessError={companyAccessError} verifiedUserId={draftScope?.userId} actorUnavailable={!loading&&!actor} onReconnect={()=>void fetchConversations(true)} actor={actor} selectedId={leadId} onSelect={id=>navigateInbox(leadInboxHref(id))} onBack={showChats} onOpenConversation={async(id,snapshot)=>{
        let rows:Conversation[]|undefined;
        if(usesPagedInbox){
          const revision=++leadConversationRequest.current;requestedConversationRef.current=id;
          try{const result=await alInboxPager.refresh(id);if(revision!==leadConversationRequest.current)return;const latest=alInboxPager.snapshot();rows=result&&latest.selectedId===id&&latest.payload?.selected?[latest.payload.selected]:[];}
          finally{if(revision===leadConversationRequest.current)requestedConversationRef.current=null;}
        }
        else rows=await fetchConversations(false);
        const conversation=!usesPagedInbox?(rows?.find(row=>row.id===id)||(snapshot?.id===id?snapshot:undefined)||conversations.find(row=>row.id===id)):rows?.find(row=>row.id===id);
        if(conversation){chooseConversation(conversation,true);setStaffGroupOpen(false);}
        else toast.error('Conversation not found. Refresh Chats.');
      }}/>:staffGroupOpen?<StaffGroup workspace={workspace} onBack={()=>setStaffGroupOpen(false)}/>:<div className={chatTheme.workspace}>
        <section className={`${chatTheme.inbox} ${mobileThread?chatTheme.mobileHidden:''}`} aria-label="Conversation inbox">
          <header className={chatTheme.inboxHeader}>
            <div className={chatTheme.inboxActions}><NotificationBell company={isCompanyId(workspace?.leads.key)?workspace.leads.key:'alislah'} identity={draftScopeKey(draftScope)||actor?.username||'unverified'} language="en" preview={isReadOnlyPreview||!actor} className={chatTheme.icon}/>
              {inboxTopVisible&&channelFilter!=='staff'&&!inboxLoading&&filteredConversations.length>0&&<button type="button" className={chatTheme.inboxTop} onClick={returnInboxToTop}><ArrowUp size={16} aria-hidden="true"/><span>ওপরে ফিরুন</span></button>}
              {!workspace?.inboxReadOnly&&<button className={chatTheme.newChatAction} aria-label="Start new WhatsApp chat" title="New chat" onClick={()=>setIsNewChatModal(true)}><Plus size={27}/></button>}
            </div>
            {!masterCrm&&<BrandLogo role="staff" theme={theme} compact/>}
            <div className={chatTheme.inboxHeading}>
              <h1>{channelFilter==='staff'?'Staff conversations':'Customer inbox'}</h1>
              {workspace&&<p title={workspace.name}>{workspace.shortName??workspace.name}</p>}
            </div>
          </header>
          {assignedInboxLink}
          {typeof snapshotAt==='string'&&<p className={chatTheme.caption}>Records as of {new Date(snapshotAt).toLocaleString('en-GB',{timeZone:'Asia/Dhaka'})} (Dhaka)</p>}
          {workspace?.showZeroLeadCount&&<CompanyLeadTotal source={workspace.leads} actorKey={workspace.leadCountScope??null}/>}
          <div className={chatTheme.searchWrap}><Search size={21}/><input aria-label="Search conversations" value={searchTerm} maxLength={1900} onChange={e=>setSearchTerm(e.target.value)} placeholder="Search"/>{searchTerm&&<button aria-label="Clear search" onClick={()=>setSearchTerm('')}><X size={18}/></button>}</div>
          {!workspace?.inboxReadOnly&&!draft.online&&<div className={chatTheme.connectionNotice} role="status">Offline. Loaded chats remain visible; reconnect to refresh or send. Messages will not send automatically.</div>}
          <div className={chatTheme.inboxViews} role="group" aria-label="Inbox views">
            <button aria-pressed={inboxFilter==='all'} onClick={()=>setInboxFilter('all')}>All</button>
            <button aria-pressed={inboxFilter==='unread'} onClick={()=>setInboxFilter('unread')}>Unread{!!unreadCount&&<small>{unreadCount>99?'99+':unreadCount}</small>}</button>
            {workspace&&<button aria-pressed={inboxFilter==='mine'} onClick={()=>setInboxFilter('mine')}>My chats</button>}
            {(workspace||actor?.admin)&&<button aria-label={workspace?'More inbox filters':'Filter by staff'} aria-expanded={filtersOpen} aria-pressed={filtersOpen||(!workspace?staffFilter!=='all':!['all','unread','mine'].includes(inboxFilter))} onClick={()=>setFiltersOpen(!filtersOpen)}><SlidersHorizontal size={18}/></button>}
          </div>
          {(workspace||actor?.admin)&&filtersOpen&&<div className={chatTheme.filterPanel}>
            {workspace&&!workspace.inboxReadOnly&&<div className={chatTheme.filters}>{[...(actor?.admin?[['unassigned','Unassigned']]:[]),['followup','Follow-up'],['closed','Closed']].map(([value,label])=><button key={value} aria-pressed={inboxFilter===value} onClick={()=>setInboxFilter(value)}>{label}</button>)}</div>}
            {workspace&&<label>Channel<select aria-label="Conversation channel" value={channelFilter} onChange={e=>chooseChannel(e.target.value)}><option value="all">All conversations</option><option value="whatsapp">WhatsApp only</option><option value="messenger">Messenger only</option><option value="website">Website only</option><option value="instagram">Instagram only</option></select></label>}
            {(workspace||actor?.admin)&&<div className={chatTheme.filterGrid} style={!workspace?{gridTemplateColumns:'1fr'}:undefined}>
              {workspace&&!workspace.inboxReadOnly&&<label>Status<select aria-label="Filter by conversation status" value={stageFilter} onChange={e=>setStageFilter(e.target.value)}><option value="all">All statuses</option>{['New','Active','Waiting','Follow-up','Closed'].map(stage=><option key={stage}>{stage}</option>)}</select></label>}
              {actor?.admin&&<label>Staff<select aria-label="Filter by assigned staff" value={staffFilter} onChange={e=>setStaffFilter(e.target.value)}><option value="all">All staff</option>{(usesPagedInbox?alInboxState?.page?.staffOptions||[]:[...new Set(conversations.map(c=>c.assigned_staff).filter(Boolean))].sort()).map(name=><option key={name!} value={name!}>{name}</option>)}</select></label>}
            </div>}
            {workspace&&(!usesPagedInbox?<p className={chatTheme.caption}>Loaded {conversations.length} · Unread {summary.unread} · Unassigned {summary.unassigned} · Due{isReadOnlyPreview?' (local)':''} {summary.followup}</p>:<p className={chatTheme.caption}>Accessible chats {alInboxCurrent && alInboxState?.page?alInboxState.page.authorizedTotal:'…'} · Unread chats {alInboxCurrent&&alInboxState?.page?alInboxState.page.summary.unread+(centralFeed.page?.unreadChats??0):'…'}{!workspace.inboxReadOnly&&<> · Unassigned {alInboxCurrent?alInboxState?.page?.summary.unassigned??'…':'…'} · Due {alInboxCurrent?alInboxState?.page?.summary.followup??'…':'…'}</>}</p>)}
            {actor?.admin&&workspace?.assignmentHealth&&<ChatAssignmentHealth load={workspace.assignmentHealth}/>}
            {workspace&&<div className={chatTheme.settingsRow}><button onClick={()=>void fetchConversations(true)} disabled={loading}><RefreshCw size={16} className={loading?'animate-spin':''}/>Refresh</button></div>}
          </div>}
          {(channelFilter!=='all'||!['all','unread','mine'].includes(inboxFilter)||staffFilter!=='all'||stageFilter!=='all')&&<button className={chatTheme.activeFilter} onClick={()=>{setChannelFilter('all');setInboxFilter('all');setStaffFilter('all');setStageFilter('all');}}>{channelFilter!=='all'?channelFilter:inboxFilter} · {staffFilter!=='all'?staffFilter:stageFilter!=='all'?stageFilter:'Filtered'}<X size={14}/></button>}
          {channelFilter==='staff'&&staffError&&<p role="alert" className="p-3 text-sm text-ink-red-700">Could not load staff. Please retry.</p>}
          <div ref={inboxListRef} onScroll={updateInboxTop} className={`${chatTheme.conversationList} custom-scrollbar`}>
            {centralChats&&centralFeed.failed&&<div role="alert" className="p-3 text-sm">Central inquiries could not be loaded. <button className="underline" onClick={centralFeed.refresh}>Retry</button></div>}
            {usesPagedInbox&&alInboxCurrent&&alInboxState?.error&&<div role="alert"  className="p-3 text-sm text-ink-red-700">{alInboxState.error} <button className="underline" onClick={()=>void fetchConversations(true)}>Retry</button></div>}
            {((inboxLoading&&!visibleInquiries.length)||(channelFilter==='staff'&&staffLoading))?<div aria-label="Loading conversations" className="space-y-5 p-4">{Array.from({length:7},(_,i)=><div key={i} className="flex animate-pulse items-center gap-3"><span className="h-12 w-12 rounded-full bg-surface-slate-200"/><span className="flex-1 space-y-3"><i className="block h-3 w-2/3 rounded bg-surface-slate-200"/><i className="block h-2 w-full rounded bg-surface-slate-100"/></span></div>)}</div>:combinedRows.length===0?(usesPagedInbox&&alInboxState?.error?null:<p className={chatTheme.emptyList}>{channelFilter==='instagram'?'Instagram is not connected yet. Conversations will appear here after setup.':'No conversations found.'}</p>):combinedRows}
            {centralFiltersMatch&&centralFeed.page?.next&&<button type="button" className="p-3 underline" onClick={centralFeed.more}>Load more Central inquiries</button>}
            {workspace&&usesPagedInbox&&channelFilter!=='staff'&&!inboxLoading&&alInboxCurrent&&alInboxState?.page&&<div className="p-3 text-center text-sm">{workspace&&<p role="status" className={chatTheme.caption}>Showing {filteredConversations.length+visibleInquiries.length} of {alInboxState.page.total+(centralFiltersMatch?(centralFeed.page?.total??0):0)} matching chats</p>}{alInboxState.page.hasMore&&<button className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 py-2" disabled={alInboxState.loadingMore||alInboxState.refreshing} onClick={()=>void loadMoreConversations()}>{alInboxState.loadingMore?<><Loader2 size={16} className="animate-spin"/>Loading more…</>:'Load more chats'}</button>}</div>}
          </div>
        </section>
        {inquiryId&&centralChats&&centralFeed.page?<MahmudaInquiryThread key={centralChats.actor+':'+centralChats.scope+':'+inquiryId} id={inquiryId} canMarkSeen={centralFeed.page.canMarkSeen===true} canSendReply={centralFeed.page.canSendReply===true} row={centralFeed.rows.find(row=>row.id===inquiryId)} access={centralChats} mobile={mobileThread} back={returnToInbox} revision={centralFeed.revision} onRead={centralFeed.refresh}/>:activeConv?<section className={`${chatTheme.thread} ${!mobileThread?chatTheme.mobileHidden:''}`} aria-label="Active conversation">
          <header className={chatTheme.threadHeader}>
            <button className={`${chatTheme.icon} ${chatTheme.mobileOnly}`} aria-label="Back to conversations" onClick={returnToInbox}><ChevronLeft size={24}/></button>
            {hasCustomerPanel?<button className={chatTheme.contactHeader} onPointerEnter={()=>void import('./CustomerPanel')} onFocus={()=>void import('./CustomerPanel')} onClick={()=>openDetails()} aria-label="Open customer and lead details" aria-expanded={showDetails||undefined}>
              <span className={chatTheme.smallAvatar}>{activeStaff?<StaffAvatar key={activeStaff.image} src={activeStaff.image} fallback={workspace?.logo}/>:<LeadAvatar leadId={activeConv.lead_id}/>}</span>
              <span><strong>{activeStaff?.name||activeConv.contact_name||activeConv.phone_number}</strong><small title={activeConv.phone_number}>{channelOf(activeConv.phone_number)}{activeConv.lead_id?` · Lead #${activeConv.lead_id}`:''}</small></span>
            </button>:<div className={chatTheme.contactHeader}>
              <span className={chatTheme.smallAvatar}>{activeStaff?<StaffAvatar key={activeStaff.image} src={activeStaff.image} fallback={workspace?.logo}/>:workspace?<LeadAvatar leadId={activeConv.lead_id}/>:<StaffChatAvatar number={activeConv.staff_chat_id}/>}</span>
              <span><EditableChatName key={activeConv.id||activeConv.phone_number} name={activeStaff?.name||activeConv.contact_name||activeConv.phone_number} disabled={Boolean(workspace)||Boolean(activeStaff)||!activeConv.id||isReadOnlyPreview} onSave={async name=>{
                const id=activeConv.id,previous=activeConv.contact_name??null;
                const saved=await chatWorkspace('rename',{id,name,previous}) as {id:string;contact_name:string};
                if(saved.id!==id||saved.contact_name!==name)throw Error('নাম সংরক্ষণের ফল নিশ্চিত করা যায়নি। চ্যাট রিফ্রেশ করুন।');
                setConversations(rows=>rows.map(row=>row.id===id?{...row,contact_name:saved.contact_name}:row));
                setActiveConv(row=>row?.id===id?{...row,contact_name:saved.contact_name}:row);
              }}/><small title={activeConv.phone_number}>{channelOf(activeConv.phone_number)}{workspace?(activeConv.lead_id?` · Lead #${activeConv.lead_id}`:''):(staffChatNumber(activeConv.staff_chat_id)?` · ID #${activeConv.staff_chat_id}`:'')}</small></span>
            </div>}
            {channelOf(activeConv.phone_number)==='WhatsApp'&&<WhatsAppCallingInfo apiCalling={!workspace||Boolean(workspace.callingCompany)} key={activeConv.id||activeConv.phone_number}/>}
            <button className={chatTheme.icon} aria-label="Search in conversation" title="Search messages" aria-expanded={threadSearchOpen} onClick={()=>setThreadSearchOpen(!threadSearchOpen)}><Search size={21}/></button>
            <button className={chatTheme.icon} aria-label="Conversation actions" title="Conversation actions" aria-expanded={actionsOpen} onClick={()=>setActionsOpen(!actionsOpen)}><MoreVertical size={22}/></button>
          </header>
          {actionsOpen&&<div className={chatTheme.actionMenu}>
            <p className={chatTheme.conversationMeta}><strong>{activeConv.phone_number}</strong><span>{activeConv.assigned_staff||'Unassigned'} · {nativeThread&&nativeWhatsApp?.actorId?'WhatsApp history':workspace?.inboxReadOnly?'Read-only history':activeConv.is_ai_active?'AI assistant':'Staff conversation'}</span></p>
            {hasCustomerPanel&&<button onClick={()=>{openDetails();setActionsOpen(false);}}><PanelRight size={18}/>Customer / Lead</button>}
            {(!workspace||workspace.mediaSource)&&<button onClick={()=>{setSharedMediaOpen(true);setActionsOpen(false);}}><Images size={18}/>{workspace?'Media, links and docs':'Files & links'}</button>}
            {hasCustomerPanel&&<button onClick={()=>{openDetails(true);setActionsOpen(false);}}><Clock3 size={18}/>Schedule follow-up</button>}
            {workspace&&!workspace.inboxReadOnly&&activeConv.id&&<button disabled={takingOver||!controlsAvailable} onClick={()=>void toggleAISwitch(activeConv.id!,activeConv.is_ai_active)}><Bot size={18}/>{activeConv.is_ai_active?'Take over from AI':'Return to AI'}</button>}
            {workspace&&!workspace.inboxReadOnly&&actor?.admin&&activeConv.id&&<label>Assigned staff<select aria-label="Assigned staff" disabled={assignmentSaving||!controlsAvailable||!workspace.action||activeConv.lead_id!=null} title={activeConv.lead_id!=null?'Lead owner is permanent':undefined} value={activeConv.assigned_staff||''} onChange={event=>void reassignConversation(event.target.value)}><option value="" disabled>Unassigned</option>{activeConv.assigned_staff&&!eligibleOptions.some(s=>s.username===activeConv.assigned_staff)&&<option value={activeConv.assigned_staff}>{activeConv.assigned_staff}</option>}{eligibleOptions.map(s=><option key={s.username} value={s.username}>{s.name}</option>)}</select></label>}
            {workspace&&<Link href={workspace.home}><LayoutDashboard size={18}/>Back to dashboard</Link>}
          </div>}
          {threadSearchOpen&&<form className={chatTheme.threadSearch} onSubmit={e=>{e.preventDefault();findInThread();}}><Search size={17}/><input autoFocus aria-label="Search loaded messages" placeholder="Search loaded messages" value={threadSearch} onChange={e=>{setThreadSearch(e.target.value);setSearchMatchId(null);}}/><span role="status" aria-live="polite">{searchIndex<0?0:searchIndex+1}/{threadMatches.length}</span><button type="submit" aria-label="Older search result" disabled={!threadMatches.length}><ChevronUp size={20}/></button><button type="button" aria-label="Newer search result" disabled={!threadMatches.length} onClick={()=>findInThread(-1)}><ChevronDown size={20}/></button><button type="button" aria-label="Close message search" onClick={()=>{setThreadSearchOpen(false);setThreadSearch('');setSearchMatchId(null);}}><X size={17}/></button></form>}
          {!workspace?.inboxReadOnly&&!draft.online&&<div className={chatTheme.connectionNotice} role="status">Offline. Your draft is kept here; its saved status appears below. Reconnect, then choose Send or Check status; messages will not send automatically.</div>}
          {readSyncFailed&&<div className={chatTheme.connectionNotice} role="status">পড়া হয়েছে—এই তথ্য সিঙ্ক হয়নি। <button onClick={()=>readSyncRetry.current?.()}>আবার সিঙ্ক করুন</button></div>}
          {draft.online&&(!historyConnected||historyError)&&<div className={chatTheme.connectionNotice} role="status">{messages.length ? 'Could not refresh messages.' : 'Could not load messages.'} <button onClick={()=>void historyRefresh()}>Retry</button></div>}
          <div ref={messageScrollerRef} aria-label="Message history" className={`${chatTheme.messages} custom-scrollbar`} onScroll={historyOnScroll}>
            <div ref={messageContentRef}>
            {historyHasMore&&<div className={chatTheme.historyControl}><button disabled={historyLoadingOlder} onClick={()=>void historyLoadOlder()}>{historyLoadingOlder?'Loading history…':'Load older messages'}</button></div>}
            <ChatMessageThread messages={messages} loading={historyLoading} error={historyError} threadSearch={threadSearch} searchMatchId={searchMatchId} reactionMessage={reactionMessage} onReactionChange={setReactionMessage} reactions={teamReactions} preview={isReadOnlyPreview} now={now} conversationId={activeConv.id} phoneNumber={activeConv.phone_number} workspace={workspace} voiceCompany={workspace?.inboxReadOnly?undefined:voiceOwner?.company} readingStatus={assistanceStatus.scope===assistanceScope?assistanceStatus:undefined} onReadMessage={assistanceEnabled&&!voiceActive&&!voicePending&&!sending&&draft.online?requestAssistanceRead:undefined}/>

            </div>
          </div>
          {teamReactions.error&&<p className={chatTheme.teamNotice} role="alert">{teamReactions.error}</p>}
          {workspace?.inboxReadOnly||nativeThread?<div className={chatTheme.composerArea}>
            {historyAway&&<button className={chatTheme.jumpLatest} aria-label="Jump to latest message" onClick={historyJump}><ChevronDown size={24}/></button>}
            {nativeThread && nativeWhatsApp && nativeActorVerified && voiceOwner && !activeConv.staff_contact
              ? <NativeWhatsAppReply key={voiceOwner.key} company={nativeWhatsApp.company} conversation={voiceOwner.conversation}
                  isCurrent={isCurrentNativeThread} draft={draft} assignedInboxLink={assignedInboxLink}
                  onSent={()=>{void historyRefresh();void fetchConversations(false);}}/>
              : <><p className={chatTheme.teamNotice}>This conversation history is read-only.</p>{assignedInboxLink}</>}
          </div>:<div className={chatTheme.composerArea}>
          {activeConv.id&&!activeConv.phone_number.startsWith('web:')&&mediaPermission.status!=='ready'&&<div className={chatTheme.mediaPermission} role="status" aria-live="polite">
            {mediaPermission.status==='loading'&&<Loader2 size={15} className="animate-spin" aria-hidden="true"/>}
            <span>{mediaPermissionText[mediaPermission.status]}</span>
            {['temporary','signed_out'].includes(mediaPermission.status)&&<button type="button" onClick={()=>{setMediaCheck({conversation:activeConv.id!,state:pendingMediaPermission});setMediaRetry(n=>n+1);}}>Retry</button>}
          </div>}

          {websiteVoiceOwner&&websiteVoiceStatus!=='ready'&&<div className={chatTheme.mediaPermission} role="status" aria-live="polite">
            {websiteVoiceStatus==='loading'&&<Loader2 size={15} className="animate-spin" aria-hidden="true"/>}
            <span>{websiteVoiceStatus==='loading'?'Checking website voice…':websiteVoiceStatus==='signed_out'?'Sign in again to send voice messages.':websiteVoiceStatus==='temporary'?'Could not check website voice. Retry to check availability.':'Voice messages are not enabled for this website conversation.'}</span>
            {['temporary','signed_out'].includes(websiteVoiceStatus)&&<button type="button" onClick={()=>setMediaRetry(n=>n+1)}>Retry</button>}
          </div>}

          {historyAway&&<button className={chatTheme.jumpLatest} aria-label="Jump to latest message" title="Jump to latest message" onClick={historyJump}>{historyNewCount>0&&<span aria-label={`${historyNewCount} new messages`} className={chatTheme.newMessageCount}>{historyNewCount>99?'99+':historyNewCount}</span>}<ChevronDown size={24}/></button>}

            {draft.entry?.submission&&<div className={chatTheme.outbox} role="status"><span>{draft.entry.submission.body}</span><DeliveryStatus compact status={draft.entry.submission.state}/><small>{draft.entry.submission.state==='sending'?'Sending…':draft.entry.submission.state==='needs_review'?'Status uncertain. Check this message before sending another reply.':'Not sent. Your draft is kept.'}</small>{draft.entry.submission.state==='needs_review'&&<button type="button" disabled={sending||!draft.online} onClick={e=>{void handleSendMessage(e,true);}}>Check message</button>}</div>}
            <ComposerTools allowCamera={Boolean(workspace)} messengerLocationAsLink={!workspace||Boolean(workspace.deliveryFetch)} deliveryFetch={workspace?.deliveryFetch} websiteVoice={websiteVoiceOwner?{company:websiteVoiceOwner.company,enabled:canUseWebsiteVoice}:undefined} onPendingVoiceChange={pending=>{if(isCurrentVoiceOwner(voiceOwner))setVoicePending(pending);}} externalFile={voiceFile?.owner===voiceOwner?voiceFile?.file:null} autoSendExternalFile onExternalFileHandled={()=>setVoiceFile(previous=>previous===voiceFile?null:previous)} key={composerIdentity} open={composerTools} onClose={()=>setComposerTools(false)} to={activeConv.phone_number} conversationId={activeConv.id} userKey={actor?.username||''} canSendMedia={canUseManualMedia&&['WhatsApp','Messenger'].includes(channelOf(activeConv.phone_number))} preview={isReadOnlyPreview||Boolean(workspace&&!workspace.deliveryFetch)} onError={message=>toast.error(message,{id:'voice-send-error'})} onDraft={text=>{const next=inputText?`${inputText}\n${text}`:text;if(next.length>1900){toast.error('Your reply can contain up to 1,900 characters. Please shorten the existing draft first.');return false;}setInputText(next);composerRef.current?.focus();return true;}} onSent={()=>{void historyRefresh();void fetchConversations(false);}}/>
            {workspace&&emojiOpen&&<div className={chatTheme.emojiPicker} aria-label="Emoji picker">{['😊','👋','👍','🙏','✅','📋','📍','🇸🇦','🤝','❤️','🎉','🙂','📞','🕐','✈️','🇧🇩'].map(emoji=><button key={emoji} aria-label={`Insert ${emoji}`} onClick={()=>insertEmoji(emoji)}>{emoji}</button>)}</div>}
            {assistanceCandidate&&activeConv.id&&<ChatReadingAssistant key={assistanceScope} conversationId={activeConv.id} messages={messages} isCurrent={()=>isCurrentVoiceOwner(voiceOwner)} readRequest={assistanceRead?.scope===assistanceScope?assistanceRead:null} disabled={voiceActive||voicePending||sending||!draft.online} onEligibility={enabled=>setAssistanceEligibility({scope:assistanceScope,enabled})} onStatus={assistancePlayback}/>}
            <form className={`${chatTheme.composer} ${voiceActive?chatTheme.recordingComposer:''}`} onSubmit={handleSendMessage}>
              <button type="button" className={chatTheme.icon} aria-label="Attachments and reply tools" aria-expanded={composerTools} onClick={()=>{setComposerTools(!composerTools);setEmojiOpen(false);}}>{composerTools?<X size={24}/>:<Plus size={26}/>}</button>
              {workspace&&<button type="button" className={chatTheme.icon} aria-label="Emoji" title="Emoji" aria-expanded={emojiOpen} onClick={()=>{setEmojiOpen(!emojiOpen);setComposerTools(false);}}><svg width="27" height="27" viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M14 3C6.5 3 3 6.5 3 14s3.5 11 11 11c2.2 0 3.5-.4 5-1.5L24 18c.7-1.4 1-2.4 1-4C25 6.5 21.5 3 14 3Z" stroke="currentColor" strokeWidth="2.8"/><circle cx="10" cy="10.5" r="1.7" fill="currentColor"/><circle cx="18" cy="10.5" r="1.7" fill="currentColor"/><path d="M8.5 16.5c1.7 2 4.1 2.8 7 2.1M16 24v-5c0-2.2 1.2-3.5 3.5-3.5H24" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"/></svg></button>}
              <textarea ref={composerRef} aria-label="Reply to customer" enterKeyHint="enter" rows={1} maxLength={1900} value={inputText} onChange={e=>setInputText(e.target.value)} onKeyDown={e=>{if(submitComposerOnEnter({key:e.key,shiftKey:e.shiftKey,isComposing:e.nativeEvent.isComposing},window.matchMedia('(max-width: 767px), (pointer: coarse)').matches)){e.preventDefault();e.currentTarget.form?.requestSubmit();}}} placeholder="Type a message"/>
              {inputText.trim()||sending?<button type="submit" className={chatTheme.send} disabled={sending||!draft.online} aria-label="Send reply" title="Send">{sending?<Loader2 size={23} className="animate-spin"/>:<svg width="28" height="28" viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><path d="M5 4.6a1 1 0 0 1 1.4-.9l19 9.4a1 1 0 0 1 0 1.8l-19 9.4a1 1 0 0 1-1.4-.9v-7l11-2.4L5 11.6Z"/></svg>}</button>:<VoiceRecorder releaseOnly={!workspace} onActiveChange={active=>{if(!isCurrentVoiceOwner(voiceOwner))return;setVoiceActive(active);if(active){setComposerTools(false);setEmojiOpen(false);}}} key={voiceOwner?.key||activeConv.id||activeConv.phone_number} disabled={voicePending||!canRecordManualVoice} onRecorded={file=>receiveRecordedVoice(voiceOwner,file)}/>}
            </form>
            {draft.status&&<p className={chatTheme.draftStatus} role="status">{draft.status}</p>}
          </div>}
        </section>:<section className={chatTheme.emptyState}>
          <div className={chatTheme.emptyIllustration} aria-hidden="true"><span><MessageCircle size={55}/></span><i><MessageCircle size={28}/></i></div>
          <h2>{workspace?`${workspace.name} Live Chat`:'AL ISLAH Live Chat'}</h2><p>{channelFilter==='instagram'?'Instagram connection pending.':'WhatsApp and Messenger conversations.'}<br/>{channelFilter==='instagram'?'Messages will appear once Instagram is connected.':workspace?.inboxReadOnly?'Select a chat to read its messages.':'Select a chat to start a conversation.'}</p>
          <small>{workspace?.name??'AL ISLAH INTERNATIONAL'} · Management Workspace</small>
        </section>}
        {profileVisible&&activeConv&&<div className={chatTheme.customerPanel} data-auto-profile={autoProfile||undefined}>
          <CustomerPanel workspace={workspace?.customerPanel} key={(activeConv.id||activeConv.phone_number)+':'+String(followupFocus)} contact={activeConv}
            organization={masterCrm?(workspace?.name??'AL ISLAH INTERNATIONAL'):undefined}
            onAttachments={!workspace||workspace.mediaSource?()=>setSharedMediaOpen(true):undefined}
            preview={isReadOnlyPreview} cached={customerContexts[activeConv.id||'']}
            onContext={(id,value)=>setCustomerContexts(prev=>({...prev,[id]:value}))}
            onClose={closeCustomerPanel} focusFollowup={followupFocus}/>
        </div>}
      </div>}
      <nav className={`${chatTheme.mobileNavigation} ${(activeConv||inquiryId)&&mobileThread&&!leadInboxOpen&&!workspacePanelOpen&&!staffGroupOpen?chatTheme.hideMobileNav:''}`} aria-label="Workspace navigation">
        <button aria-current={!leadInboxOpen&&!workspacePanelOpen&&!staffGroupOpen?'page':undefined} onClick={()=>{showChats();setStaffGroupOpen(false);setMobileThread(false);}}><span><MessageCircle size={26}/>{!!unreadCount&&<b>{unreadCount>99?'99+':unreadCount}</b>}</span><small>Chats</small></button>
        {!workspace?.inboxReadOnly&&<button aria-current={staffGroupOpen&&!leadInboxOpen&&!workspacePanelOpen?'page':undefined} onClick={()=>{showChats();setStaffGroupOpen(true);}}><span><MessagesSquare size={26}/>{!!centerCounts.groupUnread&&<b>{centerCounts.groupUnread>99?'99+':centerCounts.groupUnread}</b>}</span><small>Groups</small></button>}
        {workspace?<button aria-current={leadInboxOpen||workspacePanelOpen?'page':undefined} aria-haspopup="dialog" onClick={()=>setWorkMenuOpen(true)}><span><BriefcaseBusiness size={26}/><LeadCountBadge count={centerCounts.newLeads} showZero={workspace.showZeroLeadCount} as="b"/></span><small>Work</small></button>:<CallingLauncher navigationItem iconSize={26} label="Calls"/>}
        <button aria-haspopup="dialog" onClick={()=>setSettingsOpen(true)}><span><Settings size={26}/></span><small>Settings</small></button>
      </nav>
      {workspace&&workMenuOpen&&<ChatNavigationDialog title="Work" onClose={()=>setWorkMenuOpen(false)}>
        {assignedInboxLink}
        {(!workspace||workspace.callingCompany)&&<CallingLauncher iconSize={23} label="Call center" beforeOpen={()=>setWorkMenuOpen(false)}/>}
        {workspace&&<button onPointerEnter={()=>{void loadLeadInbox();}} onFocus={()=>{void loadLeadInbox();}} onClick={()=>{setWorkMenuOpen(false);showLeads();}}><ClipboardList size={23}/><span><strong>Lead Inbox</strong><small>Your assigned leads</small></span>{centerCounts.newLeads!==null&&<b>{centerCounts.newLeads}</b>}<ChevronLeft className={chatTheme.forwardArrow} size={18}/></button>}
        {workspace&&!workspace.inboxReadOnly&&<button onClick={()=>{setWorkMenuOpen(false);showFollowUps();}}><Clock3 size={23}/><span><strong>Follow-ups</strong><small>Calls and next actions</small></span>{!!centerCounts.overdue&&<b>{centerCounts.overdue}</b>}<ChevronLeft className={chatTheme.forwardArrow} size={18}/></button>}
        {workspace&&!workspace.inboxReadOnly&&<button onPointerEnter={()=>{void loadLeadReports();}} onFocus={()=>{void loadLeadReports();}} onClick={()=>{setWorkMenuOpen(false);setStaffGroupOpen(false);navigateInbox(`${leadInboxPath}?view=reports`);}}><ChartNoAxesCombined size={23}/><span><strong>Work reports</strong><small>Your activity and results</small></span><ChevronLeft className={chatTheme.forwardArrow} size={18}/></button>}
      </ChatNavigationDialog>}
      {settingsOpen&&<ChatNavigationDialog title="Settings" onClose={()=>setSettingsOpen(false)}>
        {workspace&&<a href="/mobile/notification-settings"><Settings size={23}/><span><strong>App notifications</strong><small>Message, lead, notice and follow-up alerts</small></span><ChevronLeft className={chatTheme.forwardArrow} size={18}/></a>}
        {workspace&&(!workspace.callingCompany?<WhatsAppCallingInfo settingsEntry/>:<button onClick={()=>{setSettingsOpen(false);setTimeout(()=>window.dispatchEvent(new Event('alislah-call-open')),0);}}><Phone size={23}/><span><strong>WhatsApp calls</strong><small>{workspace.callingCompany==='thawabet'?'THAWABET voice calling':workspace.callingCompany==='ayman'?'Fly AYMAN voice calling':'Mahmuda voice calling'}</small></span></button>)}

        {(workspace||actor?.admin)&&<button onClick={()=>{setSettingsOpen(false);showChats();setStaffGroupOpen(false);setMobileThread(false);setFiltersOpen(true);}}><SlidersHorizontal size={23}/><span><strong>{workspace?'Chat filters':'Staff filter'}</strong><small>{workspace?'Channel, status and assigned staff':'View chats by assigned staff'}</small></span><ChevronLeft className={chatTheme.forwardArrow} size={18}/></button>}
        {workspace&&<Link href={workspace.home} onClick={()=>setSettingsOpen(false)}><LayoutDashboard size={23}/><span><strong>Dashboard</strong><small>{workspace.shortName??workspace.name}</small></span><ChevronLeft className={chatTheme.forwardArrow} size={18}/></Link>}
      </ChatNavigationDialog>}
      {(!workspace||workspace.mediaSource)&&activeConv?.id&&sharedMediaOpen&&<SharedMediaPanel compact={!workspace} mediaSource={workspace?.mediaSource?message=>workspace.mediaSource!(activeConv.id!,message):undefined} key={activeConv.id||activeConv.phone_number} messages={messages} name={activeStaff?.name||activeConv.contact_name||activeConv.phone_number} hasMore={historyHasMore} loadingOlder={historyLoadingOlder} onLoadOlder={historyLoadOlder} onClose={()=>setSharedMediaOpen(false)}/>}
      {!workspace?.inboxReadOnly&&isNewChatModal&&<div className={`${chatTheme.modalOverlay} fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4`}><form role="dialog" aria-modal="true" aria-labelledby="new-chat-title" onSubmit={handleStartNewChat} className={chatTheme.newChat}><header><h2 id="new-chat-title">New chat</h2><button type="button" aria-label="Close new chat" onClick={()=>setIsNewChatModal(false)}><X size={21}/></button></header><label>WhatsApp number<input autoFocus type="tel" aria-label="New chat phone number" value={newChatPhone} onChange={e=>setNewChatPhone(e.target.value)} placeholder="01… or country code + number"/></label><p>Open an existing conversation or start a new chat.</p><button type="submit" disabled={!newChatPhone.trim()||newChatChecking}>{newChatChecking?'Checking existing chats…':'Open chat'}</button></form></div>}
    </div>
  );
}
