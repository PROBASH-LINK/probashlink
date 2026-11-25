'use client';

import Image from 'next/image';
import s from './brand.module.css';

/** PROBASH LINK brand artwork (2026-11-26 brand sheet): navy/cyan lockup for light and dark surfaces. */
export const enterpriseBrand = {
  lockupLight: {src: '/branding/enterprise/lockup-light.webp', width: 1000, height: 213},
  lockupDark: {src: '/branding/enterprise/lockup-dark.webp', width: 504, height: 163},
  markLight: {src: '/branding/enterprise/mark-light.webp', width: 320, height: 214},
  iconDark: {src: '/branding/enterprise/icon-dark.webp', width: 151, height: 136},
  iconLight: {src: '/branding/enterprise/icon-light.webp', width: 148, height: 136},
} as const;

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
  const art = mode === 'lockup' ? (on === 'dark' ? enterpriseBrand.lockupDark : enterpriseBrand.lockupLight)
    : mode === 'mark' ? (on === 'dark' ? enterpriseBrand.iconDark : enterpriseBrand.markLight)
    : (on === 'dark' ? enterpriseBrand.iconDark : enterpriseBrand.iconLight);
  const w = width ?? (mode === 'lockup' ? 176 : 36);
  const h = Math.round(w * art.height / art.width);
  return <span className={[s.brand, className].filter(Boolean).join(' ')} data-brand-mode={mode} style={{width: w, height: h}}>
    <Image src={art.src} alt={decorative ? '' : 'PROBASH LINK'} width={w} height={h} sizes={`${w}px`} priority={mode === 'lockup'} unoptimized/>
  </span>;
}
