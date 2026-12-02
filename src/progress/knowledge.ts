// Personal knowledge layer (我的中文知识库): separate from linguistic data and curricula.
// Items reference canonical records by key; evidence (attempts) is append-only; states are derived or self-assessed.

import type { SrsState } from './model';

/** Independent competencies. A word can be understood but not writable, readable but not recognised by ear, etc. */
export type Competency = 'read' | 'listen' | 'meaning' | 'usage' | 'recall' | 'write';
export const COMPETENCIES: { id: Competency; zh: string; pt: string; en: string }[] = [
  { id: 'read', zh: '认读', pt: 'Reconhecer escrito', en: 'Recognise in writing' },
  { id: 'listen', zh: '听辨', pt: 'Reconhecer ouvindo', en: 'Recognise by ear' },
  { id: 'meaning', zh: '理解', pt: 'Entender o sentido', en: 'Understand the meaning' },
  { id: 'usage', zh: '用法', pt: 'Saber usar (contexto, registro)', en: 'Know usage (context, register)' },
  { id: 'recall', zh: '主动回忆', pt: 'Lembrar ativamente', en: 'Active recall' },
  { id: 'write', zh: '手写', pt: 'Escrever à mão', en: 'Write by hand' },
];

/** Knowledge states (qualitative, not percentages). 0 = unassessed is NOT the same as unknown (1). */
export const KSTATES: { zh: string; pt: string; en: string }[] = [
  { zh: '未评估', pt: 'Não avaliado', en: 'Unassessed' },
  { zh: '不认识', pt: 'Desconhecido', en: 'Unfamiliar' },
  { zh: '有点印象', pt: 'Parcialmente familiar', en: 'Partially familiar' },
  { zh: '认识', pt: 'Reconheço', en: 'Recognised' },
  { zh: '理解', pt: 'Entendo', en: 'Understood' },
  { zh: '提示下会用', pt: 'Uso com ajuda', en: 'Usable with help' },
  { zh: '能独立使用', pt: 'Uso sozinha', en: 'Independently usable' },
  { zh: '长期掌握', pt: 'Retido a longo prazo', en: 'Consistently retained' },
];

export type ItemKind = 'word' | 'char' | 'expr' | 'grammar' | 'sentence';

export interface VocabAttempt {
  t: number;
  comp: Competency;
  ex: string; // exercise type
  g: number; // grade 0..4
  err?: 'lexical' | 'meaning' | 'handwriting' | 'pronunciation' | 'usage';
  assisted?: boolean;
  chose?: string; // word chosen instead (lexical selection error)
  note?: string;
}

export interface PersonalItem {
  key: string; // 'w:<word id>' | 'c:<char>' | 'x:<uuid>' (provisional) | 'g:<grammar id>'
  kind: ItemKind;
  form: string; // snapshot of the written form (display + search; canonical data stays in the lexicon)
  py?: string;
  gloss?: string; // personal or chosen sense
  provisional?: boolean; // created by the user, not in the lexicon — unverified
  added: number;
  updated: number;
  k: Partial<Record<Competency, number>>; // KSTATES index per competency
  srs?: Partial<Record<Competency, SrsState>>;
  log?: VocabAttempt[];
  collections?: string[];
  tags?: string[];
  priority?: number; // 0 low … 3 high
  notes?: string;
  uncertainty?: string;
  encounters?: string[];
}

export const SOURCE_TYPES = ['小红书', '哔哩哔哩', '抖音', '微信', '微博', '知乎', 'YouTube', '对话', '书', '文章', '播客', '电影/电视剧', '大学材料', '其他'];

export interface Encounter {
  id: string;
  itemKeys: string[];
  sentence?: string;
  sourceType?: string;
  title?: string;
  url?: string;
  timestamp?: string; // video time, e.g. 12:34
  note?: string;
  mediaId?: string; // screenshot
  created: number;
}

export type QuestionStatus = 'open' | 'partial' | 'resolved' | 'review' | 'notUsable';
export const QUESTION_STATUS: Record<QuestionStatus, { zh: string; pt: string; en: string }> = {
  open: { zh: '未解决', pt: 'Não resolvida', en: 'Unresolved' },
  partial: { zh: '部分理解', pt: 'Parcialmente entendida', en: 'Partially understood' },
  resolved: { zh: '已解决', pt: 'Resolvida', en: 'Resolved' },
  review: { zh: '需复习', pt: 'Precisa de revisão', en: 'Needs review' },
  notUsable: { zh: '懂但不会用', pt: 'Entendo, mas ainda não uso', en: 'Understood, not yet usable' },
};
export const QUESTION_TYPES = ['意思', '用法', '近义词', '语法', '自然度', '语体', '发音', '文化', '成语', '网络用语', '字形'];

export interface Question {
  id: string;
  title: string;
  type?: string;
  body?: string;
  context?: string; // sentence where it came up
  links: string[]; // item keys (w:, c:, g:, cmp:)
  explanation?: string;
  explanationSource?: string; // where the explanation came from (teacher, dictionary page, AI — fallible)
  notes?: string;
  status: QuestionStatus;
  mediaId?: string;
  created: number;
  updated: number;
  history?: { t: number; status: QuestionStatus }[];
}

export interface Comparison {
  id: string;
  words: string[]; // written forms
  title?: string;
  shared?: string; // shared meaning (user/source)
  distinctions?: string;
  examples?: { zh: string; word: string; ok?: string[]; note?: string }[]; // ok = other words also acceptable here
  notes?: string;
  source?: string; // provenance of the explanation
  created: number;
  updated: number;
  questionId?: string;
}

export interface GrammarPoint {
  id: string;
  pattern: string;
  meaning?: string;
  register?: string;
  restrictions?: string;
  related?: string;
  examples: { zh: string; tr?: string }[];
  notes?: string;
  origin: 'user' | 'zijian'; // zijian = authored by the app, not source-verified
  created: number;
  updated: number;
}

export interface UserSentence {
  id: string;
  zh: string;
  py?: string;
  tr?: string;
  source?: string;
  links: string[];
  created: number;
}

/** Metadata of a photographed or uploaded image; the blob lives in the separate media store. */
export interface MediaMeta {
  id: string;
  type: string;
  w: number;
  h: number;
  size: number;
  thumb: string; // small data URL for galleries
  caption?: string;
  created: number;
  annotations?: Annotation[];
  regions?: MediaRegion[];
}
export interface Annotation { id: string; kind: 'circle' | 'arrow' | 'text' | 'box'; x: number; y: number; x2?: number; y2?: number; text?: string; color?: string }
/** Normalised (0..1) crop region of a larger image (e.g. a worksheet), linked to a character attempt. */
export interface MediaRegion { id: string; x: number; y: number; w: number; h: number; c?: string; attemptT?: number; label?: string }

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

export const wordKey = (wordId: string) => 'w:' + wordId;
export const charKey = (c: string) => 'c:' + c;

/** Highest self-assessed/derived state across competencies — used only for coarse filters. */
export function overallState(it: PersonalItem): number {
  return Math.max(0, ...Object.values(it.k).map((x) => x ?? 0));
}
