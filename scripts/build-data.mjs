// Build script: turns the raw linguistic sources in data-src/ and the authored
// content in content/ into the structured JSON files the app loads (public/data)
// plus per-character stroke files (public/strokes).
//
//   node scripts/build-data.mjs
//
// Sources (see DATA_SOURCES.md for licences):
//   data-src/hsk2012_L1..6.txt   official HSK 2.0 (2012) vocabulary lists
//   data-src/dictionary.txt      Make Me a Hanzi: decomposition, radical, etymology
//   data-src/cedict_ts.u8        CC-CEDICT: readings, traditional forms, definitions
//   node_modules/hanzi-writer-data  stroke paths (derived from Make Me a Hanzi)
//   content/*.json               authored content (texts, sentences, PT glosses, notes)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLexicon, levelFor } from './lib/curricula.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'data-src');
const CONTENT = path.join(ROOT, 'content');
const OUT = path.join(ROOT, 'public', 'data');
const STROKES_OUT = path.join(ROOT, 'public', 'strokes');
const HWD = path.join(ROOT, 'node_modules', 'hanzi-writer-data');

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(STROKES_OUT, { recursive: true });

const isHan = (ch) => /\p{Script=Han}/u.test(ch);
const readJSON = (p, fallback) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : fallback);

// ---------- pinyin helpers ----------
const TONE_MARKS = {
  a: 'āáǎàa', e: 'ēéěèe', i: 'īíǐìi', o: 'ōóǒòo', u: 'ūúǔùu', ü: 'ǖǘǚǜü',
};
export function numToMark(syl) {
  let m = syl.match(/^([a-zü:v]+)([1-5])$/i);
  if (!m) return syl.replace(/u:/g, 'ü').replace(/v/g, 'ü');
  let [, body, tone] = m;
  body = body.replace(/u:|v/gi, 'ü');
  const t = Number(tone) - 1;
  const lower = body.toLowerCase();
  let idx = -1;
  if (lower.includes('a')) idx = lower.indexOf('a');
  else if (lower.includes('e')) idx = lower.indexOf('e');
  else if (lower.includes('ou')) idx = lower.indexOf('o');
  else {
    for (let i = lower.length - 1; i >= 0; i--) if ('aeiouü'.includes(lower[i])) { idx = i; break; }
  }
  if (idx < 0) return body;
  const v = lower[idx];
  let rep = TONE_MARKS[v][t];
  if (body[idx] !== lower[idx]) rep = rep.toUpperCase();
  return body.slice(0, idx) + rep + body.slice(idx + 1);
}
const stripTone = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ü/g, 'v').toLowerCase();

