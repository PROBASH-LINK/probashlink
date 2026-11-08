/** Return to the current company's inbox without changing its route or filters. */
export function mobileInboxLocation(location: string): string {
  const url = new URL(location, 'https://chat.invalid');
  for (const key of ['conversation', 'view', 'lead']) url.searchParams.delete(key);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function mobileLeadListLocation(location: string): string {
  const url = new URL(location, 'https://chat.invalid');
  url.searchParams.delete('lead');
  return `${url.pathname}${url.search}${url.hash}`;
}

export function pushConversationHistory(requested: boolean, mobile: boolean, threadOpen: boolean, conversationId: string | null): boolean {
  return requested || (mobile && !threadOpen && Boolean(conversationId));
}

export function submitComposerOnEnter(event: {key: string; shiftKey: boolean; isComposing: boolean}, mobile: boolean): boolean {
  return !mobile && event.key === 'Enter' && !event.shiftKey && !event.isComposing;
}

type ChatHistory = Pick<History, 'state' | 'pushState' | 'replaceState' | 'back'>;
const inboxMarker = 'probashlinkChatInbox';
const relativeLocation = (url: URL) => `${url.pathname}${url.search}${url.hash}`;
const historyState = (history: ChatHistory): Record<string, unknown> => {
  if (!history.state || typeof history.state !== 'object') return {};
  // Next's patched History API must receive custom state only. __NA/_N skip
  // its router restore; the patch copies the current private tree itself.
  return Object.fromEntries(Object.entries(history.state).filter(([key]) => !['__NA', '__N', '_N', '_NA'].includes(key) && !key.startsWith('__PRIVATE_NEXTJS')));
};

/** Let Next copy its fields and keep one known inbox entry beneath a mobile thread. */
export function navigateConversationHistory(history: ChatHistory, location: string, href: string, push: boolean, mobile: boolean): void {
  const current = new URL(location, 'https://chat.invalid');
  const target = new URL(href, current);
  const state = historyState(history);
  if (push) {
    delete state[inboxMarker];
    const inbox = mobileInboxLocation(location);
    if (mobile && relativeLocation(current) === inbox && target.origin === current.origin && target.pathname === current.pathname && target.searchParams.get('module') === current.searchParams.get('module')) state[inboxMarker] = inbox;
    history.pushState(state, '', href);
  } else history.replaceState(state, '', href);
}

/** Pop our own inbox entry; direct notification links can replace without leaving chat. */
export function returnConversationToInbox(history: ChatHistory, location: string): 'pop' | 'replace' {
  const current = new URL(location, 'https://chat.invalid');
  const state = historyState(history);
  const marker = state[inboxMarker];
  if (typeof marker === 'string') {
    try {
      const inbox = new URL(marker, current);
      if (inbox.origin === current.origin && inbox.pathname === current.pathname && inbox.searchParams.get('module') === current.searchParams.get('module') && relativeLocation(inbox) === mobileInboxLocation(marker)) {
        history.back();
        return 'pop';
      }
    } catch { /* A stale marker falls back to the current company's inbox. */ }
  }
  delete state[inboxMarker];
  history.replaceState(state, '', mobileInboxLocation(location));
  return 'replace';
}

/** Let native Back fall through at the inbox and on desktop. */
export function consumeMobileChatBack(event: Event, mobile: boolean, steps: Array<() => boolean>): boolean {
  if (!mobile || !event.cancelable || event.defaultPrevented) return false;
  for (const step of steps) {
    if (!step()) continue;
    event.preventDefault();
    return true;
  }
  return false;
}

/** Use each modal's existing cancel handler, including guards during sending. */
export function cancelTopChatDialog(host: HTMLElement): boolean {
  const selector = 'dialog[open],[data-probashlink-back-modal]';
  const dialogs = Array.from(host.querySelectorAll<HTMLElement>(selector));
  const focused = host.ownerDocument.activeElement?.closest(selector);
  const dialog = dialogs.find(item => item === focused) ?? dialogs.at(-1);
  if (!dialog) return false;
  const cancel = new Event('cancel', {cancelable: true});
  dialog.dispatchEvent(cancel);
  if (!cancel.defaultPrevented && 'close' in dialog && typeof dialog.close === 'function') dialog.close();
  return true;
}

/** Custom modals consume Back while busy or dirty; only their explicit Close discards work. */
export function bindGuardedModalBack(host: HTMLElement, options: {busy: () => boolean; dirty: () => boolean; close: () => void; unsaved: () => void}): () => void {
  const cancel = (event: Event) => {
    event.preventDefault();
    if (options.busy()) return;
    if (options.dirty()) options.unsaved();
    else options.close();
  };
  host.addEventListener('cancel', cancel);
  return () => host.removeEventListener('cancel', cancel);
}

export function composerSize(scrollHeight: number, minimum: number, viewportHeight: number, mobile: boolean) {
  const min = Number.isFinite(minimum) ? Math.max(44, minimum) : 44;
  const available = mobile && Number.isFinite(viewportHeight) && viewportHeight > 0 ? viewportHeight * .28 : 120;
  const cap = Math.max(min, Math.min(120, available));
  return {height: Math.min(cap, Math.max(min, scrollHeight)), cap, min};
}

/** Resize only the editor. Drafts, history position and network state stay untouched. */
export function bindComposerSize(input: HTMLTextAreaElement, host: HTMLElement): () => void {
  const viewport = window.visualViewport;
  const mobile = window.matchMedia('(max-width: 767px)');
  let frame: number | null = null;
  const update = () => {
    frame = null;
    const style = window.getComputedStyle(input);
    const number = (value: string) => Number.parseFloat(value) || 0;
    const minimum = Math.max(44, number(style.lineHeight) + number(style.paddingTop) + number(style.paddingBottom));
    const viewportHeight = viewport && Math.abs(viewport.scale - 1) < .01 ? viewport.height : host.clientHeight;
    input.style.height = `${minimum}px`;
    const size = composerSize(input.scrollHeight, minimum, viewportHeight, mobile.matches);
    input.style.maxHeight = `${size.cap}px`;
    input.style.height = `${size.height}px`;
  };
  const schedule = () => { if (frame === null) frame = window.requestAnimationFrame(update); };
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
  observer?.observe(input);
  observer?.observe(host);
  viewport?.addEventListener('resize', schedule);
  window.addEventListener('resize', schedule);
  mobile.addEventListener('change', schedule);
  update();
  return () => {
    if (frame !== null) window.cancelAnimationFrame(frame);
    observer?.disconnect();
    viewport?.removeEventListener('resize', schedule);
    window.removeEventListener('resize', schedule);
    mobile.removeEventListener('change', schedule);
  };
}
