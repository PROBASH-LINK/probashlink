'use client';
/* eslint-disable @next/next/no-img-element -- Preview the prepared local upload without sending it to an image proxy. */

import {useEffect, useRef} from 'react';
import s from './police-selected-image.module.css';

export default function PoliceSelectedImage({file, language}: {file: File | null | undefined; language: 'en' | 'bn'}) {
  const imageRef = useRef<HTMLImageElement>(null), linkRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (!file?.type.startsWith('image/')) return;
    const image = imageRef.current, link = linkRef.current;
    if (!image || !link) return;
    const url = URL.createObjectURL(file); image.src = url; link.href = url;
    return () => {image.removeAttribute('src'); link.removeAttribute('href'); URL.revokeObjectURL(url);};
  }, [file]);
  if (!file?.type.startsWith('image/')) return null;
  return <a ref={linkRef} className={s.preview} target="_blank" rel="noopener noreferrer"><img ref={imageRef} alt={language === 'bn' ? 'জমা দেওয়ার ছবির প্রিভিউ' : 'Selected upload preview'}/><span>{language === 'bn' ? 'ছবিটি দেখুন' : 'View image'}</span></a>;
}
