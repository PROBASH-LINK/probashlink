import Portal from '../Portal';

export default async function Page({searchParams}:{searchParams:Promise<{offer?:string|string[]}>}) {
  const {offer}=await searchParams;
  return <Portal view="dashboard" panel="documents" title="পার্টনারের নথি সংগ্রহ" requestedOffer={typeof offer==='string'?offer:undefined}/>;
}
