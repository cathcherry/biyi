// Validates the generated data against the raw HSK lists.
//   node scripts/validate.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data', f), 'utf8'));
const isHan = (c) => /\p{Script=Han}/u.test(c);
const chars = load('chars.json');
const by = new Map(chars.map((c) => [c.c, c]));
let errors = 0;
const fail = (m) => { errors++; console.log('✗', m); };

const expected = new Map();
for (let lv = 1; lv <= 6; lv++) {
  const txt = fs.readFileSync(path.join(ROOT, `data-src/hsk2012_L${lv}.txt`), 'utf8').replace(/^﻿/, '');
  for (const line of txt.split(/\r?\n/)) {
    const w = line.split('\t')[0];
    if (!w) continue;
    for (const c of w) if (isHan(c) && !expected.has(c)) expected.set(c, lv);
  }
}
const exp15 = [...expected].filter(([, l]) => l <= 5).map(([c]) => c);
console.log(`HSK 1–5 unique characters in source lists: ${exp15.length}`);
console.log(`HSK 1–6 unique characters in source lists: ${expected.size}`);
for (const [c, lv] of expected) {
  const e = by.get(c);
  if (!e) { fail(`missing ${c}`); continue; }
  if (e.cm?.hsk2?.w !== lv) fail(`HSK 2.0 level mismatch ${c}: ${e.cm?.hsk2?.w} vs ${lv}`);
  if (!e.py?.length) fail(`no pinyin ${c}`);
  if (!e.en) fail(`no English ${c}`);
  if (!e.pt) fail(`no Portuguese ${c}`);
  if (!e.sc) fail(`no stroke count ${c}`);
  if (!fs.existsSync(path.join(ROOT, 'public/strokes', c + '.json'))) fail(`no stroke file ${c}`);
  if (!e.w.length) fail(`no words ${c}`);
}
const hsk2InData = chars.filter((e) => e.cm?.hsk2).length;
if (hsk2InData !== expected.size) fail(`HSK 2.0 characters in data: ${hsk2InData}, expected ${expected.size}`);
const official = chars.filter((e) => e.cm?.hsk3?.c !== undefined).length;
const hw = chars.filter((e) => e.cm?.hsk3?.h !== undefined).length;
console.log(`HSK 3.0 (2021) official characters: ${official} (expected 3000), handwriting list: ${hw} (expected 1200); total characters ${chars.length}`);
if (official !== 3000) fail('HSK 3.0 official character count');
if (hw !== 1200) fail('HSK 3.0 handwriting count');
for (const e of chars) if (e.cm?.hsk3 && !e.sc && e.c !== '〇') fail(`no stroke data ${e.c}`);
const sents = load('sentences.json');
const words = new Set(load('words.json').map((w) => w.s));
for (const s of sents) {
  if (!s.zh.includes(s.target)) fail(`sentence target missing ${s.id}`);
  if (!words.has(s.target)) fail(`sentence target not an HSK word: ${s.target}`);
}
const texts = load('texts.json');
for (const t of texts) for (const s of t.sentences) if (!s.zh || !s.py || !s.pt) fail(`text ${t.id} incomplete sentence`);
console.log(`sentences: ${sents.length}, texts: ${texts.length}, families: ${load('families.json').length}`);
console.log(errors ? `${errors} problem(s)` : 'OK — HSK 2.0 characters complete (pinyin, EN/PT, strokes, words); HSK 3.0 official and handwriting lists complete.');
process.exit(errors ? 1 : 0);
