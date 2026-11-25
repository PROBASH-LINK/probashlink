'use client';

import {useContext,useSyncExternalStore} from 'react';
import type {Language} from '@/lib/master-dashboard/control-center';
import {InitialLanguageContext} from '@/components/enterprise-ui/EnterprisePreferences';
import {readSharedLanguage,subscribeSharedLanguage,writeSharedLanguage} from '@/lib/enterprise-ui/language-store';

/** The Master shell, its embedded workflows and every enterprise dashboard share one existing
 * preference (`probashlink-master-language`). Inside an enterprise surface the server-rendered
 * language seeds hydration so the first paint already matches the viewer's choice. */
export function useMasterLanguage(){
 const initial=useContext(InitialLanguageContext);
 const fallback:Language=initial??'en';
 const language=useSyncExternalStore(subscribeSharedLanguage,()=>readSharedLanguage(fallback),()=>fallback);
 return {language,setLanguage:writeSharedLanguage};
}
