'use client';
import Image from 'next/image';
import {useEffect,useState,useSyncExternalStore,type ReactNode} from 'react';
import {Pause,Play} from 'lucide-react';
import {useMarket} from './navigation';
import {cinematicHeroSlides,startHeroAutoplay} from './cinematic-hero';
import s from './CinematicHero.module.css';
const subscribeMotion=(listener:()=>void)=>{const media=window.matchMedia('(prefers-reduced-motion: reduce)');media.addEventListener('change',listener);return()=>media.removeEventListener('change',listener);};
const motionSnapshot=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const serverMotion=()=>true;
export default function CinematicHero({children}:{children?:ReactNode}){
 const {t,lang}=useMarket();
 const [active,setActive]=useState(0),[paused,setPaused]=useState(false),[hovered,setHovered]=useState(false);
 const reducedMotion=useSyncExternalStore(subscribeMotion,motionSnapshot,serverMotion);
 useEffect(()=>{if(paused||hovered)return;return startHeroAutoplay(()=>setActive(current=>(current+1)%cinematicHeroSlides.length));},[paused,hovered]);
 const select=(index:number)=>{setPaused(true);setActive((index+cinematicHeroSlides.length)%cinematicHeroSlides.length);};
 const requested=!paused&&!reducedMotion;
 return <section className={s.gallery} role="region" aria-roledescription="carousel" aria-label={t('যাত্রার প্রতীকী চিত্র','Illustrative journeys')}
  onMouseEnter={()=>setHovered(true)} onMouseLeave={()=>setHovered(false)}
  onFocusCapture={event=>{if((event.target as Element).matches(':focus-visible')&&!event.currentTarget.contains(event.relatedTarget as Node|null))setPaused(true);}}
  onKeyDown={event=>{if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();select(active+(event.key==='ArrowRight'?1:-1));}}}>
  <div className={s.frame} data-cinematic-frame>
   {cinematicHeroSlides.map((slide,index)=><div key={slide.id} className={s.slide} data-cinematic-slide={index} data-active={index===active} aria-hidden={index!==active} role="group" aria-roledescription="slide" aria-label={`${index+1} / ${cinematicHeroSlides.length}: ${slide.label[lang]}`}>
    <Image src={slide.src} alt={slide.alt[lang]} fill sizes="100vw" unoptimized style={{objectPosition:slide.position}} {...(index===0?{preload:true}:{loading:'lazy' as const})}/>
   </div>)}
   <div className={'mk-wrap '+s.content}>{children}</div>
   <div className={'mk-wrap '+s.toolbar}>
    <p className={s.disclosure}>{t('উপস্থাপনামূলক ছবি—সেবার প্রাপ্যতার নিশ্চয়তা নয়।','Illustrative images; not a guarantee of service availability.')}</p>
  <div className={s.controls}>
   <div className={s.dots} role="group" aria-label={t('ছবি নির্বাচন','Choose an image')}>{cinematicHeroSlides.map((slide,index)=><button type="button" key={slide.id} aria-label={t(`${index+1} নম্বর ছবি: ${slide.label.bn}`,`Image ${index+1}: ${slide.label.en}`)} aria-current={active===index?'true':undefined} onClick={()=>select(index)}><span/></button>)}</div>
   <button className={s.playback} type="button" disabled={reducedMotion} aria-label={reducedMotion?t('কম গতির পছন্দে স্বয়ংক্রিয় পরিবর্তন বন্ধ','Automatic slides disabled for reduced motion'):requested?t('স্বয়ংক্রিয় ছবি পরিবর্তন বন্ধ করুন','Pause slideshow'):t('স্বয়ংক্রিয় ছবি পরিবর্তন চালু করুন','Play slideshow')} onClick={()=>setPaused(current=>!current)}>{requested?<Pause size={18}/>:<Play size={18}/>}</button>
  </div>
   </div>
  </div>
 </section>;
}
