import { describe, expect, it } from 'vitest';
import { applyVocabAttempt, nextCompetency } from '../src/pedagogy/vocab';
import { mergeItem } from '../src/views/QuickAdd';
import { normalise } from '../src/progress/db';
import { emptyProgress } from '../src/progress/model';
import type { PersonalItem } from '../src/progress/knowledge';

const T0 = new Date('2026-03-01T10:00:00').getTime();
const DAY = 86_400_000;
const base = (): PersonalItem => ({ key: 'w:环境|huánjìng', kind: 'word', form: '环境', added: T0, updated: T0, k: {} });

describe('competency-specific evidence', () => {
  it('understanding a word does not mark it as writable', () => {
    const it = applyVocabAttempt(base(), { t: T0, comp: 'meaning', ex: 'form2meaning', g: 4 });
    expect(it.k.meaning).toBeGreaterThanOrEqual(6);
    expect(it.k.write).toBeUndefined();
  });
  it('assisted recall is capped below independent use', () => {
    const it = applyVocabAttempt(base(), { t: T0, comp: 'recall', ex: 'meaning2word', g: 4, assisted: true });
    expect(it.k.recall).toBe(5);
  });
  it('independent recall propagates to recognition and meaning, not to handwriting', () => {
    const it = applyVocabAttempt(base(), { t: T0, comp: 'recall', ex: 'meaning2word', g: 4 });
    expect(it.k.read).toBeGreaterThanOrEqual(4);
    expect(it.k.meaning).toBeGreaterThanOrEqual(4);
    expect(it.k.write).toBeUndefined();
  });
  it('"retained" requires independent success on distinct days', () => {
    let it = base();
    for (let i = 0; i < 4; i++) it = applyVocabAttempt(it, { t: T0 + i * 60_000, comp: 'recall', ex: 'x', g: 4 });
    expect(it.k.recall).toBe(6);
    let t = T0;
    for (let i = 0; i < 6; i++) { it = applyVocabAttempt(it, { t, comp: 'recall', ex: 'x', g: 4 }); t = it.srs!.recall!.due + 1000; }
    expect(it.k.recall).toBe(7);
  });
  it('a lexical selection error lowers usage, keeps the evidence', () => {
    let it = applyVocabAttempt(base(), { t: T0, comp: 'usage', ex: 'choice', g: 4 });
    it = applyVocabAttempt(it, { t: T0 + DAY, comp: 'usage', ex: 'choice', g: 1, err: 'lexical', chose: '环节' });
    expect(it.k.usage).toBeLessThanOrEqual(3);
    expect(it.log!.length).toBe(2);
    expect(it.log![1].chose).toBe('环节');
  });
  it('the write path targets handwriting directly', () => {
    expect(nextCompetency({ ...base(), k: { meaning: 6 } }, 'write')).toBe('write');
  });
});

describe('personal library', () => {
  it('merging never duplicates and keeps the highest state', () => {
    const p = emptyProgress();
    p.items['w:环境|huánjìng'] = { ...base(), k: { meaning: 6 }, collections: ['原生内容'] };
    const merged = mergeItem(p, { ...base(), k: { meaning: 2, write: 2 }, collections: ['还不会写'] });
    expect(merged.k).toEqual({ meaning: 6, write: 2 });
    expect(merged.collections).toEqual(['原生内容', '还不会写']);
  });
  it('v2 backups migrate to v3 with empty personal collections', () => {
    const p = normalise({ v: 2, chars: { 境: { n: 2 } }, settings: { curriculum: 'hsk3' } });
    expect(p.v).toBe(3);
    expect(p.items).toEqual({});
    expect(p.media).toEqual({});
    expect(p.settings.curriculum).toBe('hsk3');
    expect(p.chars['境']).toEqual({ n: 2 });
  });
});
