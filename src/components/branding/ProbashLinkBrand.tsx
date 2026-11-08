import Image from 'next/image';
import s from './probashlink-brand.module.css';

export type ProbashLinkBrandRole='master'|'company-admin'|'accounts'|'it-operations'|'staff';

/** Shared platform identity; the role changes only the Aurora accent palette. */
export default function ProbashLinkBrand({role,theme,compact=false,mode='wordmark',decorative=false}:{role:ProbashLinkBrandRole;theme:'light'|'dark';compact?:boolean;mode?:'wordmark'|'mark';decorative?:boolean}){
 const mark=mode==='mark';
 return <Image
  src={`/probashlink-aurora/${role}-${mark?'symbol':`wordmark-${theme}`}.svg`}
  alt={decorative?'':'ProbashLink'}
  aria-hidden={decorative||undefined}
  width={mark?64:360}
  height={mark?64:80}
  unoptimized
  loading="eager"
  className={s.asset}
  data-platform-brand={role}
  data-compact={compact}
  data-mode={mode}
 />;
}
