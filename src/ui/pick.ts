// The custom drop-down lists: a button that opens a list of choices, for mouse, keyboard and touch.
import { LANG, tr } from '../core/lang';
/** One choice in a list: its value, its text, and a short note shown at the right end (an airport code, a runway length). */
export type Choice = [value: string, text: string, note?: string];

const LISTS = new Map<string, Choice[]>(),
  esc = (t: string) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`),
  keyOf = (b: HTMLElement) => (b.dataset.k ? `k:${b.dataset.k}` : b.id);
const line = ([, t, n]: Choice, note = true) => `<span>${esc(t)}</span>${n && note ? `<small class="n">${esc(n)}</small>` : ''}`;

/** The button that stands where a <select> would. Its value is the chosen one, and choosing another sends a change event from it, as a <select> does. */
export function pick(at: { id?: string; k?: string; label?: string; note?: boolean }, list: Choice[], v: string) {
  LISTS.set(at.k ? `k:${at.k}` : at.id, list);
  const now = list.find((q) => q[0] === (v ?? '')) ?? list[0];
  return `<button type="button" class="choice" role="combobox" aria-haspopup="listbox" aria-expanded="false" ${at.k ? `data-k="${at.k}"` : `id="${at.id}"`} ${at.label ? `aria-label="${esc(at.label)}"` : ''} value="${esc(now[0])}">${line(now, at.note !== false)}</button>`;
}

let from: HTMLButtonElement = null,
  box: HTMLElement = null,
  list: Choice[] = [],
  on = 0,
  typed = '',
  typedAt = 0,
  spaceUp = false;
const live = () =>
  from.isConnected
    ? from
    : document.querySelector<HTMLButtonElement>(from.dataset.k ? `.choice[data-k="${from.dataset.k}"]` : `#${from.id}`);
export const picking = () => !!box;

