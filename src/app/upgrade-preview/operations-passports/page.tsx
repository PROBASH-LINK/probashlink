import {headers} from 'next/headers';
import {notFound} from 'next/navigation';
import {isCompanyId} from '@/lib/companies/catalog';
import LegacyPassportPreview from '@/components/operations/LegacyPassportPreview';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'IT & Operations · Original Passport List'},robots:{index:false,follow:false}};
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){const host=(await headers()).get('host')??'';if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated'||process.env.UPGRADE_PREVIEW!=='true'||!/^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(host))notFound();const q=await searchParams;return <LegacyPassportPreview key={`${q.company}:${q.mode}`} company={isCompanyId(q.company)?q.company:'alislah'} workflow={q.mode==='workflow'}/>;}
