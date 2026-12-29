// Sliders and the short explanations beside the pointer, drawn by the page and not by the browser.

/** How much of a slider is filled, for the style attribute of one that is written as HTML. */
export const filled = (v: number, min: number, max: number) => `--p:${Math.max(0, Math.min(1, (v - min) / (max - min || 1)))}`;
/** Moves a slider that is already on the page. */
export function slide(e: HTMLInputElement, v: number = +e.value) {
  e.value = `${v}`;
  e.style.setProperty('--p', filled(+e.value, +e.min, +e.max).slice(4));
}
document.addEventListener(
  'input',
  (e) => {
    const i = e.target as HTMLInputElement;
    if (i.type === 'range') slide(i);
  },
  true,
);

let hint: HTMLElement = null,
  over: HTMLElement = null,
  wait = 0,
  shownAt = -1e9;
const hide = () => {
  clearTimeout(wait);
  if (hint) {
    hint.remove();
    hint = null;
    shownAt = performance.now();
  }
  over = null;
};
/** Shows the short explanation of a control beside it. */
function show(b: HTMLElement) {
  if (!b.isConnected || b.getAttribute('aria-expanded') === 'true') return;
  const [text, key] = b.dataset.hint.split(/　| {2}/);
  hint = document.createElement('div');
  hint.id = 'hint';
  hint.setAttribute('popover', 'manual');
  hint.setAttribute('aria-hidden', 'true');
  hint.textContent = text;
  if (key) {
    const k = document.createElement('kbd');
    k.textContent = key;
    hint.append(k);
  }
  document.body.append(hint);
  (hint as any).showPopover?.();
  const r = b.getBoundingClientRect(),
    w = hint.offsetWidth,
    h = hint.offsetHeight,
    below = r.top < innerHeight / 2;
  hint.style.left = `${Math.max(6, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 6))}px`;
  hint.style.top = `${below ? r.bottom + 8 : r.top - 8 - h}px`;
}
document.addEventListener('pointerover', (e) => {
  const b = (e.target as HTMLElement).closest?.<HTMLElement>('[title],[data-hint]');
  if (b?.title) {
    b.dataset.hint = b.title;
    if (!b.hasAttribute('aria-label') && !b.textContent.trim()) b.setAttribute('aria-label', b.title);
    b.removeAttribute('title');
  } // the browser would show its own
  if (b === over) return;
  hide();
  if (!b || e.pointerType !== 'mouse' || (b.dataset.hint === b.textContent.trim() && b.querySelector('span')?.offsetWidth)) return;
  over = b;
  wait = window.setTimeout(() => show(b), performance.now() - shownAt < 300 ? 60 : 450);
});
document.addEventListener('pointerdown', hide, true);
document.addEventListener('scroll', hide, true);
addEventListener('keydown', hide, true);
addEventListener('blur', hide);
document.documentElement.addEventListener('pointerleave', hide);
