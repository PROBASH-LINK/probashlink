'use client';

import {createContext,useContext,useEffect,type ReactNode} from 'react';

// The interface is intentionally dark-only. Preserve the exported preference
// type and function signature for backward-compatible component consumers.
export type ThemePreference='light'|'dark'|'system';
const DARK='dark' as const;
function setPreference(_value:ThemePreference){
  void _value;
  // Deprecated light/system calls must not silently re-enable mixed themes.
  if(typeof document!=='undefined')document.documentElement.dataset.theme=DARK;
}
const darkContext={theme:DARK,preference:DARK as ThemePreference,setPreference};
const ThemeContext=createContext(darkContext);
export function useTheme(){return useContext(ThemeContext);}
export default function ThemeProvider({children}:{children:ReactNode}){
  useEffect(()=>{document.documentElement.dataset.theme=DARK;},[]);
  return <ThemeContext.Provider value={darkContext}>{children}</ThemeContext.Provider>;
}