// ---------- 2. Make Me a Hanzi ----------
const mmah = new Map();
for (const line of fs.readFileSync(path.join(SRC, 'dictionary.txt'), 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const j = JSON.parse(line);
  mmah.set(j.character, j);
}

// IDS parsing
const IDS_ARITY = { '⿰': 2, '⿱': 2, '⿲': 3, '⿳': 3, '⿴': 2, '⿵': 2, '⿶': 2, '⿷': 2, '⿸': 2, '⿹': 2, '⿺': 2, '⿻': 2 };
function parseIDS(str) {
  const chars = [...(str || '')];
  let pos = 0;
  function node() {
    const c = chars[pos++];
    if (c === undefined) return null;
    if (IDS_ARITY[c]) {
      const kids = [];
      for (let k = 0; k < IDS_ARITY[c]; k++) kids.push(node());
      return { op: c, kids };
    }
    return { leaf: c };
  }
  return node();
}
const nodeToString = (n) => (!n ? '' : n.leaf ? n.leaf : n.op + n.kids.map(nodeToString).join(''));
function leaves(n, acc = []) {
  if (!n) return acc;
  if (n.leaf) { if (n.leaf !== '？') acc.push(n.leaf); } else n.kids.forEach((k) => leaves(k, acc));
  return acc;
}
const STRUCT = {
  '⿰': 'lr', '⿲': 'lmr', '⿱': 'tb', '⿳': 'tmb', '⿴': 'enc',
  '⿵': 'semi', '⿶': 'semi', '⿷': 'semi', '⿸': 'semi', '⿹': 'semi', '⿺': 'semi', '⿻': 'overlay',
};
const SEMI_DETAIL = { '⿵': 'top-open-bottom', '⿶': 'bottom-open-top', '⿷': 'right-open', '⿸': 'top-left', '⿹': 'top-right', '⿺': 'bottom-left' };

const cleanComp = (s) => (s ? s.replace(/\s+/g, '') : s);

function etymology(j) {
  const e = j?.etymology;
  if (!e) return null;
  const out = { type: e.type };
  if (e.semantic) out.sem = cleanComp(e.semantic);
  if (e.phonetic) out.pho = cleanComp(e.phonetic);
  if (e.hint) out.hint = e.hint.replace(/\u00a0/g, ' ');
  // Make Me a Hanzi sometimes records the sound component only in the hint
  // ("包 also provides the pronunciation"). Use it, since it is stated in the data.
  if (!out.pho && e.hint) {
    const m = e.hint.replace(/\u00a0/g, ' ').match(/(\p{Script=Han})\s+(?:also\s+)?provides the pronunciation/u);
    if (m) { out.pho = m[1]; out.phoFromHint = true; }
  }
  return out;
}

// recursive component closure
const allCompsCache = new Map();
function allComponents(ch, depth = 0) {
  if (allCompsCache.has(ch)) return allCompsCache.get(ch);
  const set = new Set();
  const j = mmah.get(ch);
  if (j && depth < 8) {
    for (const leaf of leaves(parseIDS(j.decomposition))) {
      if (leaf === ch) continue;
      set.add(leaf);
      for (const sub of allComponents(leaf, depth + 1)) set.add(sub);
    }
  }
  allCompsCache.set(ch, set);
  return set;
}

// ---------- 3. CC-CEDICT ----------
const cedictChar = new Map(); // simp single char -> [{t, py, d}]
const cedictLite = {}; // simp word (2-6 chars) -> [py, short def]
const cedictWord = new Map(); // simp word -> [{t, py, d}] (all readings, for curriculum matching)
const cedictLine = /^(\S+) (\S+) \[([^\]]+)\] \/(.+)\/$/;
for (const line of fs.readFileSync(path.join(SRC, 'cedict_ts.u8'), 'utf8').split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue;
  const m = line.match(cedictLine);
  if (!m) continue;
  const [, trad, simp, pyNum, defs] = m;
  const py = pyNum.split(' ').map(numToMark).join(' ');
  const defList = defs.split('/').filter((d) => d && !/^(old variant|variant|see also|Taiwan pr\.)/i.test(d));
  if (defList.length && !defList.every((d) => /^surname /i.test(d))) {
    // proper nouns (春节 Chūn jié, 英语 Yīng yǔ) are capitalised in CC-CEDICT; keep them, lower-cased, after common entries
    if (!cedictWord.has(simp)) cedictWord.set(simp, []);
    const rec = { t: trad, py: py.replace(/ /g, '').toLowerCase(), d: defList.slice(0, 4), proper: /^[A-Z]/.test(pyNum) };
    const list = cedictWord.get(simp);
    if (rec.proper) list.push(rec); else list.splice(list.findIndex((x) => x.proper) === -1 ? list.length : list.findIndex((x) => x.proper), 0, rec);
  }
  if ([...simp].length === 1) {
    if (!cedictChar.has(simp)) cedictChar.set(simp, []);
    if (/^[a-zü:]+[1-5]$/.test(pyNum) && defList.length) // skip surname-only capitalised readings separately
      cedictChar.get(simp).push({ t: trad, py, d: defList.slice(0, 5) });
    else if (/^[A-Z]/.test(pyNum) && defList.length)
      cedictChar.get(simp).push({ t: trad, py, d: defList.slice(0, 3), proper: true });
  } else if ([...simp].length <= 6 && [...simp].every(isHan)) {
    if (!cedictLite[simp] && defList.length && !/^[A-Z]/.test(pyNum)) cedictLite[simp] = [py.replace(/ /g, ''), defList[0].slice(0, 60)];
  }
}

// ---------- 1. curricula & unified lexicon ----------
// (see scripts/lib/curricula.mjs)
const { words, curricula, charMemberships, charWords, charOrder, lexReport } = buildLexicon({ SRC, cedictWord, isHan });

