import HumanCallingPage from '@/components/live-chat/HumanCallingPage';
import {callUuid} from '@/lib/live-chat/human-calling';
export const metadata={title:'AL ISLAH · সরাসরি WhatsApp কল',robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<{conversation?:string}>}){
 const query=await searchParams;
 return <HumanCallingPage conversation={callUuid(query.conversation)?query.conversation:null}/>;
}
