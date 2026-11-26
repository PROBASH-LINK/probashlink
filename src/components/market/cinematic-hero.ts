/** Homepage imagery only. No catalogue, availability or service-routing authority. */
export const HERO_SLIDE_INTERVAL_MS=4000;
export type HeroSlide={id:string;src:string;position:string;label:{bn:string;en:string};alt:{bn:string;en:string}};
// Owner decision (26 Nov 2026): no landmark of a hidden destination (Dubai, Paris, Santorini) in the hero.
export const cinematicHeroSlides:readonly HeroSlide[]=[
 {id:'recruitment',src:'/market/cinematic-hero/05-airport-departure.webp',position:'72% center',label:{bn:'বিদেশে নিয়োগ ও ওয়ার্ক পারমিট',en:'Overseas Recruitment & Work Permit'},alt:{bn:'বিমানবন্দরে যাত্রার জন্য প্রস্তুত এক যাত্রীর প্রতীকী দৃশ্য',en:'Illustrative airport scene with a traveller ready to depart'}},
 {id:'travel',src:'/market/cinematic-hero/06-skilled-workers.webp',position:'70% center',label:{bn:'দক্ষ কর্মীদের বিদেশযাত্রা',en:'Skilled workers travelling abroad'},alt:{bn:'বিমানবন্দরে তিনজন কর্মীর প্রতীকী দৃশ্য',en:'Illustrative airport scene with three workers'}},
 {id:'mobility',src:'/market/cinematic-hero/07-planning-support.webp',position:'75% center',label:{bn:'পরিকল্পনা ও এজেন্সির সহায়তা',en:'Planning with agency support'},alt:{bn:'বিশ্ব মানচিত্রের পাশে পরিকল্পনারত দলের প্রতীকী দৃশ্য',en:'Illustrative team planning beside a world map'}},
 {id:'pilgrimage',src:'/market/cinematic-hero/04-hajj-umrah.webp',position:'100% center',label:{bn:'হজ ও উমরাহ',en:'Hajj & Umrah'},alt:{bn:'মক্কায় যাত্রীর প্রতীকী দৃশ্য',en:'Illustrative pilgrimage scene in Makkah'}},
];

/** One timer, restarted only when eligible; hidden tabs never accumulate advances. */
export function startHeroAutoplay(advance:()=>void,host:Pick<Window,'matchMedia'|'setInterval'|'clearInterval'>=window,doc:Pick<Document,'visibilityState'|'addEventListener'|'removeEventListener'>=document){
 const preference=host.matchMedia('(prefers-reduced-motion: reduce)');
 let timer:ReturnType<Window['setInterval']>|undefined;
 const clear=()=>{if(timer!==undefined){host.clearInterval(timer);timer=undefined;}};
 const sync=()=>{clear();if(doc.visibilityState==='visible'&&!preference.matches)timer=host.setInterval(advance,HERO_SLIDE_INTERVAL_MS);};
 doc.addEventListener('visibilitychange',sync);preference.addEventListener('change',sync);sync();
 return ()=>{clear();doc.removeEventListener('visibilitychange',sync);preference.removeEventListener('change',sync);};
}
