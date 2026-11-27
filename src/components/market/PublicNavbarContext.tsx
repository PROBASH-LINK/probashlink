'use client';
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import type {Offering} from './catalog';

const empty:Offering[]=[];
const Current=createContext(empty);
const Publish=createContext<((value:Offering[])=>void)|null>(null);
const Medical = createContext(false);
const PublishMedical = createContext<((enabled:boolean)=>void)|null>(null);
export const useMedicalNavbar=()=>useContext(Medical);
export function usePublishMedicalNavbar(enabled:boolean){
  const publish=useContext(PublishMedical);
  useEffect(()=>{publish?.(enabled);return ()=>publish?.(false);},[enabled,publish]);
}
export function PublicNavbarProvider({children}:{children:ReactNode}) {
  const [items,setItems]=useState(empty);
  const [medical,setMedical]=useState(false);
  return <PublishMedical.Provider value={setMedical}><Medical.Provider value={medical}><Publish.Provider value={setItems}><Current.Provider value={items}>{children}</Current.Provider></Publish.Provider></Medical.Provider></PublishMedical.Provider>;
}
export const useNavbarOfferings=()=>useContext(Current);
export function usePublishNavbarOfferings(offerings:Offering[]) {
  const publish=useContext(Publish);
  useEffect(()=>{publish?.(offerings);return ()=>publish?.(empty);},[publish,offerings]);
}
