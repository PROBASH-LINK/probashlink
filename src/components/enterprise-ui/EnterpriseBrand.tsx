'use client';

import Image from 'next/image';
import s from './brand.module.css';

import {brandArtwork, brandDimensions, brandSymbolArtwork} from '@/lib/branding/brand-assets';

type Props = {
  /** The surface the artwork sits on. */
  on: 'light' | 'dark';
  /** lockup: mark + wordmark; mark: the P mark; icon: the rounded app-icon tile. */
  mode?: 'lockup' | 'mark' | 'icon';
  /** Rendered width in CSS pixels. */
  width?: number;
  decorative?: boolean;
  className?: string;
};

export default function EnterpriseBrand({on, mode = 'lockup', width, decorative = false, className}: Props) {
  const src = mode === 'lockup' ? brandArtwork[on] : brandSymbolArtwork[on];
  const w = width ?? (mode === 'lockup' ? 176 : 36);
  const h = mode === 'lockup' ? Math.round(w * brandDimensions.height / brandDimensions.width) : w;
  return <span className={[s.brand, className].filter(Boolean).join(' ')} data-brand-mode={mode} style={{width: w, height: h}}>
    <Image src={src} alt={decorative ? '' : 'PROBASH LINK'} width={w} height={h} sizes={`${w}px`} priority={mode === 'lockup'} unoptimized/>
  </span>;
}
