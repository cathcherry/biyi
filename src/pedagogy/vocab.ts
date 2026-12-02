// Vocabulary learning engine: competency-specific evidence and scheduling for personal items.
// Reuses the writing scheduler (srs.ts) per competency, so one item can be "understood" while
// its active recall or handwriting is still weak.

import { schedule, DAY } from './srs';
import type { Progress } from '../progress/model';
import { dayKey } from '../progress/model';
import type { Competency, PersonalItem, VocabAttempt } from '../progress/knowledge';
import type { Lexicon } from '../data/store';
import { spread } from './order';

export interface VocabExercise {
  id: string;
  comp: Competency;
  zh: string; pt: string; en: string;
  /** what the prompt shows; the answer (the Chinese form) must never be part of it */
  prompt: 'meaning' | 'pinyin' | 'audio' | 'form' | 'cloze' | 'ptdict' | 'definition';
  paper: boolean; // answer is written on paper
}

export const VOCAB_EXERCISES: VocabExercise[] = [
  { id: 'form2meaning', comp: 'read', prompt: 'form', paper: false, zh: '看词说意思', pt: 'Ver a palavra → dizer o sentido', en: 'See word → give meaning' },
  { id: 'audio2meaning', comp: 'listen', prompt: 'audio', paper: false, zh: '听词说意思', pt: 'Ouvir → entender', en: 'Hear → understand' },
  { id: 'cloze', comp: 'usage', prompt: 'cloze', paper: true, zh: '语境填空', pt: 'Completar no contexto', en: 'Context cloze' },
  { id: 'meaning2word', comp: 'recall', prompt: 'meaning', paper: true, zh: '看意思写词', pt: 'Sentido → escrever a palavra', en: 'Meaning → write the word' },
  { id: 'pinyin2word', comp: 'write', prompt: 'pinyin', paper: true, zh: '看拼音写词', pt: 'Pinyin + sentido → escrever à mão', en: 'Pinyin + meaning → handwrite' },
  { id: 'dictation', comp: 'write', prompt: 'audio', paper: true, zh: '听写', pt: 'Ditado da palavra', en: 'Word dictation' },
];

const rank = (it: PersonalItem, c: Competency) => it.k[c] ?? 0;

/** Apply a vocabulary attempt: append evidence, reschedule that competency, update its state conservatively. */
export function applyVocabAttempt(it: PersonalItem, a: VocabAttempt): PersonalItem {
  const next: PersonalItem = { ...it, k: { ...it.k }, srs: { ...(it.srs || {}) }, log: [...(it.log || []), a].slice(-120), updated: a.t };
  next.srs![a.comp] = schedule(it.srs?.[a.comp], { grade: a.g, mode: a.assisted ? 'word' : 'meaning', now: a.t }, []);
  const cur = rank(it, a.comp);
  if (a.g >= 3) {
    // independent success on distinct days is what raises a state to "retained"
    const okDays = new Set((next.log || []).filter((x) => x.comp === a.comp && x.g >= 3 && !x.assisted).map((x) => dayKey(x.t)));
    const target = a.assisted ? 5 : okDays.size >= 3 && (next.srs![a.comp]!.ivl >= 14) ? 7 : 6;
    next.k[a.comp] = Math.max(cur, target);
  } else if (a.g === 2) {
    next.k[a.comp] = Math.min(Math.max(cur, 3), 5);
  } else {
    next.k[a.comp] = cur === 0 ? 1 : Math.min(cur, 3);
  }
  // evidence propagation, only where pedagogically justified: active recall implies recognition and meaning
  if (a.g >= 3 && !a.assisted && (a.comp === 'recall' || a.comp === 'write' || a.comp === 'usage')) {
    next.k.read = Math.max(next.k.read ?? 0, 4);
    next.k.meaning = Math.max(next.k.meaning ?? 0, 4);
  }
  return next;
}

export function dueVocab(progress: Progress, now = Date.now()): { key: string; comp: Competency }[] {
  const out: { key: string; comp: Competency; due: number }[] = [];
  for (const it of Object.values(progress.items)) {
    if (it.kind === 'char' || it.kind === 'grammar' || it.kind === 'sentence') continue;
    for (const [c, s] of Object.entries(it.srs || {})) if (s && s.due <= now + DAY / 2) out.push({ key: it.key, comp: c as Competency, due: s.due });
  }
  return out.sort((a, b) => a.due - b.due);
}

