import type {CSSProperties} from 'react';
import s from './workflow-engine.module.css';

/** Registry agencies carry their own logo or colour; without either, the initials on the shell's soft accent. */
export default function AgencyMark({name,brandColor,logoUrl,size}:{name:string;brandColor:string|null;logoUrl:string|null;size?:number}){
 const initials=name.split(/\s+/).filter(Boolean).slice(0,2).map(word=>word[0]).join('').toUpperCase()||'?';
 const style:CSSProperties&{'--mark'?:string}={...(brandColor?{'--mark':brandColor}:{}),...(size?{width:size,height:size}:{})};
 return <span className={s.mark} data-plain={brandColor?undefined:''} style={style} aria-hidden="true">
  {/* eslint-disable-next-line @next/next/no-img-element -- a small registry-supplied mark, not an optimized hero image */}
  {logoUrl?<img src={logoUrl} alt=""/>:initials}
 </span>;
}
