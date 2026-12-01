/** Presentation-only artwork. Catalogue publication, IDs, labels and routes remain authoritative. */
const root='/market/enterprise-v2/';
// Owner-approved ZIP assets; alternatives remain stored, never auto-rotated.
export const heroArtwork={desktop:'/market/hero/hero-main-desktop.webp',mobile:'/market/hero/hero-main-mobile.webp'} as const;
const destinations:Record<string,string>={
  uae:'uae', malaysia:'malaysia',
};
const auroraDestinations=new Set(['saudi-arabia','singapore','maldives','kuwait','qatar','italy','portugal','brunei','cyprus']);
const sectors:Record<string,string>={
  construction:'construction',electrical:'construction',maintenance:'construction',
  'factory-worker':'industry','warehouse-worker':'industry',logistics:'industry',
  driving:'driving',hospitality:'hospitality',support:'hospitality','service-sector':'hospitality',
  'super-shop':'retail','coffee-shop-worker':'cafe','plantation-worker':'plantation','petrol-pump':'fuel',
};
export function destinationArtwork(id:string,fallback:string):string{
  if(auroraDestinations.has(id))return '/images/aurora-elite/countries/'+id+'.webp';
  return Object.hasOwn(destinations,id)?root+destinations[id]+'-v2.webp':fallback;
}
export function jobArtwork(id:string,fallback:string):string{
  if(id.startsWith('food-delivery-'))return root+'driving-v2.webp';
  return Object.hasOwn(sectors,id)?root+sectors[id]+'-v2.webp':fallback;
}
