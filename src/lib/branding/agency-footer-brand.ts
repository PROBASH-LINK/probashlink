import {brandArtwork,brandDimensions} from './brand-assets';

// Imported agency HTML has its own layout, so its footer links to the platform.
export const agencyFooterArtwork = brandArtwork.dark;
export const agencyFooterBrand = '<a href="https://probashlink.com/" style="display:flex;width:max-content;max-width:100%;margin:16px auto 0" aria-label="PROBASH LINK home">'
  + `<img src="${agencyFooterArtwork}" width="${brandDimensions.width}" height="${brandDimensions.height}" alt="" loading="lazy" decoding="async" style="display:block;width:144px;max-width:100%;height:auto;border-radius:4px">`
  + '</a>';
