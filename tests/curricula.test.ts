import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
// @ts-ignore — plain ESM build helper
import { pyKey, sameReading } from '../scripts/lib/curricula.mjs';
import { applyCurriculum, levelIn } from '../src/data/curriculum';
import { normalise } from '../src/progress/db';
import type { CharEntry, WordEntry } from '../src/data/types';

const load = <T,>(f: string): T => JSON.parse(fs.readFileSync(`public/data/${f}`, 'utf8'));
const words = load<WordEntry[]>('words.json');
const chars = load<CharEntry[]>('chars.json');

describe('reading normalisation', () => {
  it('merges notation differences only', () => {
    expect(sameReading(pyKey('bàba'), pyKey('bà ba'))).toBe(true);
    expect(sameReading(pyKey('búyào'), pyKey('bùyào'))).toBe(true); // 不 sandhi
    expect(sameReading(pyKey('yíxià'), pyKey('yīxià'))).toBe(true); // 一 sandhi
    expect(sameReading(pyKey('mǎ'), pyKey('mă'))).toBe(true); // breve vs caron
    expect(sameReading(pyKey('hǎo'), pyKey('hào'))).toBe(false); // real homographs stay distinct
    expect(sameReading(pyKey('cháng'), pyKey('zhǎng'))).toBe(false);
  });
});

describe('unified lexicon', () => {
  it('has unique stable ids', () => {
    const ids = new Set(words.map((w) => w.id));
    expect(ids.size).toBe(words.length);
  });
  it('is the union, not the sum, of the curricula', () => {
    const rows = 5001 + 11092 + 11000;
    expect(words.length).toBeLessThan(rows / 2);
    expect(words.filter((w) => w.m.hsk2 !== undefined).length).toBe(4996);
  });
  it('preserves homographs with different readings', () => {
    const hao = words.filter((w) => w.s === '好');
    expect(new Set(hao.map((w) => w.py)).size).toBeGreaterThanOrEqual(2);
  });
  it('keeps official character lists separate from derived levels', () => {
    const official = chars.filter((c) => c.cm?.hsk3?.c !== undefined).length;
    const handwriting = chars.filter((c) => c.cm?.hsk3?.h !== undefined).length;
    expect(official).toBe(3000);
    expect(handwriting).toBe(1200);
    // 1685 HSK 2.0 characters in levels 1–5 are unchanged by the expansion
    expect(chars.filter((c) => (c.cm?.hsk2?.w ?? 99) <= 5).length).toBe(1685);
  });
});

describe('curriculum modes', () => {
  it('switching mode only changes levels, never the records', () => {
    const cs = structuredClone(chars.slice(0, 400));
    const ws = structuredClone(words.slice(0, 400));
    applyCurriculum(cs, ws, 'hsk3');
    const l3 = cs.map((c) => c.lv);
    applyCurriculum(cs, ws, 'hsk2');
    applyCurriculum(cs, ws, 'hsk3');
    expect(cs.map((c) => c.lv)).toEqual(l3);
    expect(cs.length).toBe(400);
  });
  it('uses the official 汉字表 level for HSK 3.0 when present', () => {
    const e = chars.find((c) => c.cm?.hsk3?.c !== undefined && c.cm.hsk3.w !== undefined)!;
    expect(levelIn(e, 'hsk3')).toBe(e.cm!.hsk3!.c);
  });
});

describe('progress migration', () => {
  it('migrates v1 backups without touching character records', () => {
    const v1 = { v: 1, chars: { 清: { n: 3, fails: 1, correctDays: ['2026-01-01'] } }, settings: { lang: 'pt', levels: [1, 2] } };
    const p = normalise(v1);
    expect(p.v).toBe(2);
    expect(p.settings.curriculum).toBe('hsk2');
    expect(p.chars['清']).toEqual(v1.chars['清']);
    expect(p.settings.levels).toEqual([1, 2]);
  });
  it('rejects unknown formats', () => {
    expect(() => normalise({ v: 9, chars: {} })).toThrow();
  });
});

describe('build idempotency', () => {
  it('rebuilding produces identical lexical data', () => {
    const before = fs.readFileSync('public/data/words.json', 'utf8');
    const beforeChars = fs.readFileSync('public/data/chars.json', 'utf8');
    execFileSync('node', ['scripts/build-data.mjs'], { stdio: 'ignore' });
    expect(fs.readFileSync('public/data/words.json', 'utf8')).toBe(before);
    expect(fs.readFileSync('public/data/chars.json', 'utf8')).toBe(beforeChars);
  }, 120_000);
});
