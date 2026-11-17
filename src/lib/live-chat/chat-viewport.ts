/** Match the chat shell to the visible mobile viewport without scrolling history,
 * changing drafts, making requests or overriding pinch zoom. */
export function bindChatViewport(host: HTMLElement): () => void {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  const mobile = window.matchMedia('(max-width: 767px)');
  let frame: number | null = null;
  const clear = () => {
    host.removeAttribute('data-chat-viewport');
    host.style.removeProperty('--chat-viewport-height');
    host.style.removeProperty('--chat-viewport-top');
  };
  const update = () => {
    frame = null;
    if (!mobile.matches || !Number.isFinite(viewport.scale) || Math.abs(viewport.scale - 1) > 0.01 ||
        !Number.isFinite(viewport.height) || viewport.height <= 0 || !Number.isFinite(viewport.offsetTop)) {
      clear(); return;
    }
    host.style.setProperty('--chat-viewport-height', `${Math.round(viewport.height * 100) / 100}px`);
    host.style.setProperty('--chat-viewport-top', `${Math.max(0, Math.round(viewport.offsetTop * 100) / 100)}px`);
    host.setAttribute('data-chat-viewport', '');
  };
  const schedule = () => { if (frame === null) frame = window.requestAnimationFrame(update); };
  viewport.addEventListener('resize', schedule);
  viewport.addEventListener('scroll', schedule);
  window.addEventListener('resize', schedule);
  mobile.addEventListener('change', schedule);
  update();
  return () => {
    if (frame !== null) window.cancelAnimationFrame(frame);
    viewport.removeEventListener('resize', schedule);
    viewport.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    mobile.removeEventListener('change', schedule);
    clear();
  };
}
