import { notFound } from 'next/navigation';
import Workspace from '@/components/workspace/Workspace';
import { sections, unavailableData, type Section } from '@/components/workspace/model';
export const dynamic='force-dynamic';
export const metadata={title:'AL ISLAH · Upgrade preview',robots:{index:false,follow:false}};
export default async function PreviewPage({searchParams}:{searchParams:Promise<{section?:string}>}){
  // Visual preview only. Never supplies an identity, bypasses auth, or connects to a live backend.
  if(process.env.APP_ENV!=='isolated'||process.env.UPGRADE_PREVIEW!=='true')notFound();
  const {section}=await searchParams;
  const selected=sections.some(s=>s[0]===section)?section as Section:'overview';
  return <Workspace section={selected} data={unavailableData} preview/>;
}
