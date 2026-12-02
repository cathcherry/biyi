// Spaced-repetition scheduler for *writing* memory.
//
// SM-2 family, adapted to handwriting recall:
//  - the grade comes from the self-classified error types (see errors.ts);
//  - partial errors (a stroke, a misplaced component) shrink the interval instead of resetting it;
//  - component-level failures (forgot/swapped radical, confusion) count as lapses;
//  - cued exercises (word completion, visual exposure) grow the interval less and do not
//    count as unaided recall; context exercises (sentence, phrase, text) grow it a bit more;
//  - accumulated lapses and recent confusions damp the growth (individual difficulty);
//  - actual elapsed time is used when a card is reviewed late and still recalled;
//  - writing "mastery" stages require correct unaided recalls on distinct days.

import type { Attempt, CharProgress, Mode, SrsState } from '../progress/model';
import { dayKey } from '../progress/model';

export const DAY = 86_400_000;

export const CUED_MODES: Mode[] = ['word', 'visual', 'components', 'identify'];
export const CONTEXT_MODES: Mode[] = ['sentence', 'phrase', 'text'];

export interface ReviewInput {
  grade: number; // 0..4
  mode: Mode;
  now: number;
  confusion?: boolean;
}

export function newSrs(now: number): SrsState {
  return { due: now, ivl: 0, ease: 2.5, reps: 0, lapses: 0, last: 0 };
}

export function schedule(prev: SrsState | undefined, input: ReviewInput, history: Attempt[] = []): SrsState {
  const { grade, mode, now } = input;
  const s: SrsState = prev ? { ...prev } : newSrs(now);
  const elapsed = s.last ? Math.max(0, (now - s.last) / DAY) : 0;
  const cued = CUED_MODES.includes(mode);
  const context = CONTEXT_MODES.includes(mode);
  const recentConf = history.slice(-6).filter((a) => a.e?.includes('confused') || a.e?.includes('swapRadical')).length;

  if (grade <= 1) {
    s.lapses += 1;
    s.reps = 0;
    s.ease = Math.max(1.3, s.ease - (grade === 0 ? 0.25 : 0.2));
    s.ivl = grade === 0 ? 0 : Math.min(1, s.ivl);
    // relearn: due again shortly (the session re-queues it) and tomorrow at the latest
    s.due = now + (grade === 0 ? 10 * 60_000 : 60 * 60_000);
    if (s.ivl === 0) s.ivl = 0.5;
  } else if (grade === 2) {
    s.ease = Math.max(1.3, s.ease - 0.15);
    s.ivl = Math.max(1, Math.round(s.ivl * 0.5 * 10) / 10);
    s.reps = Math.max(0, s.reps - 1);
    s.due = now + s.ivl * DAY;
  } else {
    const base = Math.max(s.ivl, elapsed);
    let ivl: number;
    if (s.reps === 0) ivl = grade === 4 ? 2 : 1;
    else if (s.reps === 1) ivl = grade === 4 ? 5 : 3;
    else ivl = base * (grade === 4 ? s.ease : Math.max(1.2, s.ease * 0.6));
    if (grade === 3) s.ease = Math.max(1.3, s.ease - 0.05);
    if (grade === 4) s.ease = Math.min(3.0, s.ease + 0.05);
    // individual difficulty: lapses and recent confusions
    ivl *= 1 / (1 + 0.12 * Math.min(s.lapses, 6));
    if (recentConf) ivl *= 0.8;
    if (cued) ivl *= 0.7;
    if (context) ivl *= 1.15;
    ivl = Math.max(s.reps === 0 ? 1 : s.ivl + (cued ? 0 : 1), ivl);
    ivl = Math.min(365, Math.round(ivl * 10) / 10);
    s.ivl = ivl;
    s.reps += 1;
    s.due = now + ivl * DAY;
  }
  s.last = now;
  return s;
}

/** Seed scheduling from the self-diagnosis (0 never learned … 5 full mastery). Recognition is not mastery. */
export function seedFromDiagnosis(level: number, now: number): SrsState | undefined {
  switch (level) {
    case 0: return undefined; // goes to the "new" queue
    case 1: return { ...newSrs(now), due: now }; // recognise but cannot write: priority
    case 2: return { ...newSrs(now), due: now, ease: 2.3 };
    case 3: return { ...newSrs(now), due: now + DAY, ivl: 1, ease: 2.4 };
    case 4: return { ...newSrs(now), due: now + 4 * DAY, ivl: 4, reps: 1, ease: 2.5 };
    case 5: return { ...newSrs(now), due: now + 10 * DAY, ivl: 10, reps: 2, ease: 2.6 };
  }
  return undefined;
}

export type Stage = 0 | 1 | 2 | 3 | 4;
export const STAGES = [
  { zh: '未学', pt: 'Novo', en: 'New' },
  { zh: '学习中', pt: 'Aprendendo', en: 'Learning' },
  { zh: '复习中', pt: 'Em revisão', en: 'Reviewing' },
  { zh: '巩固', pt: 'Consolidado', en: 'Consolidated' },
  { zh: '掌握', pt: 'Dominado na escrita', en: 'Mastered (writing)' },
];

/** Writing-mastery stage. Advanced stages need unaided correct recall on distinct days. */
export function stageOf(p: CharProgress | undefined): Stage {
  if (!p || (!p.n && !p.srs)) return 0;
  const days = p.correctDays?.length || 0;
  const s = p.srs;
  const lastOk = (p.log?.length ? p.log[p.log.length - 1].g : 3) >= 3;
  if (!s) return days ? 2 : 1;
  if (days >= 5 && s.ivl >= 21 && (p.ctxOk || 0) >= 1 && lastOk) return 4;
  if (days >= 3 && s.ivl >= 7 && lastOk) return 3;
  if (days >= 1) return 2;
  return 1;
}

/** Recognition is tracked separately: from the diagnosis or any successful exposure. */
export function recognised(p: CharProgress | undefined): boolean {
  if (!p) return false;
  return (p.diag ?? 0) >= 1 || (p.correctDays?.length || 0) > 0;
}

/** Apply one attempt to a character's progress (pure; returns a new object). */
export function applyAttempt(prev: CharProgress | undefined, a: Attempt): CharProgress {
  const p: CharProgress = { ...(prev || {}) };
  const history = p.log || [];
  p.srs = schedule(p.srs, { grade: a.g, mode: a.mode, now: a.t }, history);
  p.n = (p.n || 0) + 1;
  if (a.g <= 2) p.fails = (p.fails || 0) + 1;
  if (a.g >= 3 && !CUED_MODES.includes(a.mode)) {
    const d = dayKey(a.t);
    const days = new Set(p.correctDays || []);
    days.add(d);
    p.correctDays = [...days].slice(-60);
    if (CONTEXT_MODES.includes(a.mode)) p.ctxOk = (p.ctxOk || 0) + 1;
  }
  p.log = [...history, a].slice(-80);
  return p;
}

export function isDue(p: CharProgress | undefined, now: number): boolean {
  return !!p?.srs && p.srs.due <= endOfDay(now);
}

export function endOfDay(now: number): number {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

/** Priority among due cards: overdue ratio + difficulty. */
export function duePriority(p: CharProgress, now: number): number {
  const s = p.srs!;
  const overdue = (now - s.due) / DAY / Math.max(1, s.ivl);
  const diff = (p.fails || 0) / Math.max(1, p.n || 1);
  return overdue + diff * 2 + s.lapses * 0.2;
}
