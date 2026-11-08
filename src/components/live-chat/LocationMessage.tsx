'use client';
import {useEffect,useRef,useState} from 'react';
import dynamic from 'next/dynamic';
import {ExternalLink,MapPin} from 'lucide-react';
import {locationCoordinates,locationMapLink,locationSelection} from '@/lib/live-chat/location-display';
import styles from './LocationMessage.module.css';

const LocationMap=dynamic(()=>import('./LocationMap').then(module=>module.LocationMap),{ssr:false,loading:()=> <div className={styles.placeholder}><MapPin size={30}/><span>Loading map…</span></div>});

export function LocationMessage({location}:{location:Record<string,unknown>}){
 const container=useRef<HTMLDivElement>(null),[visible,setVisible]=useState(false);
 const point=locationSelection(location);
 const latitude=point?.latitude,longitude=point?.longitude;
 useEffect(()=>{
  if(!container.current||latitude===undefined||longitude===undefined)return;
  if(typeof IntersectionObserver==='undefined')return;
  const observer=new IntersectionObserver(entries=>{if(entries.some(entry=>entry.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:'80px',threshold:0.01});
  observer.observe(container.current);return()=>observer.disconnect();
 },[latitude,longitude]);
 if(!point)return <div className={styles.unavailable}><MapPin size={23}/><span>Location · coordinates unavailable</span></div>;
 const href=locationMapLink(point);
 return <div ref={container} className={styles.card}>
  <div className={styles.preview}>{visible?<LocationMap point={point}/>:<button type="button" className={styles.placeholder} onClick={()=>setVisible(true)} aria-label="Load shared location map"><MapPin size={30}/><span>View map preview</span></button>}</div>
  <a className={styles.details} href={href} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
   <span className={styles.title}>{point.name||'Location'}</span>
   {point.address&&<span className={styles.address}>{point.address}</span>}
   {!point.address&&<span className={styles.coordinates}>{locationCoordinates(point)}</span>}
   <span className={styles.open}>Open in Maps <ExternalLink size={13}/></span>
  </a>
 </div>;
}
