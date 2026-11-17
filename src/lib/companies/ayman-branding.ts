import type {Metadata} from 'next';
import {companies,companyDetails} from './catalog';

/** Presentation only; company access is always checked independently. */
export function aymanMetadata(title:string):Metadata {
 const logo=companyDetails.ayman.logo;
 return {
  title:{absolute:title},
  icons:{icon:logo,shortcut:logo,apple:logo},
  openGraph:{title,siteName:companies.ayman.name,images:[{url:logo,width:1254,height:1254,alt:companies.ayman.name}]},
  twitter:{title,images:[logo]},
 };
}
