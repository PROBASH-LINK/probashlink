import Portal from '../../Portal';

export default async function Page({searchParams}:{searchParams:Promise<{offer?:string|string[]}>}) {
  const {offer}=await searchParams;
  return <Portal view="dashboard" panel="camera" title="নির্দেশিত ক্যামেরায় ছবি" requestedOffer={typeof offer==='string'?offer:undefined}/>;
}
