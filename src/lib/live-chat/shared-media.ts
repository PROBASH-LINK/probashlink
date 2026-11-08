import {safeLink,type ChatMessage} from './messages';

/** An index of already-authorized, loaded history. Never discovers provider URLs. */
export function sharedMedia(messages:ChatMessage[]){
 const visual:ChatMessage[]=[],documents:ChatMessage[]=[],links:{id:string;href:string;date:string}[]=[];
 const seen=new Set<string>();
 for(const message of messages){
  const media=message.media||{};
  const hasReference=(typeof media.id==='string'&&/^\d{5,40}$/.test(media.id))||Boolean(safeLink(media.url));
  if(hasReference&&['image','video','sticker'].includes(message.message_type||''))visual.push(message);
  if(hasReference&&message.message_type==='document')documents.push(message);
  for(const raw of message.content.match(/https?:\/\/[^\s<>]+/g)||[]){
   const href=safeLink(raw.replace(/[.,!?;।]+$/u,''));
   if(href&&!seen.has(href)){seen.add(href);links.push({id:message.id,href,date:message.created_at});}
  }
 }
 return {visual:visual.reverse(),documents:documents.reverse(),links:links.reverse()};
}