/** Marks one choice in the open list. */
function move(i: number, scroll = true) {
  on = Math.max(0, Math.min(list.length - 1, i));
  [...box.children].forEach((e, n) => e.classList.toggle('on', n === on));
  const e = box.children[on] as HTMLElement;
  live()?.setAttribute('aria-activedescendant', e.id);
  if (scroll) {
    if (e.offsetTop < box.scrollTop) box.scrollTop = e.offsetTop - 5;
    else if (e.offsetTop + e.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = e.offsetTop + e.offsetHeight - box.clientHeight + 5;
  }
}
/** Above or below the field, wherever there is more room, and never past the edge of the screen. */
function place() {
  const b = live();
  if (!b) return close();
  const r = (b.closest('.cell') ?? b).getBoundingClientRect(),
    gap = 6,
    edge = 8,
    up = r.top - gap - edge,
    down = innerHeight - r.bottom - gap - edge,
    want = Math.min(box.scrollHeight + 2, 452),
    over = down < want && up > down,
    w = Math.min(Math.max(r.width, 176), innerWidth - edge * 2);
  Object.assign(box.style, {
    width: `${w}px`,
    maxHeight: `${Math.min(want, over ? up : down)}px`,
    left: `${Math.max(edge, Math.min(r.left, innerWidth - w - edge))}px`,
    top: over ? 'auto' : `${r.bottom + gap}px`,
    bottom: over ? `${innerHeight - r.top + gap}px` : 'auto',
  });
  box.classList.toggle('up', over);
}
/** Opens the list that belongs to a button. */
function open(b: HTMLButtonElement) {
  close();
  from = b;
  list = LISTS.get(keyOf(b)) ?? [];
  if (!list.length) return;
  box = document.createElement('div');
  box.id = 'picks';
  box.setAttribute('role', 'listbox');
  box.setAttribute('popover', 'manual');
  box.setAttribute(
    'aria-label',
    b.getAttribute('aria-label') ?? b.closest('label')?.querySelector('span,small')?.firstChild?.textContent ?? tr('設定'),
  );
  box.innerHTML = list
    .map(
      (q, i) =>
        `<div role="option" id="pick${i}" data-i="${i}" aria-selected="${q[0] === b.value}" class="${q[0] === '' ? 'apart' : ''}">${line(q)}</div>`,
    )
    .join('');
  (b.closest('#menu, #panel') ?? document.body).append(box);
  (box as any).showPopover?.();
  b.focus({ preventScroll: true });
  b.setAttribute('aria-expanded', 'true');
  b.setAttribute('aria-controls', 'picks');
  typed = '';
  place();
  if (!box) return;
  move(
    Math.max(
      0,
      list.findIndex((q) => q[0] === b.value),
    ),
    false,
  );
  const e = box.children[on] as HTMLElement;
  box.scrollTop = e.offsetTop - (box.clientHeight - e.offsetHeight) / 2;
}
/** Closes the open list. */
export function close() {
  if (!box) return;
  box.remove();
  box = null;
  const b = live();
  if (b) {
    b.setAttribute('aria-expanded', 'false');
    b.removeAttribute('aria-controls');
    b.removeAttribute('aria-activedescendant');
    if (b.closest('#panel')) b.blur(); /* in flight the keys belong to the aircraft */
  }
}
/** Takes a choice, closes the list and tells the page about the change. */
function choose(i: number) {
  const b = live(),
    v = list[i]?.[0],
    again = b && b.closest('#menu') ? b : null;
  close();
  if (!b || v === undefined || v === b.value) return;
  b.value = v;
  b.dispatchEvent(new Event('change', { bubbles: true }));
  if (again)
    setTimeout(() => {
      if (!box && document.activeElement === document.body) live()?.focus({ preventScroll: true });
    }, 60); // the page was written anew
}

document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement,
    o = t.closest?.<HTMLElement>('#picks [role=option]'),
    b = t.closest?.<HTMLButtonElement>('.choice');
  if (o) choose(+o.dataset.i);
  else if (b) box && live() === b ? close() : open(b);
});
document.addEventListener(
  'pointerdown',
  (e) => {
    if (!box) return;
    const t = e.target as HTMLElement,
      b = live();
    if (!box.contains(t) && !(b && (b.closest('label') ?? b).contains(t))) close();
  },
  true,
);
document.addEventListener('mousedown', (e) => {
  if (box?.contains(e.target as Node)) e.preventDefault();
}); // the focus stays on the button
document.addEventListener('pointermove', (e) => {
  const o = box && e.pointerType === 'mouse' && (e.target as HTMLElement).closest?.<HTMLElement>('#picks [role=option]');
  if (o && +o.dataset.i !== on) move(+o.dataset.i, false);
});
document.addEventListener(
  'scroll',
  (e) => {
    if (box && e.target !== box) place();
  },
  true,
);
addEventListener('resize', () => box && place());
addEventListener('blur', () => close());
addEventListener(
  'keyup',
  (e) => {
    if (spaceUp && e.code === 'Space') {
      spaceUp = false;
      e.preventDefault();
    }
  },
  true,
);
addEventListener(
  'keydown',
  (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const c = e.key,
      b = document.activeElement as HTMLButtonElement;
    if (!box) {
      if (b?.classList.contains('choice') && (c === 'ArrowDown' || c === 'ArrowUp')) {
        e.preventDefault();
        e.stopPropagation();
        open(b);
      }
      return;
    }
    e.stopPropagation();
    if (c === 'Tab') return close();
    if (c === 'Shift') return;
    e.preventDefault();
    const to = { ArrowDown: on + 1, ArrowUp: on - 1, Home: 0, End: list.length - 1, PageDown: on + 8, PageUp: on - 8 }[c];
    if (to !== undefined) return move(to);
    if (c === 'Escape') return close();
    if (c === 'Enter' || (c === ' ' && !typed)) {
      spaceUp = c === ' ';
      return choose(on);
    }
    if (c.length === 1) {
      const now = performance.now();
      typed = (now - typedAt > 700 ? '' : typed) + c.toLocaleLowerCase(LANG);
      typedAt = now;
      const n = list.length,
        one = [...typed].every((q) => q === typed[0]),
        key = one ? typed[0] : typed;
      for (let k = one ? 1 : 0; k <= n; k++) {
        const q = list[(on + k) % n];
        if ([q[1], q[2] ?? '', q[0]].some((t) => t.toLocaleLowerCase(LANG).startsWith(key))) return move((on + k) % n);
      }
    }
  },
  true,
);