/** Learning path: which competency to train next for an item that has no schedule yet. */
export function nextCompetency(it: PersonalItem, goal: 'acquire' | 'use' | 'write' | 'mixed'): Competency {
  const k = (c: Competency) => it.k[c] ?? 0;
  if (goal === 'write') return 'write';
  if (goal === 'use') return k('usage') < 5 ? 'usage' : 'recall';
  if (goal === 'acquire') return k('meaning') < 4 ? 'read' : k('recall') < 5 ? 'recall' : 'usage';
  // mixed: weakest competency the learner cares about
  const order: Competency[] = ['meaning', 'read', 'recall', 'usage', 'write', 'listen'];
  return order.reduce((a, b) => (k(b) < k(a) ? b : a), order[0]);
}

export type LearningPath = 'acquire' | 'use' | 'write' | 'mixed';
export const PATHS: { id: LearningPath; zh: string; pt: string; en: string }[] = [
  { id: 'mixed', zh: '综合复习', pt: 'Revisão mista personalizada', en: 'Mixed personalised review' },
  { id: 'acquire', zh: '学新词', pt: 'Aprender palavras novas', en: 'Acquire new words' },
  { id: 'use', zh: '主动使用', pt: 'Passar do passivo ao ativo', en: 'Passive → active use' },
  { id: 'write', zh: '会认不会写', pt: 'Entendo, mas não escrevo', en: 'Understand but can’t write' },
];

export interface VocabTask { key: string; comp: Competency; ex: string; why: string }

export function buildVocabSession(lx: Lexicon, progress: Progress, path: LearningPath, limit: number, keys?: string[]): VocabTask[] {
  const items = (keys ? keys.map((k) => progress.items[k]).filter(Boolean) : Object.values(progress.items))
    .filter((it) => it.kind === 'word' || it.kind === 'expr');
  const tasks: VocabTask[] = [];
  const seen = new Set<string>();
  // 1. due reviews first
  if (!keys) {
    for (const d of dueVocab(progress)) {
      if (tasks.length >= limit) break;
      if (path !== 'mixed' && path === 'write' && d.comp !== 'write') continue;
      tasks.push({ key: d.key, comp: d.comp, ex: exerciseFor(d.comp, lx, progress.items[d.key]), why: 'due' });
      seen.add(d.key);
    }
  }
  // 2. then items by priority / weakness for the chosen path
  const pool = items.filter((it) => !seen.has(it.key)).sort((a, b) => (b.priority ?? 1) - (a.priority ?? 1) || a.added - b.added);
  for (const it of pool) {
    if (tasks.length >= limit) break;
    const comp = nextCompetency(it, path);
    if (path === 'write' && (it.k.meaning ?? 0) < 4 && (it.k.read ?? 0) < 3 && !keys) continue; // write path: only words already understood
    if (it.srs?.[comp] && it.srs[comp]!.due > Date.now() + DAY / 2 && !keys) continue;
    tasks.push({ key: it.key, comp, ex: exerciseFor(comp, lx, it), why: it.priority && it.priority >= 2 ? 'priority' : 'path' });
  }
  // words sharing characters (环境 / 处境) are kept apart: revealing one must not give away the next
  const chars = (t: VocabTask) => [...(progress.items[t.key]?.form || '')].filter((c) => lx.byChar.has(c));
  return spread(tasks, (t) => ({ targets: chars(t), shown: chars(t) }));
}

function exerciseFor(comp: Competency, lx: Lexicon, it?: PersonalItem): string {
  const hasSentence = it ? lx.sentences.some((s) => s.target === it.form) : false;
  switch (comp) {
    case 'read': return 'form2meaning';
    case 'listen': return 'audio2meaning';
    case 'meaning': return 'form2meaning';
    case 'usage': return hasSentence || (it?.encounters?.length ?? 0) > 0 ? 'cloze' : 'meaning2word';
    case 'recall': return 'meaning2word';
    case 'write': return Math.random() < 0.5 ? 'dictation' : 'pinyin2word';
  }
}
