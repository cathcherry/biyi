// Curriculum modes. Levels are a view over shared records: switching mode recomputes `lv`
// on characters and words, never duplicating vocabulary or touching personal progress.

import type { CharEntry, CharMembership, CurriculumId, CurriculumInfo, CurriculumMode, WordEntry } from './types';

export const OUTSIDE = 99; // not in the active curriculum
export const EXTRA = 10; // "unrestricted" mode: outside every HSK list

export const MODES: { id: CurriculumMode; zh: string; pt: string; en: string }[] = [
  { id: 'hsk2', zh: 'HSK 2.0', pt: 'HSK 2.0 (2012, níveis 1–6)', en: 'HSK 2.0 (2012, levels 1–6)' },
  { id: 'hsk3', zh: 'HSK 3.0 标准', pt: 'HSK 3.0 — padrão oficial 2021 (GF0025), com listas de caracteres e de escrita', en: 'HSK 3.0 — 2021 official standard (GF0025), with character and handwriting lists' },
  { id: 'hsk3x', zh: 'HSK 3.0 考试', pt: 'HSK 3.0 — listas de vocabulário do exame (MandarinBean, 11 000 palavras)', en: 'HSK 3.0 — exam vocabulary lists (MandarinBean, 11 000 words)' },
  { id: 'combined', zh: '2.0 ∪ 3.0', pt: 'Combinado: união HSK 2.0 + HSK 3.0 (menor nível)', en: 'Combined: union of HSK 2.0 + 3.0 (lowest level)' },
  { id: 'all', zh: '不限', pt: 'Sem restrição: tudo, inclusive fora do HSK', en: 'Unrestricted: everything, incl. non-HSK' },
];

let mode: CurriculumMode = 'hsk2';
export const currentMode = () => mode;

function charLevel(cm: Partial<Record<CurriculumId, CharMembership>> | undefined, cur: CurriculumId): number {
  const r = cm?.[cur];
  if (!r) return OUTSIDE;
  return r.c ?? r.w ?? OUTSIDE;
}

export function levelIn(e: CharEntry, m: CurriculumMode): number {
  if (m === 'hsk2' || m === 'hsk3' || m === 'hsk3x') return charLevel(e.cm, m);
  const l = Math.min(charLevel(e.cm, 'hsk2'), charLevel(e.cm, 'hsk3'));
  if (m === 'all' && l === OUTSIDE) return EXTRA;
  return l;
}
export function wordLevelIn(w: WordEntry, m: CurriculumMode): number {
  if (m === 'hsk2' || m === 'hsk3' || m === 'hsk3x') return w.m[m] ?? OUTSIDE;
  const l = Math.min(w.m.hsk2 ?? OUTSIDE, w.m.hsk3 ?? OUTSIDE);
  if (m === 'all' && l === OUTSIDE) return EXTRA;
  return l;
}

export function applyCurriculum(chars: CharEntry[], words: WordEntry[], m: CurriculumMode) {
  mode = m;
  for (const e of chars) e.lv = levelIn(e, m);
  for (const w of words) w.lv = wordLevelIn(w, m);
}

/** Levels selectable in a mode (7 = band 7–9 in HSK 3.0). */
export function levelsOf(m: CurriculumMode): number[] {
  if (m === 'hsk2') return [1, 2, 3, 4, 5, 6];
  if (m === 'all') return [1, 2, 3, 4, 5, 6, 7, EXTRA];
  return [1, 2, 3, 4, 5, 6, 7];
}

export function levelLabel(lv: number, m: CurriculumMode = mode): string {
  if (lv >= OUTSIDE) return '—';
  if (lv === EXTRA) return '非HSK';
  const prefix = m === 'hsk2' ? 'HSK' : m === 'hsk3' ? '3.0标·' : m === 'hsk3x' ? '3.0考·' : 'HSK';
  if (lv === 7 && m !== 'hsk2') return prefix + '7–9';
  return prefix + lv;
}

export function isHandwritingRequired(e: CharEntry): number | undefined {
  return e.cm?.hsk3?.h;
}

export const HANDWRITING_BANDS: Record<number, { zh: string; pt: string; en: string }> = {
  3: { zh: '初等手写', pt: 'escrita exigida — nível elementar (1–3)', en: 'handwriting required — elementary (1–3)' },
  6: { zh: '中等手写', pt: 'escrita exigida — nível intermediário (4–6)', en: 'handwriting required — intermediate (4–6)' },
  7: { zh: '高等手写', pt: 'escrita exigida — nível avançado (7–9)', en: 'handwriting required — advanced (7–9)' },
};

export type { CurriculumInfo };

/** Short labels for the three curricula (badges). */
export const CUR_SHORT: Record<CurriculumId, string> = { hsk2: '2.0', hsk3: '3.0标', hsk3x: '3.0考' };
export const CUR_LONG: Record<CurriculumId, string> = { hsk2: 'HSK 2.0 (2012)', hsk3: 'HSK 3.0 标准 2021', hsk3x: 'HSK 3.0 考试词表' };
export const bandName = (cur: CurriculumId, l: number) => (cur !== 'hsk2' && l === 7 ? '7–9' : String(l));
