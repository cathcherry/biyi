import { describe, expect, it } from 'vitest';
import { applyAttempt, schedule, seedFromDiagnosis, stageOf, recognised, DAY } from '../src/pedagogy/srs';
import { gradeFromErrors } from '../src/pedagogy/errors';
import type { CharProgress } from '../src/progress/model';

const T0 = new Date('2026-01-01T10:00:00').getTime();

describe('error taxonomy → grade', () => {
  it('takes the worst error', () => {
    expect(gradeFromErrors(['missingStroke', 'swapRadical'])).toBe(1);
    expect(gradeFromErrors(['order'])).toBe(3);
    expect(gradeFromErrors(['easy'])).toBe(4);
    expect(gradeFromErrors([])).toBe(-1);
  });
});

describe('scheduler', () => {
  it('total failure comes back the same day', () => {
    const s = schedule(undefined, { grade: 0, mode: 'meaning', now: T0 });
    expect(s.due - T0).toBeLessThan(DAY / 2);
    expect(s.lapses).toBe(1);
  });
  it('partial errors shrink the interval instead of resetting', () => {
    const s = schedule({ due: T0, ivl: 10, ease: 2.5, reps: 3, lapses: 0, last: T0 - 10 * DAY }, { grade: 2, mode: 'meaning', now: T0 });
    expect(s.ivl).toBe(5);
    expect(s.lapses).toBe(0);
  });
  it('easy recall grows the interval; cued recall grows it less', () => {
    const prev = { due: T0, ivl: 6, ease: 2.5, reps: 2, lapses: 0, last: T0 - 6 * DAY };
    const free = schedule(prev, { grade: 4, mode: 'dictation', now: T0 });
    const cued = schedule(prev, { grade: 4, mode: 'word', now: T0 });
    expect(free.ivl).toBeGreaterThan(prev.ivl);
    expect(cued.ivl).toBeLessThan(free.ivl);
  });
  it('lapses damp growth (individual difficulty)', () => {
    const a = schedule({ due: T0, ivl: 6, ease: 2.5, reps: 2, lapses: 0, last: T0 - 6 * DAY }, { grade: 4, mode: 'meaning', now: T0 });
    const b = schedule({ due: T0, ivl: 6, ease: 2.5, reps: 2, lapses: 4, last: T0 - 6 * DAY }, { grade: 4, mode: 'meaning', now: T0 });
    expect(b.ivl).toBeLessThan(a.ivl);
  });
});

describe('mastery requires distinct sessions', () => {
  it('many correct answers on one day do not reach consolidation', () => {
    let p: CharProgress | undefined;
    for (let i = 0; i < 10; i++) p = applyAttempt(p, { t: T0 + i * 60_000, mode: 'meaning', g: 4 });
    expect(p!.correctDays!.length).toBe(1);
    expect(stageOf(p)).toBe(2);
  });
  it('correct recalls on separate days with context reach mastery', () => {
    let p: CharProgress | undefined;
    let t = T0;
    for (let i = 0; i < 8; i++) {
      p = applyAttempt(p, { t, mode: i % 2 ? 'sentence' : 'dictation', g: 4 });
      t = p.srs!.due + 1000;
    }
    expect(p!.correctDays!.length).toBeGreaterThanOrEqual(5);
    expect(stageOf(p)).toBe(4);
  });
  it('recognition from the diagnosis is not writing mastery', () => {
    const p: CharProgress = { diag: 1, srs: seedFromDiagnosis(1, T0) };
    expect(recognised(p)).toBe(true);
    expect(stageOf(p)).toBe(1);
    const p5: CharProgress = { diag: 5, srs: seedFromDiagnosis(5, T0) };
    expect(stageOf(p5)).toBeLessThan(3);
  });
});
