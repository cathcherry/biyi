// Keyboard shortcuts for study screens, so one hand can stay on the pen.
// Keys are ignored while typing in a field, except Ctrl/⌘+Enter.

import { useEffect, useRef } from 'react';

export type HotkeyMap = Record<string, (e: KeyboardEvent) => void>;

const norm = (e: KeyboardEvent) => {
  if (e.key === ' ') return 'space';
  if (e.key === 'Enter') return (e.ctrlKey || e.metaKey ? 'mod+' : '') + 'enter';
  return e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
};

export function useHotkeys(map: HotkeyMap, enabled = true) {
  const ref = useRef(map);
  ref.current = map;
  useEffect(() => {
    if (!enabled) return;
    const h = (e: KeyboardEvent) => {
      if (e.altKey || (e.ctrlKey && e.key !== 'Enter') || (e.metaKey && e.key !== 'Enter')) return;
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      const k = norm(e);
      if (typing && k !== 'mod+enter') return;
      if (document.querySelector('dialog[open]') && !t?.closest('dialog')) return; // a dialog owns the keyboard
      const fn = ref.current[k] || (k === 'mod+enter' ? ref.current['enter'] : undefined);
      if (fn) { e.preventDefault(); fn(e); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [enabled]);
}

export function Kbd({ k }: { k: string }) {
  return <kbd className="hk" aria-hidden="true">{k}</kbd>;
}

/** Scroll an element to the top of the viewport (below the sticky bar) when `key` changes. */
export function useScrollTop<T extends HTMLElement>(key: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const y = el.getBoundingClientRect().top + window.scrollY - 8;
    if (Math.abs(window.scrollY - y) > 4) window.scrollTo({ top: Math.max(0, y), behavior: 'auto' });
  }, [key]);
  return ref;
}

/** Digits pick the n-th option in the nearest `.choices`; Enter/space press the primary "next" button. */
export function ChoiceHotkeys({ scope }: { scope: string }) {
  useHotkeys({
    ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [String(i + 1), () => (document.querySelectorAll(`${scope} .choices .choice`)[i] as HTMLButtonElement | undefined)?.click()])),
    enter: () => (document.querySelector(`${scope} .btn.primary`) as HTMLButtonElement | null)?.click(),
    space: () => (document.querySelector(`${scope} .btn.primary`) as HTMLButtonElement | null)?.click(),
  });
  return <p className="small muted hk-help"><Kbd k="1" />–<Kbd k="9" /> escolher · <Kbd k="↵" /> próximo</p>;
}
