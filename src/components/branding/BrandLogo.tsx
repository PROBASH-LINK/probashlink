'use client';

import Image, {getImageProps} from 'next/image';
import {brandArtwork,brandDimensions,brandSymbolArtwork,compactBrandArtwork} from '@/lib/branding/brand-assets';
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

  const sizes = compact ? '116px' : surface==='login' ? '(max-width: 680px) 180px, 216px'
    : surface==='header' ? '(max-width: 640px) 134px, 176px' : '160px';
  const mark = mode==='mark';
  const artwork = mark ? brandSymbolArtwork : compact ? compactBrandArtwork : brandArtwork;
  const image = mark ? {width:30,height:30,unoptimized:true}
    : {...brandDimensions,sizes,className:s.artwork};
  const mobileHeader = !mark && !compact && surface==='header';
  const mobileMedia = '(max-width: 767px)';
  const darkMedia = '(prefers-color-scheme: dark)';
  const fallbackTheme = resolvedTheme==='system' ? 'light' : resolvedTheme;
  const source = (src:string) => getImageProps({...image,alt,src}).props.srcSet ?? src;
  return <span className={mark?s.mark:s.logo} data-platform-brand={role} data-brand-mode={mode} data-brand-theme={resolvedTheme}
    data-brand-surface={surface} data-brand-compact={compact}>
    {resolvedTheme==='system'||mobileHeader ? <picture>
      {mobileHeader&&resolvedTheme==='system'&&<source media={`${mobileMedia} and ${darkMedia}`} srcSet={source(compactBrandArtwork.dark)} sizes={sizes}/>}
      {mobileHeader&&<source media={mobileMedia} srcSet={source(compactBrandArtwork[fallbackTheme])} sizes={sizes}/>}
      {resolvedTheme==='system'&&<source media={darkMedia} srcSet={source(artwork.dark)} sizes={mark?undefined:sizes}/>}
      <Image {...image} alt={alt} src={artwork[fallbackTheme]}/>
    </picture> : <Image {...image} alt={alt} src={artwork[fallbackTheme]}/>}
  </span>;
}
