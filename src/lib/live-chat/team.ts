import {isReadOnlyPreview} from '@/lib/supabase';
import {previewActionAllowed,previewWriteMessage} from '@/lib/security/preview-write-policy';
export const teamEmoji=['👍','❤️','😂','😮','😢','🙏','✅'] as const;
export type TeamReaction={target_id:string;emoji:string;mine:boolean};
export function reactionCounts(rows:TeamReaction[],id:string){
 return [...new Set(rows.filter(r=>r.target_id===id).map(r=>r.emoji))].flatMap(emoji=>{const matches=rows.filter(r=>r.target_id===id&&r.emoji===emoji);return matches.length?[{emoji,count:matches.length,mine:matches.some(r=>r.mine)}]:[];});
}
export async function teamRequest(action:string,data:Record<string,unknown>={}){
 if(!previewActionAllowed(isReadOnlyPreview,'team',action))throw Error(previewWriteMessage);
 const response=await fetch('/api/live-chat/team',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,data}),cache:'no-store'});
 if(!response.ok)throw Error('Team chat could not sync. Please try again.');
 return response.json();
}
