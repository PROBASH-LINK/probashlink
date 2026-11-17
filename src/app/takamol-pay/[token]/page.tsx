import{notFound}from'next/navigation';
import TakamolPaymentLink from'@/components/takamol/TakamolPaymentLink';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Takamol Payment | AL ISLAH'},robots:{index:false,follow:false},referrer:'no-referrer' as const};
export default async function Page({params}:{params:Promise<{token:string}>}){const{token}=await params;if(process.env.TAKAMOL_PAYMENT_LINK_ENABLED!=='true'||!/^[a-f0-9]{64}$/.test(token))notFound();return <TakamolPaymentLink token={token}/>;}
