import {redirect,notFound} from 'next/navigation';
import {aiSections} from '@/lib/ai-center/navigation';
export default async function Page({params}:{params:Promise<{section:string}>}) {const {section}=await params;if(!aiSections.some(s=>s.slug===section))notFound();redirect(`/admin/ai/${section}?company=alislah`);}