// ---------- 1b. frequency (jieba dict.txt.big, MIT) ----------
// Counts from jieba's segmentation dictionary (news/web corpora). Used only for ranking and
// "useful words" suggestions, always labelled as approximate.
const jiebaFreq = new Map();
const charFreq = new Map();
{
  const p = path.join(SRC, 'jieba-dict.txt.big');
  if (fs.existsSync(p)) {
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      const [w, f] = line.split(' ');
      const n = Number(f);
      if (!w || !n || !cedictWord.has(w) || cedictWord.get(w).every((e) => e.proper)) continue; // simplified, non-proper-noun forms attested in CC-CEDICT only
      if (!jiebaFreq.has(w) || jiebaFreq.get(w) < n) jiebaFreq.set(w, n);
    }
    for (const [w, n] of jiebaFreq) for (const ch of new Set(w)) if (isHan(ch)) charFreq.set(ch, (charFreq.get(ch) || 0) + n);
  }
}
for (const w of words) { const f = jiebaFreq.get(w.s); if (f) w.fq = f; }

// ---------- 4. authored content ----------
const ptGloss = {};
const ptDir = path.join(CONTENT, 'pt');
if (fs.existsSync(ptDir)) {
  for (const f of fs.readdirSync(ptDir).filter((f) => f.endsWith('.json')).sort()) {
    Object.assign(ptGloss, readJSON(path.join(ptDir, f), {}));
  }
}
const radicalNotes = readJSON(path.join(CONTENT, 'radicals.json'), {});
const confusables = readJSON(path.join(CONTENT, 'confusables.json'), { groups: [], componentPairs: [] });
const texts = readJSON(path.join(CONTENT, 'texts.json'), []);
const sentences = [
  ...readJSON(path.join(CONTENT, 'sentences-a.json'), []),
  ...readJSON(path.join(CONTENT, 'sentences-b.json'), []),
];

// ---------- 5. strokes ----------
function strokeData(ch) {
  const p = path.join(HWD, ch + '.json');
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
}

// ---------- 6. characters ----------
// order: lowest level (HSK 2.0 first, then HSK 3.0), then number of curriculum words using the char
const hskChars = charOrder;
const wLevel = (w) => Math.min(99, ...Object.values(w.m));

const chars = [];
const strokeFilesNeeded = new Set();
const problems = [];
for (const c of hskChars) {
  const j = mmah.get(c);
  const tree = parseIDS(j?.decomposition);
  const comps = tree && tree.op ? tree.kids.map(nodeToString) : [];
  const stroke = strokeData(c);
  if (!j) problems.push(`no decomposition data: ${c}`);
  if (!stroke) problems.push(`no stroke data: ${c}`);
  if (stroke) strokeFilesNeeded.add(c);

  // component index of each stroke (top level), from Make Me a Hanzi "matches"
  let strokeComp = null;
  if (j?.matches && stroke && j.matches.length === stroke.strokes.length && tree?.op) {
    strokeComp = j.matches.map((m) => (Array.isArray(m) && m.length ? m[0] : -1));
  }

  const ced = cedictChar.get(c) || [];
  const readings = [];
  for (const e of ced) if (!e.proper && !readings.includes(e.py)) readings.push(e.py);
  for (const py of j?.pinyin || []) if (!readings.includes(py)) readings.push(py);
  // primary reading: the one used in the char's HSK words when determinable
  const trads = new Set();
  for (const e of ced) if (!e.proper) trads.add(e.t);
  const hskSingle = words.find((w) => w.s === c);
  if (hskSingle) trads.add(hskSingle.t);
  // keep the list only when at least one traditional form differs from the simplified one
  const tradList = [...trads].some((t) => t && t !== c) ? [...trads].filter(Boolean) : [];

  const ety = etymology(j);
  const wordIdx = (charWords.get(c) || []).slice().sort((a, b) => wLevel(words[a]) - wLevel(words[b]) || [...words[a].s].length - [...words[b].s].length);
  const useful = wordIdx.filter((i) => [...words[i].s].length === 2).slice(0, 4);

  const struct = !tree || !tree.op ? 'single' : STRUCT[tree.op];
  const entry = {
    c,
    lv: levelFor(charMemberships.get(c), 'hsk2'), // default view; the app recomputes per curriculum mode
    cm: charMemberships.get(c),
    t: tradList.length ? tradList : undefined,
    py: readings,
    en: j?.definition || ced.filter((e) => !e.proper)[0]?.d.join('; ') || '',
    pt: ptGloss[c] || undefined,
    ced: ced.filter((e) => !e.proper).map((e) => ({ py: e.py, d: e.d })),
    rad: j?.radical,
    ids: j?.decomposition && j.decomposition !== '？' ? j.decomposition : undefined,
    op: tree?.op,
    struct,
    semi: tree?.op ? SEMI_DETAIL[tree.op] : undefined,
    comps,
    all: [...allComponents(c)],
    ety: ety || undefined,
    sc: stroke ? stroke.strokes.length : undefined,
    smap: strokeComp || undefined,
    w: wordIdx,
    uw: useful,
    fq: charFreq.get(c) || undefined,
  };
  chars.push(entry);
}
const charIndex = new Map(chars.map((e, i) => [e.c, i]));

