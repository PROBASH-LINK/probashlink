import type {Metadata} from 'next';
import {companies,companyDetails} from './catalog';

/** Presentation only; company access is always checked independently. */
export function mahmudaMetadata(title:string):Metadata {
 const logo=companyDetails.mahmuda.logo;
 return {
  title:{absolute:title},
  openGraph:{title,siteName:companies.mahmuda.name,images:[{url:logo,width:1254,height:1254,alt:companies.mahmuda.name}]},
  twitter:{title,images:[logo]},
 };
}
