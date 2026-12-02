// Curricula ingestion and the unified (deduplicated) vocabulary.
//
// Curricula (kept separate — numerically equal levels are NOT assumed equivalent):
//   hsk2   HSK 2.0, 2012 official lists (levels 1–6)            data-src/hsk2012_L*.txt
//   hsk3   HSK 3.0 standard GF0025-2021 (levels 1–6, 7 = 7–9)   data-src/curricula/hsk30-2021-*.txt
//          incl. the official character list (汉字表) and the handwriting list (手写字表)
//   hsk3x  "New HSK" lists distributed by MandarinBean (300/200/500/1000/1600/1800/5600 words);
//          edition not stated in the PDFs — kept apart from the 2021 standard
//
// Lexical identity = written form + normalised pinyin. The same form with a different
// reading (好 hǎo / hào) is a different lexical entry; different spacing/neutral-tone
// notation of the same reading is merged. Source rows are counted separately from entries.

import fs from 'node:fs';
import path from 'node:path';

export const CURRICULA = [
  {
    id: 'hsk2', name: 'HSK 2.0', edition: '2012 (Hanban/汉办 official vocabulary)', levels: [1, 2, 3, 4, 5, 6],
    levelNames: { 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6' },
    source: 'hskhsk.com "HSK Official With Definitions 2012"; cross-checked against MandarinBean HSK 1–6 PDFs',
    hasCharList: false, hasHandwriting: false,
  },
  {
    id: 'hsk3', name: 'HSK 3.0 · 标准 2021', edition: 'GF0025-2021 国际中文教育中文水平等级标准 (padrão oficial)', levels: [1, 2, 3, 4, 5, 6, 7],
    levelNames: { 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7–9' },
    source: 'Official 2021 standard, OCR by Pleco (github.com/elkmovie/hsk30, MIT; "not extensively proofread")',
    hasCharList: true, hasHandwriting: true,
  },
  {
    id: 'hsk3x', name: 'HSK 3.0 · 考试词表', edition: 'New HSK exam word lists as distributed by MandarinBean: 11 000 words in 300/200/500/1000/1600/1800/5600 (differs from the 2021 standard)', levels: [1, 2, 3, 4, 5, 6, 7],
    levelNames: { 1: '1', 2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7–9' },
    source: 'MandarinBean "New HSK Vocabulary" PDFs supplied by the user (words, pinyin, part of speech)',
    hasCharList: false, hasHandwriting: false,
  },
];

const HAN = /\p{Script=Han}/u;
const annotation = /（[^）]*）|\([^)]*\)/g;

/** Normalised pinyin key: NFC, lower case, no spaces/apostrophes/hyphens, breve → caron. */
export function pyKey(py) {
  return (py || '')
    .replace(/ă/g, 'ǎ').replace(/ĕ/g, 'ě').replace(/ĭ/g, 'ǐ').replace(/ŏ/g, 'ǒ').replace(/ŭ/g, 'ǔ')
    .normalize('NFC').toLowerCase().replace(/[\s'’·\-‧]/g, '');
}
const toneless = (k) => k.normalize('NFD').replace(/[̀-ͯ]/g, '');
const FINALS = 'iang|iong|uang|ueng|ang|eng|ing|ong|uai|iao|ian|uan|van|ai|ei|ao|ou|an|en|in|un|vn|ia|ie|iu|ua|uo|ui|ve|er|a|o|e|i|u|v';
const SYL = new RegExp(`^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?(${FINALS})(r(?![aeiouv]))?`);
/** Split a compact tone-marked key into [{s: toneless syllable, t: tone 1-5}]. Returns null if it fails. */
export function syllables(key) {
  const nfd = key.normalize('NFD');
  let plain = '';
  const tones = [];
  for (const ch of nfd) {
    const mark = { '̄': 1, '́': 2, '̌': 3, '̀': 4 }[ch];
    if (mark) tones[plain.length - 1] = mark;
    else if (ch === '̈') { plain = plain.slice(0, -1) + 'v'; }
    else plain += ch;
  }
  const out = [];
  let i = 0;
  while (i < plain.length) {
    // try longest match first, but avoid stealing the initial of the next syllable (xian / xi'an is ambiguous anyway)
    let m = plain.slice(i).match(SYL);
    if (!m) return null;
    let len = m[0].length;
    const next = plain.slice(i + len);
    if (/^[aeiouv]/.test(next) && /n$|ng$/.test(m[0])) { len -= m[0].endsWith('ng') ? 1 : 1; }
    let t = 5;
    for (let k = i; k < i + len; k++) if (tones[k]) t = tones[k];
    out.push({ s: plain.slice(i, i + len), t });
    i += len;
  }
  return out;
}
/**
 * Same reading, modulo notation: neutral tone written or not, and the tone sandhi of 一 / 不
 * (yí/yì, bú) which some lists write and others do not.
 */
export function sameReading(a, b) {
  if (a === b) return true;
  if (toneless(a) !== toneless(b)) return false;
  const sa = syllables(a), sb = syllables(b);
  if (!sa || !sb || sa.length !== sb.length) return false;
  return sa.every((x, i) => x.s === sb[i].s && (x.t === sb[i].t || x.t === 5 || sb[i].t === 5 || x.s === 'yi' || x.s === 'bu'));
}
const sameReadingModuloNeutral = sameReading;

function readLines(p) {
  return fs.readFileSync(p, 'utf8').replace(/^﻿/, '').split(/\r?\n/);
}

export function buildLexicon({ SRC, cedictWord, isHan }) {
  const words = []; // {id, s, t, py, en, pos, m:{cur:lv}, flags:[]}
  const byForm = new Map(); // form -> [idx]
  const report = { sourceRows: {}, merged: 0, ambiguous: [], pinyinFromCedict: [], pinyinComposed: [], unmatched: [], variants: [] };

  function find(form, py) {
    const k = pyKey(py);
    for (const i of byForm.get(form) || []) {
      if (sameReadingModuloNeutral(pyKey(words[i].py), k)) return i;
    }
    return -1;
  }
  function add(form, py, data) {
    let i = find(form, py);
    if (i >= 0) { report.merged++; return i; }
    i = words.length;
    words.push({ id: form + '|' + pyKey(py), s: form, py, m: {}, ...data });
    if (!byForm.has(form)) byForm.set(form, []);
    byForm.get(form).push(i);
    return i;
  }
  const member = (i, cur, lv) => {
    const w = words[i];
    if (w.m[cur] === undefined || w.m[cur] > lv) w.m[cur] = lv;
  };
  const cedictGloss = (form, py) => {
    const list = cedictWord.get(form) || [];
    const k = pyKey(py);
    const hit = list.find((e) => sameReadingModuloNeutral(pyKey(e.py), k)) || null;
    return hit ? hit.d.join('; ') : '';
  };

  // ---- HSK 2.0 (2012) ----
  report.sourceRows.hsk2 = 0;
  for (let lv = 1; lv <= 6; lv++) {
    for (const line of readLines(path.join(SRC, `hsk2012_L${lv}.txt`))) {
      const p = line.split('\t');
      if (p.length < 5 || !p[0]) continue;
      report.sourceRows.hsk2++;
      const [s, t, , py, en] = p.map((x) => x.trim());
      const i = add(s, py, { t, en, src: ['hsk2'] });
      member(i, 'hsk2', lv);
    }
  }

  // ---- New HSK (MandarinBean) ----
  const mbPath = path.join(SRC, 'curricula', 'mb-new.json');
  report.sourceRows.hsk3x = 0;
  if (fs.existsSync(mbPath)) {
    for (const r of JSON.parse(fs.readFileSync(mbPath, 'utf8'))) {
      report.sourceRows.hsk3x++;
      const raw = r.word;
      // strip annotations, homograph indices (花2) and stray POS text glued by the PDF layout (劳verb)
      const form = raw.replace(annotation, '').replace(/[a-zA-Z]+$/, '').replace(/[¹²³⁴0-9]+$/u, '').trim();
      const i = add(form, r.pinyin, { en: '', src: [] });
      const w = words[i];
      if (!w.src.includes('hsk3x')) w.src.push('hsk3x');
      if (r.pos && !w.pos) w.pos = r.pos;
      if (raw !== form) w.note = (w.note ? w.note + ' ' : '') + raw.slice(form.length).trim();
      member(i, 'hsk3x', r.level);
    }
  }

  // ---- HSK 3.0 (2021 standard) words: no pinyin in the source ----
  const LV = { 一级: 1, 二级: 2, 三级: 3, 四级: 4, 五级: 5, 六级: 6, 七一九级: 7 };
  report.sourceRows.hsk3 = 0;
  let lv = 0;
  for (const raw of readLines(path.join(SRC, 'curricula', 'hsk30-2021-wordlist.txt'))) {
    const l = raw.trim();
    if (!l || l.startsWith('#')) continue;
    const head = l.match(/^(\S+)词汇表$/);
    if (head) { lv = LV[head[1]]; continue; }
    const m = l.match(/^\d+\s+(.+)$/);
    if (!m) continue;
    report.sourceRows.hsk3++;
    const entry = m[1].trim();
    const note = (entry.match(annotation) || []).join('');
    // homograph indices (称¹, 花2) and construction ellipses (…极了) are notation, not part of the form
    const forms = entry.replace(annotation, '').split('｜').map((x) => x.replace(/[¹²³⁴0-9]+$/u, '').trim()).filter(Boolean);
    forms.forEach((form, fi) => {
      if (fi > 0) report.variants.push(forms.join('｜'));
      const cands = byForm.get(form) || [];
      let i;
      if (cands.length === 1) i = cands[0];
      else if (cands.length > 1) {
        // prefer the reading the MandarinBean list gives at the same level, else the first
        i = cands.find((k) => words[k].m.hsk3x === lv) ?? cands.find((k) => words[k].m.hsk3x !== undefined) ?? cands[0];
        report.ambiguous.push(`${form}${note} → ${words[i].py} (of ${cands.map((k) => words[k].py).join('/')})`);
      } else {
        const ced = cedictWord.get(form) || [];
        const readings = [...new Set(ced.map((e) => e.py))];
        if (ced.length) {
          i = add(form, ced[0].py, { t: ced[0].t, en: ced[0].d.join('; '), src: [], flags: ['py:cedict'] });
          if (readings.length > 1) report.ambiguous.push(`${form} → ${ced[0].py} (CC-CEDICT readings: ${readings.join('/')})`);
          report.pinyinFromCedict.push(form);
        } else {
          // compositional phrases (车上, 不太): compose only when every character has a single reading
          const per = [...form].map((ch) => [...new Set((cedictWord.get(ch) || []).map((e) => e.py))]);
          if ([...form].every(isHan) && per.every((r) => r.length === 1)) {
            i = add(form, per.map((r) => r[0]).join(''), { en: '', src: [], flags: ['py:composed'] });
            report.pinyinComposed.push(form);
          } else {
            i = add(form, '', { en: '', src: [], flags: ['py:missing'] });
            report.unmatched.push(form);
          }
        }
      }
      const w = words[i];
      if (!w.src.includes('hsk3')) w.src.push('hsk3');
      if (note && !(w.note || '').includes(note)) w.note = ((w.note || '') + ' ' + note).trim();
      member(i, 'hsk3', lv);
    });
  }

  // English gloss + traditional form from CC-CEDICT where the curriculum gave none
  for (const w of words) {
    if (!w.en) {
      w.en = cedictGloss(w.s, w.py);
      if (w.en) (w.flags ||= []).push('en:cedict');
      else {
        // reading not found exactly (e.g. shéi vs shuí): fall back to the CC-CEDICT entries of the form, flagged
        const list = cedictWord.get(w.s) || [];
        if (list.length) { w.en = list.map((e) => `${e.py}: ${e.d.slice(0, 2).join('; ')}`).slice(0, 2).join(' | '); (w.flags ||= []).push('en:cedict-approx'); }
      }
    }
    if (!w.t) {
      const ced = (cedictWord.get(w.s) || []).find((e) => sameReadingModuloNeutral(pyKey(e.py), pyKey(w.py)));
      if (ced) w.t = ced.t;
    }
  }

  // ---- characters: derived from words + official lists ----
  const charMemberships = new Map(); // char -> {hsk2:{w}, hsk3:{w,c,h}, hsk3x:{w}}
  const cm = (ch) => { if (!charMemberships.has(ch)) charMemberships.set(ch, {}); return charMemberships.get(ch); };
  const charWords = new Map();
  words.forEach((w, i) => {
    for (const ch of new Set(w.s)) {
      if (!isHan(ch)) continue;
      if (!charWords.has(ch)) charWords.set(ch, []);
      charWords.get(ch).push(i);
      for (const [cur, l] of Object.entries(w.m)) {
        const rec = (cm(ch)[cur] ||= {});
        if (rec.w === undefined || rec.w > l) rec.w = l;
      }
    }
  });
  const HW = { 初等手写字表: 3, 中等手写字表: 6, 高等手写字表: 7 };
  let table = null; let tl = 0;
  report.sourceRows.hsk3chars = 0; report.sourceRows.hsk3handwriting = 0;
  for (const raw of readLines(path.join(SRC, 'curricula', 'hsk30-2021-charlist.txt'))) {
    const l = raw.trim();
    if (!l || l.startsWith('#')) continue;
    if (/汉字表$/.test(l)) { table = 'c'; tl = LV[l.replace('汉字表', '')]; continue; }
    if (/手写字表$/.test(l)) { table = 'h'; tl = HW[l]; continue; }
    const m = l.match(/^\d+\s+(\S)/u);
    if (!m || !table) continue;
    const ch = m[1];
    if (!HAN.test(ch)) continue;
    const rec = (cm(ch).hsk3 ||= {});
    if (table === 'c') { report.sourceRows.hsk3chars++; if (rec.c === undefined || rec.c > tl) rec.c = tl; }
    else { report.sourceRows.hsk3handwriting++; if (rec.h === undefined || rec.h > tl) rec.h = tl; }
    if (!charWords.has(ch)) charWords.set(ch, []);
  }

  const charOrder = [...charMemberships.keys()].sort((a, b) => {
    const la = Math.min(levelFor(charMemberships.get(a), 'hsk2'), levelFor(charMemberships.get(a), 'hsk3') + 0.5);
    const lb = Math.min(levelFor(charMemberships.get(b), 'hsk2'), levelFor(charMemberships.get(b), 'hsk3') + 0.5);
    return la - lb || (charWords.get(b)?.length || 0) - (charWords.get(a)?.length || 0);
  });

  // ---- statistics ----
  const stats = {};
  for (const c of CURRICULA) {
    const perLevel = {};
    for (const w of words) if (w.m[c.id] !== undefined) perLevel[w.m[c.id]] = (perLevel[w.m[c.id]] || 0) + 1;
    const charsPer = {};
    for (const [, r] of charMemberships) {
      const l = levelFor(r, c.id);
      if (l < 90) charsPer[l] = (charsPer[l] || 0) + 1;
    }
    stats[c.id] = {
      sourceRows: report.sourceRows[c.id],
      lexicalEntries: words.filter((w) => w.m[c.id] !== undefined).length,
      writtenForms: new Set(words.filter((w) => w.m[c.id] !== undefined).map((w) => w.s)).size,
      entriesPerLevel: perLevel,
      charsPerLevel: charsPer,
    };
  }
  const inBoth = words.filter((w) => w.m.hsk2 !== undefined && w.m.hsk3 !== undefined).length;
  report.union = {
    lexicalEntries: words.length,
    writtenForms: byForm.size,
    hsk2_and_hsk3: inBoth,
    hsk2_only: words.filter((w) => w.m.hsk2 !== undefined && w.m.hsk3 === undefined).length,
    hsk3_only: words.filter((w) => w.m.hsk3 !== undefined && w.m.hsk2 === undefined).length,
    hsk3x_not_in_hsk3: words.filter((w) => w.m.hsk3x !== undefined && w.m.hsk3 === undefined).length,
    hsk3_not_in_hsk3x: words.filter((w) => w.m.hsk3 !== undefined && w.m.hsk3x === undefined).length,
    characters: charMemberships.size,
  };
  const curricula = CURRICULA.map((c) => ({ ...c, stats: stats[c.id] }));
  return { words, curricula, charMemberships, charWords, charOrder, lexReport: report };
}

/**
 * Level of a character in a curriculum. For HSK 3.0 the official character list (汉字表)
 * takes precedence over the level derived from vocabulary. 99 = not in the curriculum.
 */
export function levelFor(rec, cur) {
  if (!rec) return 99;
  const r = rec[cur];
  if (!r) return 99;
  if (r.c !== undefined) return r.c;
  if (r.w !== undefined) return r.w;
  return 99;
}