// ---------- 7. phonetic families ----------
const famMap = new Map();
for (const e of chars) {
  const pho = e.ety?.pho;
  if (!pho || [...pho].length !== 1) continue;
  if (!famMap.has(pho)) famMap.set(pho, new Set());
  famMap.get(pho).add(e.c);
}
const families = [];
for (const [pho, set] of famMap) {
  const members = [...set];
  if (charIndex.has(pho)) members.unshift(pho);
  const uniq = [...new Set(members)];
  if (uniq.length < 2) continue;
  const head = mmah.get(pho);
  const headPy = charIndex.has(pho) ? chars[charIndex.get(pho)].py : head?.pinyin || [];
  const headSyl = headPy.map(stripTone).map((s) => s.replace(/[1-5]/g, ''));
  const mem = uniq.map((c) => {
    const e = chars[charIndex.get(c)];
    const syl = e.py.map(stripTone);
    let rel = 'diff';
    if (c === pho) rel = 'head';
    else if (syl.some((s) => headSyl.includes(s))) {
      rel = e.py.some((p) => headPy.includes(p)) ? 'same' : 'tone';
    } else {
      const fin = (s) => s.replace(/^(zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])/, '');
      if (syl.some((s) => headSyl.some((h) => fin(h) === fin(s)))) rel = 'rhyme';
    }
    return { c, rel, sem: c === pho ? undefined : e.ety?.sem };
  });
  // characters that contain the component visually but where it is NOT recorded as phonetic
  const visual = chars.filter((e) => !uniq.includes(e.c) && e.comps.includes(pho)).map((e) => e.c);
  families.push({
    pho,
    py: headPy,
    en: head?.definition || '',
    pt: ptGloss[pho],
    inHsk: charIndex.has(pho),
    minLv: Math.min(...uniq.map((c) => chars[charIndex.get(c)].lv)),
    members: mem,
    visual,
  });
}
families.sort((a, b) => b.members.length - a.members.length || a.minLv - b.minLv);
const famOf = new Map();
for (const f of families) for (const m of f.members) {
  if (!famOf.has(m.c)) famOf.set(m.c, []);
  famOf.get(m.c).push(f.pho);
}
for (const e of chars) if (famOf.has(e.c)) e.fam = famOf.get(e.c);

