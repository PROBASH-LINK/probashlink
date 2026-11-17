import Image from 'next/image';
import {companyDetails} from '@/lib/companies/catalog';

export default function MahmudaLogo({size=64,className}:{size?:number;className?:string}){
 return <Image src={companyDetails.mahmuda.logo} alt="Mahmuda Global" width={size} height={size} className={className} unoptimized loading="eager" style={{width:size,height:size,objectFit:'contain',background:'#fff',borderRadius:5,flexShrink:0}}/>;
}
