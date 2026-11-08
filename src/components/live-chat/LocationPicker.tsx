'use client';
import {useEffect,useRef,useState} from 'react';
import {LocateFixed,Loader2,MapPin,Send,ChevronDown} from 'lucide-react';
import {LocationMap} from './LocationMap';
import {locationCoordinates,locationSelection,type LocationSelection} from '@/lib/live-chat/location-display';
import styles from './LocationPicker.module.css';

export type {LocationSelection} from '@/lib/live-chat/location-display';
type Props={onSend:(location:LocationSelection)=>Promise<void>;disabled?:boolean;pending?:boolean;error?:string;locked?:boolean;selected?:LocationSelection|null};

export function LocationPicker({onSend,disabled=false,pending=false,error:externalError,locked=false,selected=null}:Props){
 const [point,setPoint]=useState<LocationSelection|null>(selected),[name,setName]=useState(selected?.name||''),[address,setAddress]=useState(selected?.address||''),[error,setError]=useState(''),[locating,setLocating]=useState(false),[sending,setSending]=useState(false),[latitude,setLatitude]=useState(selected?String(selected.latitude):''),[longitude,setLongitude]=useState(selected?String(selected.longitude):'');
 const alive=useRef(true),blocked=useRef(false),sendLock=useRef(false),locationRequest=useRef(0);
 const busy=disabled||pending||sending,editingBlocked=busy||locked;
 const displayed=locked&&selected?selected:point;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{blocked.current=editingBlocked;},[editingBlocked]);
 function choose(next:LocationSelection){if(blocked.current)return;setPoint(next);setLatitude(String(next.latitude));setLongitude(String(next.longitude));setError('');}
 function locate(){
  if(editingBlocked||locating)return;
  if(!navigator.geolocation){setError('Location is unavailable in this browser. Select a point on the map or enter coordinates.');return;}
  const request=++locationRequest.current;setLocating(true);setError('');
  navigator.geolocation.getCurrentPosition(position=>{
   if(!alive.current||request!==locationRequest.current)return;setLocating(false);if(blocked.current)return;
   const next=locationSelection({latitude:position.coords.latitude,longitude:position.coords.longitude});if(next)choose(next);else setError('Your device returned an invalid location. Please select a point on the map.');
  },failure=>{
   if(!alive.current||request!==locationRequest.current)return;setLocating(false);
   setError(failure.code===1?'Location permission was denied. You can still choose a point on the map.':'Your current location could not be found. Choose a point on the map or enter coordinates.');
  },{enableHighAccuracy:true,timeout:12000,maximumAge:30000});
 }
 async function send(){
  if(!displayed||busy||sendLock.current)return;
  sendLock.current=true;setSending(true);setError('');
  try{await onSend(locked&&selected?selected:{...displayed,...(name.trim()?{name:name.trim()}:{}),...(address.trim()?{address:address.trim()}:{})});}
  catch{if(alive.current)setError('Location was not sent. Check the connection and try again.');}
  finally{sendLock.current=false;if(alive.current)setSending(false);}
 }
 return <div className={styles.picker}>
  <LocationMap point={displayed} interactive disabled={editingBlocked} onSelect={choose}/>
  <div className={styles.options}>
  <button type="button" className={styles.currentLocation} disabled={editingBlocked||locating} onClick={locate}>
   <span className={styles.currentIcon}>{locating?<Loader2 size={22} className={styles.spin}/>:<LocateFixed size={23}/>}</span>
   <span><strong>{locating?'Finding your location…':'Use current location'}</strong><small>Place the pin at your current position</small></span>
  </button>
  <div className={styles.selection} aria-live="polite"><span className={styles.selectedIcon}><MapPin size={22}/></span><span><strong>{displayed?'Selected location':'No location selected'}</strong><small>{displayed?locationCoordinates(displayed):'Tap the map or use your current location'}</small></span></div>
  <details className={styles.placeDetails}><summary><ChevronDown size={15}/>Add place details <span>Optional</span></summary><div className={styles.fields}>
   <label>Place name <span>(optional)</span><input disabled={editingBlocked} value={locked&&selected?selected.name||'':name} maxLength={120} placeholder="Office, meeting point…" onChange={event=>setName(event.target.value)}/></label>
   <label>Address <span>(optional)</span><input disabled={editingBlocked} value={locked&&selected?selected.address||'':address} maxLength={240} placeholder="Street, area or directions" onChange={event=>setAddress(event.target.value)}/></label>
  </div></details>
  <details className={styles.coordinates}><summary><ChevronDown size={15}/>Enter coordinates</summary><div><label>Latitude<input disabled={editingBlocked} inputMode="decimal" value={locked&&selected?String(selected.latitude):latitude} placeholder="23.810300" onChange={event=>setLatitude(event.target.value)}/></label><label>Longitude<input disabled={editingBlocked} inputMode="decimal" value={locked&&selected?String(selected.longitude):longitude} placeholder="90.412500" onChange={event=>setLongitude(event.target.value)}/></label><button type="button" disabled={editingBlocked} onClick={()=>{const next=locationSelection({latitude,longitude});if(next)choose(next);else setError('Enter a latitude from −90 to 90 and a longitude from −180 to 180.');}}>Set pin</button></div></details>
  {(externalError||error)&&<p className={styles.error} role="alert">{externalError||error}</p>}
  </div>
  <div className={styles.sendBar}><span className={styles.sendDescription}><strong>{displayed?(name.trim()||'Selected location'):'Select a location'}</strong><small>{displayed?locationCoordinates(displayed):'Tap the map to place a pin'}</small></span>
  <button type="button" aria-label={locked?'Check send status':'Send location'} className={styles.send} disabled={!displayed||busy||locating} onClick={()=>void send()}>{pending||sending?<Loader2 size={19} className={styles.spin}/>:<Send size={19}/>}<span className={styles.sendLabel}>{pending||sending?'Sending location…':locked?'Check send status':'Send location'}</span></button></div>

 </div>;
}
