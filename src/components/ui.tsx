// Small shared UI pieces.

import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '../progress/AppContext';
import { speak } from '../audio/tts';
import { stageOf, STAGES } from '../pedagogy/srs';
import { HANDWRITING_BANDS, levelLabel, levelsOf } from '../data/curriculum';

// ---------- hash router ----------
export function useRoute(): string[] {
  const get = () => decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/').filter(Boolean);
  const [r, setR] = useState(get);
  useEffect(() => {
    const h = () => { setR(get()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', h);
    return () => window.removeEventListener('hashchange', h);
  }, []);
  return r;
}
export const go = (path: string) => { location.hash = '#/' + path; };
export const href = (path: string) => '#/' + path.split('/').map(encodeURIComponent).join('/');

export function CharLink({ c, className, children }: { c: string; className?: string; children?: ReactNode }) {
  const { lx } = useApp();
  if (!lx.byChar.has(c)) {
    if (lx.components[c]) return <a className={`han ${className || ''}`} href={href('components/' + c)}>{children || c}</a>;
    return <span className={`han ${className || ''}`}>{children || c}</span>;
  }
  return <a className={`han charlink ${className || ''}`} href={href('char/' + c)}>{children || c}</a>;
}

export function SpeakButton({ text, label, rate }: { text: string; label?: string; rate?: number }) {
  const { progress, L } = useApp();
  return (
    <button
      className="btn ghost speak"
      title={L('Ouvir', 'Listen')}
      onClick={() => speak(text, { rate: rate ?? progress.settings.ttsRate, voice: progress.settings.ttsVoice })}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="1.6" fill="none" /></svg>
      {label && <span>{label}</span>}
    </button>
  );
}

export function LevelTag({ lv }: { lv: number }) {
  const { progress } = useApp();
  return <span className={`lv lv${lv}`}>{levelLabel(lv, progress.settings.curriculum)}</span>;
}

/** Badge for characters on the official HSK 3.0 handwriting list (手写字表). */
export function HandwritingTag({ c }: { c: string }) {
  const { lx, lang } = useApp();
  const h = lx.byChar.get(c)?.cm?.hsk3?.h;
  if (!h) return null;
  return <span className="lv hw" title={HANDWRITING_BANDS[h][lang]}>{HANDWRITING_BANDS[h].zh}</span>;
}

export function StageTag({ c }: { c: string }) {
  const { progress, lang } = useApp();
  const st = stageOf(progress.chars[c]);
  return <span className={`stage st${st}`}>{STAGES[st].zh} · {STAGES[st][lang]}</span>;
}

export function PageHead({ zh, sub, children }: { zh: string; sub: string; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1 className="han">{zh}</h1>
        <p className="sub">{sub}</p>
      </div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { id: T; label: ReactNode }[] }) {
  return (
    <div className="tabs" role="tablist">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} className={value === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

/** Level filter for the active curriculum mode (HSK 3.0 band 7–9 = 7; 非HSK = outside every list). */
export function LevelPicker({ value, onChange }: { value: number[]; onChange: (v: number[]) => void; max?: number }) {
  const { progress } = useApp();
  const mode = progress.settings.curriculum;
  return (
    <div className="chips" role="group" aria-label="HSK">
      {levelsOf(mode).map((l) => (
        <button key={l} aria-pressed={value.includes(l)} className={`chip ${value.includes(l) ? 'on' : ''}`} onClick={() => onChange(value.includes(l) ? value.filter((x) => x !== l) : [...value, l].sort((a, b) => a - b))}>{levelLabel(l, mode)}</button>
      ))}
    </div>
  );
}

export function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Starts a session and navigates to the runner. */
export function useStartSession() {
  const { update } = useApp();
  return (s: import('../progress/model').SessionState) => {
    update((p) => ({ ...p, session: s }));
    go('session');
  };
}
