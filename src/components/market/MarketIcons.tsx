import Image from 'next/image';
import { BedDouble, Boxes, Grid2X2, HardHat, Truck, Wrench, createLucideIcon } from 'lucide-react';

const flags: Record<string, string> = {
  'saudi-arabia': 'sa', qatar: 'qa', uae: 'ae', malaysia: 'my',
  singapore: 'sg', maldives: 'mv', kuwait: 'kw', italy: 'it', portugal: 'pt', brunei: 'bn', cyprus: 'cy',
};

export function Flag({ country, width = 28, className }: { country: string; width?: number; className?: string }) {
  const code = flags[country];
  return code ? <Image alt="" aria-hidden="true" className={className} unoptimized width={width} height={Math.round(width * .75)}
    style={{ width, height:width * .75, display:'inline-block', objectFit:'cover', flexShrink:0, borderRadius:3, boxShadow:'0 0 0 1px #11325615' }}
    src={'/market/flags/' + code + '.svg'} /> : null;
}

export function WhatsAppMark({ size = 22, className }: { size?: number; className?: string }) {
  return <span className={className} aria-hidden="true" style={{
    width:size, height:size, display:'inline-block', flexShrink:0, verticalAlign:'middle', background:'currentColor',
    mask:"url('/market/whatsapp.svg') center/contain no-repeat",
  }}/>;
}

const categories = {
  construction: [HardHat, '#c66605'], electrical: [Wrench, '#7035a7'], driving: [Truck, '#078045'],
  hospitality: [BedDouble, '#cc5c0c'], logistics: [Boxes, '#055fbb'], support: [Grid2X2, '#65369f'],
  maintenance: [Wrench, '#486a83'],
} as const;

export function WorkIcon({ work, size = 19 }: { work:string; size?:number }) {
  const [Icon, color] = categories[work as keyof typeof categories] || categories.support;
  return <Icon aria-hidden="true" size={size} color={`light-dark(${color},color-mix(in srgb, ${color}, white 58%))`} strokeWidth={2.1}/>;
}

export const SteeringWheel = createLucideIcon('SteeringWheel', [
  ['circle', { cx:'12', cy:'12', r:'9', key:'rim' }],
  ['path', { d:'M3.5 10a25 25 0 0 1 17 0M5 13l4 1 1.4 6.4M19 13l-4 1-1.4 6.4', key:'spokes' }],
  ['circle', { cx:'12', cy:'12', r:'1.8', key:'hub' }],
]);
