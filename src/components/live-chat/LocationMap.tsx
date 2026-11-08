'use client';
import {useEffect,useRef,useState} from 'react';
import {Crosshair,Loader2,RotateCw} from 'lucide-react';
import type {Map as LeafletMap,Marker,LeafletMouseEvent} from 'leaflet';
import type {LocationSelection} from '@/lib/live-chat/location-display';
import 'leaflet/dist/leaflet.css';
import styles from './LocationPicker.module.css';

type Props={point:LocationSelection|null;onSelect?:(point:LocationSelection)=>void;disabled?:boolean;interactive?:boolean};

/** Leaflet is loaded only after this component mounts, never during server rendering. */
export function LocationMap({point,onSelect,disabled=false,interactive=false}:Props){
 const container=useRef<HTMLDivElement>(null),map=useRef<LeafletMap|null>(null),marker=useRef<Marker|null>(null),select=useRef(onSelect),blocked=useRef(disabled),initialPoint=useRef(point);
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0),[mapRevision,setMapRevision]=useState(0);
 const latitude=point?.latitude,longitude=point?.longitude;
 useEffect(()=>{select.current=onSelect;blocked.current=disabled;initialPoint.current=point;},[onSelect,disabled,point]);
 useEffect(()=>{
  let cancelled=false,observer:ResizeObserver|undefined;
  void import('leaflet').then(L=>{
   if(cancelled||!container.current)return;
   const start=initialPoint.current;
   const view=L.map(container.current,{zoomControl:interactive,scrollWheelZoom:interactive,dragging:interactive,touchZoom:interactive,doubleClickZoom:interactive,boxZoom:interactive,keyboard:interactive,worldCopyJump:true}).setView(start?[start.latitude,start.longitude]:[23.8103,90.4125],start?15:12);
   map.current=view;
   // OSM requires a valid referrer; send only the site origin, never private chat paths or queries.
   L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,referrerPolicy:'strict-origin-when-cross-origin',attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors'}).on('tileerror',()=>{if(!cancelled)setFailed(true);}).addTo(view);
   const icon=L.divIcon({className:styles.mapPin,html:'<span aria-hidden="true"></span>',iconSize:[36,44],iconAnchor:[18,42]});
   const pin=L.marker(start?[start.latitude,start.longitude]:[23.8103,90.4125],{icon,draggable:interactive,title:interactive?'Selected location — drag to adjust':'Shared location',keyboard:interactive});marker.current=pin;
   if(start)pin.addTo(view);
   function choose(lat:number,lng:number){
    if(blocked.current||!interactive)return;
    const wrapped=L.latLng(lat,lng).wrap();
    if(!Number.isFinite(wrapped.lat)||Math.abs(wrapped.lat)>90)return;
    select.current?.({latitude:Number(wrapped.lat.toFixed(6)),longitude:Number(wrapped.lng.toFixed(6))});
   }
   pin.on('dragend',()=>{const next=pin.getLatLng();choose(next.lat,next.lng);});
   view.on('click',(event:LeafletMouseEvent)=>choose(event.latlng.lat,event.latlng.lng));
   if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(()=>view.invalidateSize());observer.observe(container.current);}
   setReady(true);setMapRevision(value=>value+1);
  }).catch(()=>{if(!cancelled)setFailed(true);});
  return()=>{cancelled=true;observer?.disconnect();map.current?.remove();map.current=null;marker.current=null;};
 },[interactive,attempt]);
 useEffect(()=>{
  const view=map.current,pin=marker.current;if(!ready||!view||!pin||latitude===undefined||longitude===undefined)return;
  pin.setLatLng([latitude,longitude]);if(!view.hasLayer(pin))pin.addTo(view);
  view.setView([latitude,longitude],interactive?Math.max(view.getZoom(),15):15,{animate:false});
 },[latitude,longitude,ready,interactive,mapRevision]);
 useEffect(()=>{if(disabled)marker.current?.dragging?.disable();else if(interactive)marker.current?.dragging?.enable();},[disabled,interactive,ready,mapRevision]);
 function retry(){setReady(false);setFailed(false);setAttempt(value=>value+1);}
 return <div className={`${styles.mapShell} ${interactive?'':styles.mapReadOnly}`}>
  <div ref={container} className={styles.map} role="region" aria-label={interactive?'Choose a location on the map':'Map of the shared location'}/>
  {!ready&&!failed&&<div className={styles.mapLoading} role="status"><Loader2 size={22} className={styles.spin}/>Loading map…</div>}
  {failed&&<div className={styles.mapFailure} role="status"><span>Map preview could not load.</span><button type="button" onClick={retry}><RotateCw size={14}/>Retry</button></div>}
  {interactive&&ready&&<button type="button" className={styles.mapCenter} disabled={disabled} onClick={()=>{const center=map.current?.getCenter().wrap();if(center)select.current?.({latitude:Number(center.lat.toFixed(6)),longitude:Number(center.lng.toFixed(6))});}}><Crosshair size={16}/>Select map centre</button>}
 </div>;
}
