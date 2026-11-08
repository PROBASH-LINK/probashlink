import {notFound} from 'next/navigation';
import type {Metadata} from 'next';
import TakamolAccountForm from '@/components/takamol/TakamolAccountForm';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Takamol Account',robots:{index:false,follow:false,nocache:true,googleBot:{index:false,follow:false,noimageindex:true}},referrer:'no-referrer'};
export default async function Page({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 const capability=/^[a-f0-9]{64}$/.test(id),legacy=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
 if(process.env.TAKAMOL_ACCOUNT_API_ENABLED!=='true'||(!capability&&!legacy)||(capability&&process.env.TAKAMOL_ACCOUNT_LINK_ENABLED!=='true'))notFound();
 // UUID URLs retain their signed-in Operations boundary. Only a separate random,
 // expiring capability may enter the public, one-submission form.
 return capability?<TakamolAccountForm key={id} accountToken={id}/>:<TakamolAccountForm key={id} jobId={id}/>;
}
