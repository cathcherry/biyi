// Linguistic data layer: loads the generated JSON, builds indexes, answers queries.
// Pure data — no learner progress here.

import type { CharEntry, ComponentInfo, CurriculumInfo, Family, Meta, Sentence, SimilarGroup, TextEntry, WordEntry } from './types';
import { applyCurriculum } from './curriculum';
import { compactPy, queryToMarked, stripTones } from './pinyin';

export interface Lexicon {
  chars: CharEntry[];
  byChar: Map<string, CharEntry>;
  words: WordEntry[];
  wordsByForm: Map<string, WordEntry[]>;
  families: Family[];
  familyByPho: Map<string, Family>;
  components: Record<string, ComponentInfo>;
  similar: SimilarGroup[];
  sentences: Sentence[];
  texts: TextEntry[];
  meta: Meta;
  curricula: CurriculumInfo[];
  wordById: Map<string, WordEntry>;
  /** words grouped by toneless+tone pinyin, for homophone detection */
  homophones: Map<string, WordEntry[]>;
}

const base = import.meta.env.BASE_URL || './';
async function getJSON<T>(name: string): Promise<T> {
  const r = await fetch(`${base}data/${name}`);
  if (!r.ok) throw new Error(`Falha ao carregar ${name} (${r.status})`);
  return r.json();
}

let lexicon: Lexicon | null = null;

export async function loadLexicon(): Promise<Lexicon> {
  if (lexicon) return lexicon;
  const [chars, words, families, components, similar, sentences, texts, meta, curricula] = await Promise.all([
    getJSON<CharEntry[]>('chars.json'),
    getJSON<WordEntry[]>('words.json'),
    getJSON<Family[]>('families.json'),
    getJSON<Record<string, ComponentInfo>>('components.json'),
    getJSON<SimilarGroup[]>('similar.json'),
    getJSON<Sentence[]>('sentences.json'),
    getJSON<TextEntry[]>('texts.json'),
    getJSON<Meta>('meta.json'),
    getJSON<CurriculumInfo[]>('curricula.json'),
  ]);
  applyCurriculum(chars, words, 'hsk2');
  const byChar = new Map(chars.map((c) => [c.c, c]));
  const wordsByForm = new Map<string, WordEntry[]>();
  const homophones = new Map<string, WordEntry[]>();
  for (const w of words) {
    if (!wordsByForm.has(w.s)) wordsByForm.set(w.s, []);
    wordsByForm.get(w.s)!.push(w);
    const k = compactPy(w.py);
    if (!homophones.has(k)) homophones.set(k, []);
    homophones.get(k)!.push(w);
  }
  lexicon = {
    chars, byChar, words, wordsByForm, families,
    familyByPho: new Map(families.map((f) => [f.pho, f])),
    components, similar, sentences, texts, meta, homophones, curricula,
    wordById: new Map(words.map((w) => [w.id, w])),
  };
  return lexicon;
}

export function getLexicon(): Lexicon {
  if (!lexicon) throw new Error('lexicon not loaded');
  return lexicon;
}

let cedictLite: Record<string, [string, string]> | null = null;
/** Large CC-CEDICT word list, loaded only when importing custom texts. */
export async function loadCedictLite() {
  if (!cedictLite) cedictLite = await getJSON<Record<string, [string, string]>>('cedict-lite.json');
  return cedictLite;
}

// ---------------- queries ----------------

export const isHan = (ch: string) => /\p{Script=Han}/u.test(ch);

export function wordsOf(lx: Lexicon, c: string): WordEntry[] {
  const e = lx.byChar.get(c);
  return e ? e.w.map((i) => lx.words[i]) : [];
}

export function sentencesWith(lx: Lexicon, c: string, max = 6): Sentence[] {
  const out: Sentence[] = [];
  for (const s of lx.sentences) {
    if (s.zh.includes(c)) {
      out.push(s);
      if (out.length >= max) break;
    }
  }
  return out;
}

export interface TextHit { text: TextEntry; sentence: string }
export function textSentencesWith(texts: TextEntry[], c: string, max = 4): TextHit[] {
  const out: TextHit[] = [];
  for (const t of texts) for (const s of t.sentences) {
    if (s.zh.includes(c)) {
      out.push({ text: t, sentence: s.zh });
      if (out.length >= max) return out;
    }
  }
  return out;
}

/** primary display gloss in the interface language */
export function gloss(e: { pt?: string; en?: string } | undefined, lang: 'pt' | 'en'): string {
  if (!e) return '';
  if (lang === 'pt') return e.pt || e.en || '';
  return e.en || e.pt || '';
}

export function homophoneCount(lx: Lexicon, w: WordEntry): number {
  return (lx.homophones.get(compactPy(w.py)) || []).filter((x) => x.s !== w.s).length;
}

export interface SearchFilters {
  q: string;
  field: 'all' | 'char' | 'pinyin' | 'meaning' | 'word' | 'radical' | 'component' | 'family';
  levels: number[];
  structure?: string;
}

