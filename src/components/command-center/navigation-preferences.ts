import { modules } from './modules';

export type NavigationPreferences = {
  sidebar: 'expanded' | 'compact';
  pinned: string[];
  showPinnedBar: boolean;
  showConnection: boolean;
  showAlerts: boolean;
};
export const navigationDefaults: NavigationPreferences = {
  sidebar: 'expanded',
  pinned: ['/passports', '/whatsapp-chat'],
  showPinnedBar: true,
  showConnection: true,
  showAlerts: true,
};
export const maxPinned = 6;
const known = new Set<string>(modules.map(item => item[1]));

export function parseNavigationPreferences(raw: string): NavigationPreferences {
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return navigationDefaults;
    return {
      sidebar: value.sidebar === 'compact' ? 'compact' : 'expanded',
      pinned: Array.isArray(value.pinned)
        ? [...new Set<string>(value.pinned.map((item:unknown)=>typeof item==='string'&&['/my-leads','/lead-center','/follow-ups'].includes(item)?'/whatsapp-chat':typeof item==='string'&&['/medical-center','/takamol-center','/bmet-center'].includes(item)?'/work-center':typeof item==='string'&&['/processing-offices','/work-categories','/takamol-categories'].includes(item)?'/office-categories':typeof item==='string'&&['/ksa-visa-expense','/ksa-work-expense'].includes(item)?'/ksa-expenses':typeof item==='string'&&['/commissions','/expenses','/settlement/money-return'].includes(item)?'/finance-center':item).filter((item: unknown): item is string => typeof item === 'string' && known.has(item)))].slice(0, maxPinned)
        : navigationDefaults.pinned,
      showPinnedBar: typeof value.showPinnedBar === 'boolean' ? value.showPinnedBar : true,
      showConnection: typeof value.showConnection === 'boolean' ? value.showConnection : true,
      showAlerts: typeof value.showAlerts === 'boolean' ? value.showAlerts : true,
    };
  } catch { return navigationDefaults; }
}

const changed = 'alislah-navigation-preferences';
export function createNavigationStore(profileId: string | number) {
  const key = `alislah-navigation:v1:${encodeURIComponent(String(profileId))}`;
  let fallback = '{}';
  let memoryOnly = false;
  return {
    read() {
      if (memoryOnly) return fallback;
      try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
    },
    server() { return '{}'; },
    subscribe(callback: () => void) {
      const listener = (event: Event) => {
        if (event instanceof StorageEvent) {
          if (event.key !== key && event.key !== null) return;
          memoryOnly = false;
          fallback = '{}';
        }
        callback();
      };
      window.addEventListener('storage', listener);
      window.addEventListener(changed, listener);
      return () => {
        window.removeEventListener('storage', listener);
        window.removeEventListener(changed, listener);
      };
    },
    write(value: NavigationPreferences) {
      // Only display preferences and known module suffixes; never profile data,
      // business records, tokens or access permissions.
      fallback = JSON.stringify(parseNavigationPreferences(JSON.stringify(value)));
      try { localStorage.setItem(key, fallback); memoryOnly = false; } catch { memoryOnly = true; }
      window.dispatchEvent(new Event(changed));
    },
  };
}
