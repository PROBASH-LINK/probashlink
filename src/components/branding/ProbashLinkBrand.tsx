import Image from 'next/image';
import s from './probashlink-brand.module.css';

export type ProbashLinkBrandRole='master'|'company-admin'|'accounts'|'it-operations'|'staff';

/** Shared platform identity; existing role symbols retain their accent palette. */
export default function ProbashLinkBrand({role,theme,compact=false,mode='wordmark',decorative=false}:{role:ProbashLinkBrandRole;theme:'light'|'dark';compact?:boolean;mode?:'wordmark'|'mark';decorative?:boolean}){
 const mark=mode==='mark';
 return <span
  role={decorative?undefined:'img'}
  aria-label={decorative?undefined:'PROBASHLINK'}
  aria-hidden={decorative||undefined}
  className={s.asset}
  data-platform-brand={role}
  data-compact={compact}
  data-mode={mode}
  data-theme={theme}
 >
  <Image src={`/probashlink-aurora/${role}-symbol.svg`} alt="" aria-hidden width={64} height={64} unoptimized loading="eager" className={s.symbol}/>
  {!mark&&<span className={s.wordmark} aria-hidden>PROBASHLINK</span>}
 </span>;
}
