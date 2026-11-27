/** Homepage imagery only. No catalogue, availability or service-routing authority. */
export const HERO_SLIDE_INTERVAL_MS=4000;
export type HeroSlide={id:string;src:string;position:string;label:{bn:string;en:string};alt:{bn:string;en:string}};
export const cinematicHeroSlides:readonly HeroSlide[]=[
 {id:'recruitment',src:'/market/cinematic-hero/01-work-permit-recruitment.webp',position:'70% center',label:{bn:'বিদেশে নিয়োগ ও ওয়ার্ক পারমিট',en:'Overseas Recruitment & Work Permit'},alt:{bn:'বিমানবন্দরে বিভিন্ন পেশার যাত্রীর প্রতীকী দৃশ্য',en:'Illustrative airport scene with travellers from several professions'}},
 {id:'travel',src:'/market/cinematic-hero/02-travel-tours.webp',position:'0% center',label:{bn:'ভ্রমণ ও বিলাসবহুল ট্যুর',en:'Travel & Luxury Tours'},alt:{bn:'সমুদ্র, দ্বীপ ও অবকাশযাপনের প্রতীকী দৃশ্য',en:'Illustrative coastal holiday scene with an island and sea view'}},
 {id:'mobility',src:'/market/cinematic-hero/03-global-travel-air-tickets.webp',position:'70% center',label:{bn:'বিশ্বজুড়ে যাত্রা ও বিমান টিকিট',en:'Global Mobility & Air Tickets'},alt:{bn:'বিমান ও বিভিন্ন গন্তব্যের সমন্বিত প্রতীকী দৃশ্য',en:'Illustrative composition of international destinations and an aircraft'}},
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
