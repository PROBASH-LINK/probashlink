import {notFound} from 'next/navigation';
import CompanyPreview from '@/components/companies/CompanyPreview';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Company Workspace · Design preview'},robots:{index:false,follow:false}};
export default function Page(){
 if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated')notFound();
 // Public branding fixtures only. This is not an authenticated company switch.
 return <CompanyPreview/>;
}
