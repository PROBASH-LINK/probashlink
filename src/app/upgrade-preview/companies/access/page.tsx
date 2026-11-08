import {notFound} from 'next/navigation';
import CompanyAccessPreview from '@/components/companies/CompanyAccessPreview';
export const dynamic='force-dynamic';
export const metadata={title:{absolute:'Thawabet · Secure access preview'},robots:{index:false,follow:false}};
export default function Page(){
 if(process.env.NODE_ENV!=='development'||process.env.APP_ENV!=='isolated')notFound();
 return <CompanyAccessPreview/>;
}
