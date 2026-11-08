import manifest from './template-manifest.json';
/** Render the reviewed template with the actual wire parameters, never today's passenger data. */
export function takamolInboxSnapshot(payload:Record<string,unknown>){
 const t=payload.template as {name:string;components:Array<{type:string;parameters?:Array<{text?:string;image?:{id:string};document?:{id:string;filename?:string}}>}>};
 const definition=manifest[t.name as keyof typeof manifest];if(!definition)throw Error('UNKNOWN_TEMPLATE');
 const values=t.components.find(c=>c.type==='body')?.parameters??[];
 const render=(s:string)=>s.replace(/\{\{(\d+)\}\}/g,(_,n)=>{const v=values[Number(n)-1]?.text;if(typeof v!=='string')throw Error('MISSING_TEMPLATE_PARAMETER');return v;});
 const buttons:Array<{type:string;text:string;url?:string}>=[];const lines:string[]=[];let media:Record<string,unknown>|null=null;let messageType='text';
 for(const c of definition.components as Array<{type:string;text?:string;format?:string;buttons?:Array<{type:string;text:string;url?:string}>}>){
  if(c.type==='BODY'||c.type==='FOOTER')lines.push(render(c.text??''));
  if(c.type==='HEADER'){
   const h=t.components.find(p=>p.type==='header')?.parameters?.[0],item=h?.image??h?.document;
   if(item){messageType=c.format==='IMAGE'?'image':'document';media={id:item.id,mime_type:messageType==='image'?'image/jpeg':'application/pdf',...('filename'in item?{filename:item.filename}:{}),takamol_template:t.name};}
  }
  for(const b of c.buttons??[]){if(b.type==='URL'&&b.url){const token=t.components.find(p=>p.type==='button')?.parameters?.[0]?.text;const url=b.url.replace('{{1}}',token??'');if(url.includes('{{'))throw Error('MISSING_BUTTON_PARAMETER');buttons.push({type:'url',text:b.text,url});}else if(b.type==='VOICE_CALL')buttons.push({type:'voice_call',text:b.text});}
 }
 return {content:lines.join('\n\n'),messageType,media,buttons};
}