// ---------- 8. components & radicals ----------
const compMap = new Map();
for (const e of chars) {
  for (const comp of e.all) {
    if (!compMap.has(comp)) compMap.set(comp, { direct: [], nested: [] });
    (e.comps.includes(comp) ? compMap.get(comp).direct : compMap.get(comp).nested).push(e.c);
  }
}
const radicalSet = new Set(chars.map((e) => e.rad).filter(Boolean));
const radChars = new Map();
for (const e of chars) {
  if (!e.rad) continue;
  if (!radChars.has(e.rad)) radChars.set(e.rad, []);
  radChars.get(e.rad).push(e.c);
}
const components = {};
for (const [comp, v] of compMap) {
  const total = v.direct.length + v.nested.length;
  const j = mmah.get(comp);
  if (j && strokeData(comp)) strokeFilesNeeded.add(comp);
  components[comp] = {
    direct: v.direct,
    nested: v.nested,
    n: total,
    rad: radicalSet.has(comp) || undefined,
    radOf: radChars.get(comp) || undefined,
    py: j?.pinyin?.length ? j.pinyin : undefined,
    en: j?.definition || undefined,
    pt: ptGloss[comp] || undefined,
    note: radicalNotes[comp] || undefined,
    asSem: chars.filter((e) => e.ety?.sem === comp).length || undefined,
    asPho: chars.filter((e) => e.ety?.pho === comp).length || undefined,
  };
}
// radicals that are never components through IDS (e.g. the char itself is the radical)
for (const [rad, list] of radChars) {
  if (!components[rad]) {
    const j = mmah.get(rad);
    if (j && strokeData(rad)) strokeFilesNeeded.add(rad);
    components[rad] = { direct: [], nested: [], n: 0, rad: true, radOf: list, py: j?.pinyin, en: j?.definition, pt: ptGloss[rad], note: radicalNotes[rad] };
  }
}

// ---------- 9. similar characters ----------
const groups = [];
for (const g of confusables.groups || []) {
  const cs = [...g.chars].filter((c) => isHan(c));
  groups.push({ chars: cs, kind: g.kind || 'visual', pt: g.pt, en: g.en, curated: true });
  for (const c of cs) if (!charIndex.has(c) && strokeData(c)) strokeFilesNeeded.add(c);
}
// automatic: same structure, one top-level component swapped for a visually similar component
const pairList = (confusables.componentPairs || []).map((p) => [...p].filter(isHan));
const similarComp = new Map();
for (const p of pairList) for (const a of p) for (const b of p) if (a !== b) {
  if (!similarComp.has(a)) similarComp.set(a, new Set());
  similarComp.get(a).add(b);
}
const autoPairs = new Set();
const byShape = new Map();
for (const e of chars) {
  if (!e.op || e.comps.length < 2) continue;
  e.comps.forEach((_, k) => {
    const key = e.op + '|' + k + '|' + e.comps.filter((__, i) => i !== k).join(',');
    if (!byShape.has(key)) byShape.set(key, []);
    byShape.get(key).push(e.c);
  });
}
for (const [key, list] of byShape) {
  if (list.length < 2) continue;
  const k = Number(key.split('|')[1]);
  for (let i = 0; i < list.length; i++) for (let j2 = i + 1; j2 < list.length; j2++) {
    const a = chars[charIndex.get(list[i])], b = chars[charIndex.get(list[j2])];
    const ca = a.comps[k], cb = b.comps[k];
    if (similarComp.get(ca)?.has(cb)) autoPairs.add([a.c, b.c].sort().join(''));
  }
}
for (const p of autoPairs) {
  const cs = [...p];
  if (groups.some((g) => cs.every((c) => g.chars.includes(c)))) continue;
  groups.push({ chars: cs, kind: 'component', auto: true });
}
const simOf = new Map();
groups.forEach((g, gi) => g.chars.forEach((c) => {
  if (!simOf.has(c)) simOf.set(c, []);
  simOf.get(c).push(gi);
}));
for (const e of chars) {
  const s = new Set();
  for (const gi of simOf.get(e.c) || []) groups[gi].chars.forEach((c) => c !== e.c && s.add(c));
  if (s.size) e.sim = [...s];
}

// ---------- 10. sentences & texts index ----------
const sentOut = sentences
  .filter((s) => s && s.zh && s.target && s.zh.includes(s.target))
  .map((s, i) => ({ id: 's' + i, target: s.target, zh: s.zh, py: s.py, pt: s.pt, lv: s.level }));

