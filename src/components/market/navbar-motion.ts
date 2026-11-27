/** Browser-only, frame-coalesced presentation controller. No Auth or catalogue state. */
type MotionHost = Pick<typeof window, 'scrollY' | 'requestAnimationFrame' | 'cancelAnimationFrame' | 'setTimeout' | 'clearTimeout' | 'addEventListener' | 'removeEventListener' | 'matchMedia' | 'ResizeObserver'>;

export function startNavbarMotion(header: HTMLElement, host: MotionHost = window, coordinated?: HTMLElement) {
  const preference = host.matchMedia('(prefers-reduced-motion: reduce)');
  const market = header.closest<HTMLElement>('.market');
  const previousOffset = market?.style.getPropertyValue('--mk-sticky-offset') || '';
  let frame: number | null = null;
  let idle: number | undefined;
  let previousY = host.scrollY;
  let listening = false;
  let direction = 0;
  let travel = 0;

  function measure() {
    market?.style.setProperty('--mk-sticky-offset', `${Math.ceil((coordinated || header).getBoundingClientRect().height) + 16}px`);
  }
  function reveal() { if (coordinated) coordinated.dataset.hidden = 'false'; }
  function rest() {
    reveal();
    direction=0;
    travel=0;
    if (frame !== null) host.cancelAnimationFrame(frame);
    if (idle !== undefined) host.clearTimeout(idle);
    frame = null;
    idle = undefined;
    header.dataset.scrolling = 'false';
  }
  function scroll() {
    if (frame !== null) return;
    frame = host.requestAnimationFrame(() => {
      frame = null;
      const nextY = host.scrollY;
      if (Math.abs(nextY - previousY) < 0.5) return;
      const delta = nextY - previousY;
      if (coordinated) {
        const locked = coordinated.matches(':focus-within') || Boolean(coordinated.querySelector('[aria-controls="market-nav"][aria-expanded="true"],details[open]'));
        const sign=Math.sign(delta);
        travel=sign===direction ? travel+Math.abs(delta) : Math.abs(delta);
        direction=sign;
        if (locked || nextY < 60 || (sign<0 && travel>=8)) reveal();
        else if (sign>0 && travel>=10) coordinated.dataset.hidden = 'true';
      }
      previousY = nextY;
      const scrolled = String(nextY > 8);
      if (header.dataset.scrolled !== scrolled) header.dataset.scrolled = scrolled;
      header.dataset.scrolling = 'true';
      if (idle !== undefined) host.clearTimeout(idle);
      idle = host.setTimeout(rest, coordinated ? 175 : 160);
    });
  }
  function synchronize() {
    if (listening) host.removeEventListener('scroll', scroll);
    listening = false;
    rest();
    previousY = host.scrollY;
    header.dataset.scrolled = String(previousY > 8);
    if (!preference.matches) {
      host.addEventListener('scroll', scroll, {passive: true});
      listening = true;
    }
  }
  const observer = host.ResizeObserver ? new host.ResizeObserver(measure) : null;
  observer?.observe(coordinated || header);
  coordinated?.addEventListener('focusin', reveal);
  host.addEventListener('resize', measure, {passive: true});
  preference.addEventListener('change', synchronize);
  measure();
  synchronize();

  return () => {
    if (listening) host.removeEventListener('scroll', scroll);
    host.removeEventListener('resize', measure);
    preference.removeEventListener('change', synchronize);
    observer?.disconnect();
    coordinated?.removeEventListener('focusin', reveal);
    rest();
    if (previousOffset) market?.style.setProperty('--mk-sticky-offset', previousOffset);
    else market?.style.removeProperty('--mk-sticky-offset');
  };
}
