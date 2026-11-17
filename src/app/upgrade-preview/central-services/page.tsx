import {notFound} from 'next/navigation';
import CentralServicesPreview from '@/components/central-services/CentralServicesPreview';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'কেন্দ্রীয় সার্ভিস নিয়ন্ত্রণ · নমুনা preview'},robots:{index:false,follow:false}};
export default function Page(){
 if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated'||process.env.UPGRADE_PREVIEW!=='true')notFound();
 return <CentralServicesPreview/>;
}
