// Learner progress model (everything persisted per user). Kept separate from linguistic data.

import type { ErrorId } from '../pedagogy/errors';
import type { Comparison, Encounter, GrammarPoint, MediaMeta, PersonalItem, Question, UserSentence } from './knowledge';

export type Mode =
  | 'meaning' | 'pinyin' | 'dictation' | 'word' | 'sentence' | 'components' | 'visual' | 'phrase'
  | 'intro' | 'text' | 'diagnostic' | 'identify';

export interface Attempt {
  t: number; // timestamp
  mode: Mode;
  g: number; // grade 0..4
  e?: ErrorId[];
  note?: string;
  wrote?: string; // what was written instead (char or component)
  conf?: string; // character it was confused with
  word?: string; // context word / sentence id
  cued?: boolean;
  hints?: string[]; // hints used before revealing
  media?: { id: string; region?: string }; // photo of the attempt (blob in the media store)
}

export interface SrsState {
  due: number; // epoch ms
  ivl: number; // days
  ease: number;
  reps: number; // consecutive successful reviews
  lapses: number;
  last: number; // epoch ms of last review
}

export interface CharProgress {
  diag?: number; // 0..5 self-diagnosis
  diagAt?: number;
  srs?: SrsState;
  correctDays?: string[]; // distinct days with unaided correct recall
  ctxOk?: number; // correct recalls inside words/sentences/texts
  n?: number; // attempts
  fails?: number;
  log?: Attempt[];
  introduced?: number;
}

export interface DayStat { reviews: number; correct: number; wrong: number; newChars: number; ms: number; sentences: number; textChars: number; textFailed: number }

export interface TextAttempt { t: number; mode: string; total: number; failed: string[]; hidePct?: number }

export interface Settings {
  lang: 'pt' | 'en';
  /** active curriculum view; never affects stored progress */
  curriculum: import('../data/types').CurriculumMode;
  theme: 'auto' | 'light' | 'dark';
  levels: number[];
  dailyGoal: number; // total items per session
  newPerDay: number;
  maxReviews: number;
  intensity: 'light' | 'normal' | 'intense';
  priorityFamilies: string[];
  ttsRate: number;
  ttsVoice?: string;
  showPinyinInDictation: boolean;
  visualSeconds: number;
}

export const DEFAULT_SETTINGS: Settings = {
  lang: 'pt', curriculum: 'hsk2', theme: 'auto', levels: [1, 2, 3, 4, 5], dailyGoal: 40, newPerDay: 8, maxReviews: 60,
  intensity: 'normal', priorityFamilies: [], ttsRate: 0.85, showPinyinInDictation: false, visualSeconds: 5,
};

export interface SessionItem {
  c: string; // target character
  mode: Mode;
  word?: string; // context word
  sentenceId?: string;
  isNew?: boolean;
  retry?: boolean;
  done?: boolean;
  result?: number; // grade
}

export interface SessionState {
  id: string;
  kind: string; // today | errors | family:青 | similar | custom | dictation ...
  title: string;
  items: SessionItem[];
  idx: number;
  started: number;
  forcedMode?: Mode;
}

export interface CustomList { id: string; name: string; chars: string[]; missing: string[]; created: number }

export interface DiagState { level: number; pos: number } // resume point per level

export const SCHEMA_VERSION = 3;

export interface Progress {
  /** schema version: 1 = original release; 2 = curriculum modes; 3 = personal knowledge layer + media */
  v: 3;
  chars: Record<string, CharProgress>;
  settings: Settings;
  daily: Record<string, DayStat>;
  texts: Record<string, TextAttempt[]>;
  userTexts: import('../data/types').TextEntry[];
  confusions: Record<string, number>; // "ab" (sorted) -> count
  session?: SessionState;
  diag: Record<number, DiagState>;
  lists: CustomList[];
  // ---- v3: personal knowledge layer ----
  items: Record<string, PersonalItem>;
  encounters: Record<string, Encounter>;
  questions: Record<string, Question>;
  comparisons: Record<string, Comparison>;
  grammar: Record<string, GrammarPoint>;
  sentences: Record<string, UserSentence>;
  media: Record<string, MediaMeta>;
  collections: string[];
  vocabSession?: VocabSessionState;
}

export interface VocabSessionState {
  id: string;
  title: string;
  tasks: import('../pedagogy/vocab').VocabTask[];
  idx: number;
  started: number;
  results: number[];
}

export const emptyProgress = (): Progress => ({
  v: 3, chars: {}, settings: { ...DEFAULT_SETTINGS }, daily: {}, texts: {}, userTexts: [], confusions: {}, diag: {}, lists: [],
  items: {}, encounters: {}, questions: {}, comparisons: {}, grammar: {}, sentences: {}, media: {},
  collections: ['已经理解', '还不会写', '很少用', '原生内容', '高级表达', '学术词汇', '网络用语', '易混淆'],
});

export const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const emptyDay = (): DayStat => ({ reviews: 0, correct: 0, wrong: 0, newChars: 0, ms: 0, sentences: 0, textChars: 0, textFailed: 0 });
