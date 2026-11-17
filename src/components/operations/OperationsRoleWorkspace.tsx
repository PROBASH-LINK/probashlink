'use client';
import {useEffect,useState,type ReactNode} from 'react';
import {loadVerifiedProfile} from '@/lib/security/browser-session';
import LegacyPassportWorkspace from './LegacyPassportWorkspace';
import {usePathname} from 'next/navigation';
import type {ManagementProfile} from '@/components/command-center/ManagementNavigation';

/** Resolve the verified role before mounting legacy components that read broader work data. */
export default function OperationsRoleWorkspace({children,legacyPassportAdapter=true}:{children:ReactNode;legacyPassportAdapter?:boolean}){
 const pathname=usePathname();
 const [profile,setProfile]=useState<ManagementProfile|null>(null),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 useEffect(()=>{const controller=new AbortController();loadVerifiedProfile('management',{signal:controller.signal}).then(profile=>{if(!controller.signal.aborted){setProfile(profile as ManagementProfile);setError(false);}}).catch(()=>{if(!controller.signal.aborted)setError(true);});return()=>controller.abort();},[revision]);
 if(error)return <div role="alert" className="p-6 text-sm">অনুমতি যাচাই করা যায়নি। <button onClick={()=>{setError(false);setRevision(value=>value+1);}}>আবার চেষ্টা করুন</button></div>;
 if(!profile)return <p role="status" className="p-6 text-sm">কাজ লোড হচ্ছে…</p>;
 return legacyPassportAdapter&&profile.role==='Operations'&&pathname.startsWith('/management/dashboard/passports')?<LegacyPassportWorkspace key={`${profile.id}:${pathname}`} company="alislah" profile={profile} workflow={pathname.endsWith('/workflow')}/>:children;
}
