/** Meta Messenger attachment payloads. Caller supplies a server-authorized PSID;
 * this module never accepts tokens, external URLs, or chooses a recipient. */
export type MessengerMediaType='image'|'video'|'audio'|'document';
export function messengerAttachmentType(type:MessengerMediaType){
 if(!['image','video','audio','document'].includes(type))throw Error('INVALID_MEDIA');
 return type==='document'?'file':type;
}
export function messengerAttachmentPayload(peer:string,type:MessengerMediaType,attachmentId:string){
 if(!/^[0-9]{5,40}$/.test(peer))throw Error('INVALID_RECIPIENT');
 if(!/^[0-9]{5,40}$/.test(attachmentId))throw Error('INVALID_MEDIA');
 return {recipient:{id:peer},messaging_type:'RESPONSE',message:{attachment:{type:messengerAttachmentType(type),payload:{attachment_id:attachmentId}}}};
}
export function messengerAttachmentForm(bytes:Uint8Array,mime:string,type:MessengerMediaType){
 if(bytes.length===0||bytes.length>4_000_000)throw Error('INVALID_MEDIA');
 const extension:Record<string,string>={'image/jpeg':'jpg','image/png':'png','video/mp4':'mp4','audio/mp4':'m4a','audio/ogg':'ogg','application/pdf':'pdf'};
 const allowed:Record<MessengerMediaType,string[]>={image:['image/jpeg','image/png'],video:['video/mp4'],audio:['audio/mp4','audio/ogg'],document:['application/pdf']};
 if(!allowed[type]?.includes(mime))throw Error('INVALID_MEDIA');
 // Byte-signature validation remains mandatory in the shared upload handler.
 const form=new FormData();
 form.set('message',JSON.stringify({attachment:{type:messengerAttachmentType(type),payload:{is_reusable:true}}}));
 form.set('filedata',new Blob([bytes.slice().buffer],{type:mime}),`attachment.${extension[mime]}`);
 return form;
}

