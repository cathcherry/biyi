// Application state: lexicon + learner progress, persisted automatically.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { loadLexicon, type Lexicon } from '../data/store';
import { applyCurriculum } from '../data/curriculum';
import { loadProgress, saveProgress } from './db';
import { dayKey, emptyDay, type Attempt, type Progress, type SessionItem } from './model';
import { applyAttempt, seedFromDiagnosis } from '../pedagogy/srs';
import { gradeFromErrors, type ErrorId } from '../pedagogy/errors';

export type Lang = 'pt' | 'en';

interface AppCtx {
  lx: Lexicon;
  progress: Progress;
  lang: Lang;
  L: (pt: string, en: string) => string;
  update: (fn: (p: Progress) => Progress) => void;
  record: (c: string, item: Pick<SessionItem, 'mode' | 'word' | 'sentenceId'>, errors: ErrorId[], extra?: Partial<Attempt>, ms?: number) => void;
  setDiagnosis: (c: string, level: number) => void;
  saving: boolean;
}

const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('AppProvider missing');
  return c;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [lx, setLx] = useState<Lexicon | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef<Progress | null>(null);

  useEffect(() => {
    Promise.all([loadLexicon(), loadProgress()])
      .then(([l, p]) => { setLx(l); setProgress(p); latest.current = p; })
      .catch((e) => setError(String(e?.message || e)));
  }, []);

  const flush = useCallback(() => {
    if (latest.current) saveProgress(latest.current).finally(() => setSaving(false));
  }, []);

  useEffect(() => {
    const h = () => flush();
    window.addEventListener('beforeunload', h);
    document.addEventListener('visibilitychange', h);
    return () => { window.removeEventListener('beforeunload', h); document.removeEventListener('visibilitychange', h); };
  }, [flush]);

  const update = useCallback((fn: (p: Progress) => Progress) => {
    setProgress((prev) => {
      if (!prev) return prev;
      const next = fn(prev);
      latest.current = next;
      setSaving(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 400);
      return next;
    });
  }, [flush]);

  const record: AppCtx['record'] = useCallback((c, item, errors, extra = {}, ms = 0) => {
    const g = gradeFromErrors(errors);
    if (g < 0) return;
    const now = Date.now();
    const attempt: Attempt = { t: now, mode: item.mode, g, e: errors, word: item.word || item.sentenceId, ...extra };
    update((p) => {
      const chars = { ...p.chars, [c]: applyAttempt(p.chars[c], attempt) };
      const dk = dayKey(now);
      const day = { ...(p.daily[dk] || emptyDay()) };
      day.reviews += 1;
      if (g >= 3) day.correct += 1; else day.wrong += 1;
      if (!p.chars[c]?.n) day.newChars += 1;
      day.ms += Math.min(ms, 5 * 60_000);
      if (item.mode === 'phrase' || item.mode === 'sentence') day.sentences += 1;
      let confusions = p.confusions;
      if (extra.conf && extra.conf !== c) {
        const key = [c, extra.conf].sort().join('');
        confusions = { ...confusions, [key]: (confusions[key] || 0) + 1 };
      }
      return { ...p, chars, daily: { ...p.daily, [dk]: day }, confusions };
    });
  }, [update]);

  const setDiagnosis = useCallback((c: string, level: number) => {
    const now = Date.now();
    update((p) => {
      const prev = p.chars[c] || {};
      const next = { ...prev, diag: level, diagAt: now };
      // a diagnosis only seeds the schedule for characters never practised in the app
      if (!prev.n) {
        const s = seedFromDiagnosis(level, now);
        if (s) next.srs = s; else delete next.srs;
      }
      return { ...p, chars: { ...p.chars, [c]: next } };
    });
  }, [update]);

  // curriculum view: recompute levels in place when the mode changes (progress untouched)
  const mode = progress?.settings.curriculum || 'hsk2';
  const [lxVersion, setLxVersion] = useState(0);
  useEffect(() => {
    if (!lx) return;
    applyCurriculum(lx.chars, lx.words, mode);
    setLxVersion((v) => v + 1);
  }, [lx, mode]);

  const lang: Lang = progress?.settings.lang || 'pt';
  const L = useCallback((pt: string, en: string) => (lang === 'pt' ? pt : en), [lang]);

  // theme
  useEffect(() => {
    const t = progress?.settings.theme || 'auto';
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
  }, [progress?.settings.theme, lang]);

  const value = useMemo(() => (lx && progress ? { lx: { ...lx }, progress, lang, L, update, record, setDiagnosis, saving } : null), [lx, progress, lang, L, update, record, setDiagnosis, saving, lxVersion]);

  if (error) return (
    <div className="boot boot-error">
      <div className="boot-mark">笔忆</div>
      <p>Não foi possível carregar os dados da biblioteca.</p>
      <pre>{error}</pre>
      <p className="muted">Execute <code>npm run build:data</code> e recarregue a página.</p>
    </div>
  );
  if (!value) return <div className="boot"><div className="boot-mark">笔忆</div><p className="muted">加载中…</p></div>;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
