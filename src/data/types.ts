// Shapes of the generated linguistic data (public/data/*.json).
// Produced by scripts/build-data.mjs — see DATA_SOURCES.md for provenance.

export interface CedictReading { py: string; d: string[] }

export interface Etymology {
  type: 'pictophonetic' | 'ideographic' | 'pictographic' | string;
  sem?: string; // semantic component (形旁)
  pho?: string; // phonetic component (声旁)
  hint?: string;
  phoFromHint?: boolean;
}

/** Membership of a character in one curriculum: w = level derived from vocabulary,
 *  c = official character list (汉字表), h = official handwriting list (手写字表: 3 初等, 6 中等, 7 高等). */
export interface CharMembership { w?: number; c?: number; h?: number }
export type CurriculumId = 'hsk2' | 'hsk3' | 'hsk3x';
export type CurriculumMode = CurriculumId | 'combined' | 'all';

export interface CharEntry {
  c: string;
  /** level in the ACTIVE curriculum mode (recomputed at runtime; 99 = outside the curriculum) */
  lv: number;
  cm?: Partial<Record<CurriculumId, CharMembership>>;
  t?: string[]; // traditional forms (only when at least one differs)
  py: string[]; // readings, primary first
  en: string;
  pt?: string;
  ced: CedictReading[];
  rad?: string; // 部首
  ids?: string; // Ideographic Description Sequence
  op?: string; // top-level IDS operator
  struct: Structure;
  semi?: string;
  comps: string[]; // top-level components (may be '？' = unknown, or a nested IDS)
  all: string[]; // all graphic components, recursive
  ety?: Etymology;
  sc?: number; // stroke count
  smap?: number[]; // component index of each stroke
  w: number[]; // indexes into words
  uw: number[]; // useful two-character words
  fam?: string[]; // phonetic families
  sim?: string[]; // visually similar characters
  fq?: number; // approximate frequency: sum of jieba counts of attested words containing the character
}

export type Structure = 'single' | 'lr' | 'lmr' | 'tb' | 'tmb' | 'enc' | 'semi' | 'overlay';

export interface WordEntry {
  id: string; // stable: form|normalised-pinyin
  s: string; t?: string; py: string; en: string; pos?: string; note?: string;
  m: Partial<Record<CurriculumId, number>>; // level per curriculum
  flags?: string[]; // provenance flags: py:cedict, py:composed, py:missing, en:cedict, en:cedict-approx
  fq?: number; // approximate frequency (jieba dictionary count)
  src?: string[];
  /** level in the ACTIVE curriculum mode (runtime) */
  lv: number;
}

export interface CurriculumInfo {
  id: CurriculumId; name: string; edition: string; levels: number[]; levelNames: Record<number, string>;
  source: string; hasCharList: boolean; hasHandwriting: boolean;
  stats: { sourceRows: number; lexicalEntries: number; writtenForms: number; entriesPerLevel: Record<string, number>; charsPerLevel: Record<string, number> };
}

export interface FamilyMember { c: string; rel: 'head' | 'same' | 'tone' | 'rhyme' | 'diff'; sem?: string }
export interface Family {
  pho: string; py: string[]; en: string; pt?: string; inHsk: boolean; minLv: number;
  members: FamilyMember[]; visual: string[];
}

export interface ComponentInfo {
  direct: string[]; nested: string[]; n: number; rad?: boolean; radOf?: string[];
  py?: string[]; en?: string; pt?: string; note?: { name: string; pt: string; en: string };
  asSem?: number; asPho?: number;
}

export interface SimilarGroup { chars: string[]; kind: string; pt?: string; en?: string; curated?: boolean; auto?: boolean }

export interface Sentence { id: string; target: string; zh: string; py: string; pt: string; lv?: number }

export interface TextSentence { zh: string; py?: string; pt?: string; p?: boolean }
export interface TextEntry {
  id: string; level: number; genre: string; title: string; titlePt?: string;
  sentences: TextSentence[]; keywords?: string[]; task?: { zh: string; pt: string };
  user?: boolean; created?: number;
}

export interface Meta {
  built: string;
  counts: Record<string, any>;
  problems: string[];
}