/** Library search across every field the spec asks for. */
export function searchChars(lx: Lexicon, f: SearchFilters): CharEntry[] {
  const q = f.q.trim();
  let list = lx.chars.filter((c) => f.levels.includes(c.lv));
  if (f.structure) list = list.filter((c) => c.struct === f.structure);
  if (!q) return list;
  const qLow = q.toLowerCase();
  const hanQ = [...q].filter(isHan);
  const marked = queryToMarked(q);
  const plain = stripTones(q).replace(/[1-5\s']/g, '');
  const want = (k: SearchFilters['field']) => f.field === 'all' || f.field === k;

  const scored: { e: CharEntry; s: number }[] = [];
  for (const e of list) {
    let s = 0;
    if (hanQ.length) {
      if (want('char') && hanQ.includes(e.c)) s = Math.max(s, 100);
      if (want('char') && e.t?.some((t) => hanQ.includes(t))) s = Math.max(s, 90);
      if (want('word') && hanQ.length > 1 && e.w.some((i) => lx.words[i].s.includes(q))) s = Math.max(s, 70);
      if (want('radical') && hanQ.length === 1 && e.rad === hanQ[0] && e.c !== hanQ[0]) s = Math.max(s, 60);
      if (want('component') && hanQ.length === 1 && e.all.includes(hanQ[0])) s = Math.max(s, 50);
      if (want('family') && hanQ.length === 1 && e.fam?.includes(hanQ[0])) s = Math.max(s, 55);
    } else {
      if (want('pinyin')) {
        if (marked) {
          if (e.py.some((p) => p.normalize('NFC') === marked)) s = Math.max(s, 80);
          else if (e.w.some((i) => compactPy(lx.words[i].py) === marked)) s = Math.max(s, 65);
        } else if (plain && /^[a-zv]+$/.test(plain)) {
          if (e.py.some((p) => stripTones(p) === plain)) s = Math.max(s, 75);
          else if (e.w.some((i) => stripTones(compactPy(lx.words[i].py)) === plain)) s = Math.max(s, 60);
        }
      }
      if (want('meaning') && qLow.length >= 2) {
        const re = new RegExp(`\\b${qLow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
        if (e.pt && re.test(e.pt)) s = Math.max(s, 45);
        if (re.test(e.en)) s = Math.max(s, 40);
        if (e.w.some((i) => re.test(lx.words[i].en))) s = Math.max(s, 20);
      }
    }
    if (s > 0) scored.push({ e, s });
  }
  scored.sort((a, b) => b.s - a.s || a.e.lv - b.e.lv);
  return scored.map((x) => x.e);
}

/** Greedy longest-match segmentation using HSK words (and optional extra dictionary). */
export function segment(text: string, lx: Lexicon, extra?: Record<string, unknown>): string[] {
  const chars = [...text];
  const out: string[] = [];
  let i = 0;
  while (i < chars.length) {
    if (!isHan(chars[i])) {
      let j = i;
      let tok = '';
      while (j < chars.length && !isHan(chars[j])) tok += chars[j++];
      out.push(tok);
      i = j;
      continue;
    }
    let len = Math.min(6, chars.length - i);
    let found = 1;
    for (; len > 1; len--) {
      const cand = chars.slice(i, i + len).join('');
      if (lx.wordsByForm.has(cand) || (extra && cand in extra)) { found = len; break; }
    }
    out.push(chars.slice(i, i + found).join(''));
    i += found;
  }
  return out;
}

export const STRUCTURES: { id: string; zh: string; pt: string; en: string; ops: string }[] = [
  { id: 'single', zh: '独体字', pt: 'Caractere independente', en: 'Single component', ops: '' },
  { id: 'lr', zh: '左右结构', pt: 'Esquerda–direita', en: 'Left–right', ops: '⿰' },
  { id: 'lmr', zh: '左中右结构', pt: 'Esquerda–centro–direita', en: 'Left–middle–right', ops: '⿲' },
  { id: 'tb', zh: '上下结构', pt: 'Superior–inferior', en: 'Top–bottom', ops: '⿱' },
  { id: 'tmb', zh: '上中下结构', pt: 'Superior–meio–inferior', en: 'Top–middle–bottom', ops: '⿳' },
  { id: 'enc', zh: '全包围结构', pt: 'Envolvente', en: 'Full enclosure', ops: '⿴' },
  { id: 'semi', zh: '半包围结构', pt: 'Semienvolvente', en: 'Partial enclosure', ops: '⿵⿶⿷⿸⿹⿺' },
  { id: 'overlay', zh: '复杂/交叉结构', pt: 'Complexa / sobreposta', en: 'Complex / overlaid', ops: '⿻' },
];

let report: any = null;
/** Developer-oriented data validation report (lazy). */
export async function loadReport() {
  if (!report) report = await getJSON<any>('report.json');
  return report;
}

let productivity: Record<string, [string, string, string, number][]> | null = null;
/** Frequent attested words (outside the curricula) per character — lazy. */
export async function loadProductivity() {
  if (!productivity) productivity = await getJSON<Record<string, [string, string, string, number][]>>('productivity.json');
  return productivity;
}
