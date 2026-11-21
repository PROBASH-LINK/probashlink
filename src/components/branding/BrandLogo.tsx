'use client';

import Image, {getImageProps} from 'next/image';
import {brandArtwork,brandDimensions,compactBrandArtwork} from '@/lib/branding/brand-assets';
import {useTheme, type ThemePreference} from '@/components/theme/ThemeProvider';
import s from './probashlink-brand.module.css';

type BrandRole = 'master'|'company-admin'|'accounts'|'it-operations'|'staff';
type Props = {
  role?: BrandRole;
  theme?: ThemePreference;
  compact?: boolean;
  mode?: 'wordmark'|'mark';
  surface?: 'header'|'footer'|'login'|'sidebar';
  decorative?: boolean;
};

/** Renders the supplied horizontal artwork or the official compact symbol in a collapsed rail. */
export default function BrandLogo({
  role='master',theme,compact=false,mode='wordmark',surface='sidebar',decorative=false,
}:Props) {
  const activeTheme = useTheme().theme;
  const resolvedTheme = theme ?? activeTheme;
  const alt = decorative ? '' : 'PROBASH LINK';

  if (mode==='mark') return <span className={s.mark} data-platform-brand={role} data-brand-mode="mark">
    <Image src={compactBrandArtwork} alt={alt} width={64} height={64} unoptimized/>
  </span>;

  const sizes = compact ? '116px' : surface==='login' ? '(max-width: 680px) 180px, 216px'
    : surface==='header' ? '(max-width: 640px) 134px, 176px' : '160px';
  const image = {...brandDimensions,sizes,className:s.artwork};
  return <span className={s.logo} data-platform-brand={role} data-brand-theme={resolvedTheme}
    data-brand-surface={surface} data-brand-compact={compact}>
    {resolvedTheme==='system' ? <picture>
      <source media="(prefers-color-scheme: dark)" srcSet={getImageProps({...image,alt,src:brandArtwork.dark}).props.srcSet} sizes={sizes}/>
      <Image {...image} alt={alt} src={brandArtwork.light}/>
    </picture> : <Image {...image} alt={alt} src={brandArtwork[resolvedTheme]}/>}
  </span>;
}
