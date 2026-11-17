import 'server-only';
import {createHash} from 'node:crypto';
import {AccessError, type requirePermission} from '@/lib/security/access';
import {requireConversationRead} from '@/lib/live-chat/conversation-access';
import {passportReaderService} from '@/lib/passport-reader/server';

/** Caller-owned chat read first; server mapping then binds accepted provider ID to recipient and immutable PDF hash. */
export async function medicalInboxDocument(request:Request,id:string,client:Awaited<ReturnType<typeof requirePermission>>['supabase']){
 const row=await client.from('whatsapp_messages').select('id,conversation_id,message_type,media').eq('id',id).maybeSingle();
 if(row.error||!row.data)throw new AccessError(404,'MEDIA_UNAVAILABLE');
 if(row.data.message_type!=='document'||row.data.media?.medical_document!==true)return null;
 await requireConversationRead(request,row.data.conversation_id);
 const service=passportReaderService();
 const mapped=await service.rpc('app_medical_inbox_document',{p_message_id:id});
 const doc=mapped.data;
 if(mapped.error||!doc||!['medical-slip-pdfs','medical-receipt-pdfs'].includes(doc.bucket)||!/^alislah\/[a-f0-9-]{36}\/(en|bn)\.pdf$/.test(doc.path)||!/^[a-f0-9]{64}$/.test(doc.sha256))throw new AccessError(404,'MEDIA_UNAVAILABLE');
 const result=await service.storage.from(doc.bucket).download(doc.path);
 if(result.error||!result.data||result.data.size>5242880)throw new AccessError(502,'MEDIA_UNAVAILABLE');
 const bytes=Buffer.from(await result.data.arrayBuffer());
 if(bytes.length<100||bytes.subarray(0,5).toString()!=='%PDF-'||createHash('sha256').update(bytes).digest('hex')!==doc.sha256)throw new AccessError(502,'MEDIA_UNAVAILABLE');
 return new Response(new Uint8Array(bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':'attachment; filename="medical-document.pdf"','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",Vary:'Cookie'}});
}
