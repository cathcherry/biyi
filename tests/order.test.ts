import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { spread, conflicts } from '../src/pedagogy/order';
import { buildCustomSession, exposureOf } from '../src/pedagogy/session';
import { applyCurriculum } from '../src/data/curriculum';
import { emptyProgress } from '../src/progress/model';
import type { CharEntry, Sentence, WordEntry } from '../src/data/types';

const load = <T,>(f: string): T => JSON.parse(fs.readFileSync(`public/data/${f}`, 'utf8'));
const chars = load<CharEntry[]>('chars.json');
const words = load<WordEntry[]>('words.json');
const sentences = load<Sentence[]>('sentences.json');
applyCurriculum(chars, words, 'hsk2');
const wordsByForm = new Map<string, WordEntry[]>();
for (const w of words) { if (!wordsByForm.has(w.s)) wordsByForm.set(w.s, []); wordsByForm.get(w.s)!.push(w); }
const lx: any = { chars, words, byChar: new Map(chars.map((c) => [c.c, c])), sentences, wordsByForm, familyByPho: new Map(), texts: [] };

describe('spread', () => {
  it('keeps a shown character away from the next items that ask for it', () => {
    const items = [{ t: '时', s: '时候' }, { t: '候', s: '时候' }, { t: '我', s: '我' }, { t: '你', s: '你' }];
    const out = spread(items, (x) => ({ targets: [x.t], shown: [...x.s] }), 2);
    expect(out.map((x) => x.t)).toEqual(['时', '我', '你', '候']);
  });
  it('is stable when there is no conflict', () => {
    const items = ['一', '二', '三'].map((t) => ({ t }));
    expect(spread(items, (x) => ({ targets: [x.t], shown: [x.t] })).map((x) => x.t)).toEqual(['一', '二', '三']);
  });
});

describe('sessions never reveal an upcoming target', () => {
  it('word pairs from the same words (时候, 环境/处境, 清楚…) are separated', () => {
    const p = emptyProgress();
    const targets = [...'时候环境处清楚情况请问眼睛已经自己'];
    for (let run = 0; run < 20; run++) {
      const s = buildCustomSession(lx, p, targets, 't', 't');
      expect(conflicts(s.items, (x) => exposureOf(lx, x), 3)).toBe(0);
    }
  });
  it('a whole HSK 1 batch has no adjacent give-aways', () => {
    const p = emptyProgress();
    const batch = chars.filter((c) => c.lv === 1).slice(0, 40).map((c) => c.c);
    const s = buildCustomSession(lx, p, batch, 't', 't', 'meaning');
    expect(conflicts(s.items, (x) => exposureOf(lx, x), 6)).toBe(0);
  });
});