// ---------- 11. write ----------
for (const ch of strokeFilesNeeded) {
  fs.copyFileSync(path.join(HWD, ch + '.json'), path.join(STROKES_OUT, ch + '.json'));
}
const write = (name, data) => fs.writeFileSync(path.join(OUT, name), JSON.stringify(data));
write('chars.json', chars);
write('words.json', words);
write('families.json', families);
write('components.json', components);
write('similar.json', groups);
write('sentences.json', sentOut);
write('texts.json', texts);
write('cedict-lite.json', cedictLite);
write('curricula.json', curricula);
// productivity: frequent attested words (outside the curricula) per character, for the character-to-word network
{
  const inLex = new Set(words.map((w) => w.s));
  const byChar = {};
  const sorted = [...jiebaFreq.entries()].filter(([w]) => [...w].length >= 2 && [...w].length <= 4 && !inLex.has(w)).sort((a, b) => b[1] - a[1]);
  const want = new Set(chars.map((e) => e.c));
  for (const [w, f] of sorted) {
    for (const ch of new Set(w)) {
      if (!want.has(ch)) continue;
      const list = (byChar[ch] ||= []);
      if (list.length < 12) {
        const ced = cedictWord.get(w).find((e) => !e.proper);
        list.push([w, ced.py, ced.d[0].slice(0, 50), f]);
      }
    }
  }
  write('productivity.json', byChar);
}
const byLevel = {};
for (const e of chars) byLevel[e.lv] = (byLevel[e.lv] || 0) + 1;
const cumulative = {};
let acc = 0;
for (let l = 1; l <= 6; l++) { acc += byLevel[l] || 0; cumulative[l] = acc; }
const meta = {
  built: new Date().toISOString(),
  counts: {
    words: words.length, chars: chars.length, charsByLevel: byLevel, charsCumulative: cumulative,
    families: families.length, components: Object.keys(components).length, similarGroups: groups.length,
    sentences: sentOut.length, texts: texts.length, strokeFiles: strokeFilesNeeded.size,
    withPt: chars.filter((e) => e.pt).length, withStrokes: chars.filter((e) => e.sc).length,
    withComponentColouring: chars.filter((e) => e.smap).length,
  },
  problems,
};
meta.lexicon = lexReport.union;
write('meta.json', meta);
// developer-oriented validation report
const report = {
  built: meta.built,
  sourceRows: lexReport.sourceRows,
  union: lexReport.union,
  mergedDuplicateRows: lexReport.merged,
  curricula: curricula.map((c) => ({ id: c.id, name: c.name, edition: c.edition, ...c.stats })),
  hsk3: {
    officialCharacters: chars.filter((e) => e.cm?.hsk3?.c !== undefined).length,
    handwritingCharacters: chars.filter((e) => e.cm?.hsk3?.h !== undefined).length,
    handwritingByBand: [3, 6, 7].map((b) => chars.filter((e) => e.cm?.hsk3?.h === b).length),
    charsOnlyFromVocabulary: chars.filter((e) => e.cm?.hsk3?.w !== undefined && e.cm?.hsk3?.c === undefined).map((e) => e.c),
    officialCharsNotInVocabulary: chars.filter((e) => e.cm?.hsk3?.c !== undefined && e.cm?.hsk3?.w === undefined).map((e) => e.c),
    levelMismatchCharListVsVocabulary: chars.filter((e) => e.cm?.hsk3?.c !== undefined && e.cm?.hsk3?.w !== undefined && e.cm.hsk3.c !== e.cm.hsk3.w).length,
  },
  ambiguousReadings: lexReport.ambiguous,
  pinyinFromCedict: lexReport.pinyinFromCedict.length,
  wordsWithoutPinyin: lexReport.unmatched,
  wordsWithoutEnglish: words.filter((w) => !w.en).map((w) => w.s),
  variants: lexReport.variants,
  characters: {
    total: chars.length,
    withoutStrokeData: chars.filter((e) => !e.sc).map((e) => e.c),
    withoutDecomposition: chars.filter((e) => !e.ids).length,
    withoutPortuguese: chars.filter((e) => !e.pt).length,
    withoutAnyWord: chars.filter((e) => !e.w.length).map((e) => e.c),
    withComponentColouring: chars.filter((e) => e.smap).length,
  },
  sentences: { total: sentOut.length, charsCovered: new Set(sentOut.flatMap((s) => [...s.zh].filter(isHan))).size },
};
fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'reports', 'data-validation.json'), JSON.stringify(report, null, 1));
write('report.json', report);
console.log(JSON.stringify(meta.counts, null, 1));
if (problems.length) console.log('problems:', problems.slice(0, 20));
