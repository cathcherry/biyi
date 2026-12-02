// Builds study sessions: which characters, in what order, with which exercise type.

import type { Lexicon } from '../data/store';
import type { CharEntry, Sentence, WordEntry } from '../data/types';
import type { Mode, Progress, SessionItem, SessionState } from '../progress/model';
import { duePriority, isDue, stageOf } from './srs';
import { spread, type Exposure } from './order';

const rand = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const shuffle = <T,>(a: T[]): T[] => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

/** Words that give enough context to recall `c` (multi-char preferred, within studied levels). */
export function candidateWords(lx: Lexicon, c: string, levels: number[]): WordEntry[] {
  const e = lx.byChar.get(c);
  if (!e) return [];
  const ws = e.w.map((i) => lx.words[i]);
  const maxLv = Math.max(...levels, e.lv);
  const multi = ws.filter((w) => [...w.s].length >= 2 && w.lv <= maxLv);
  const pool = multi.length ? multi : ws;
  return pool.slice().sort((a, b) => a.lv - b.lv || [...a.s].length - [...b.s].length).slice(0, 6);
}

/**
 * Context word for a target. `avoid` = other targets of the same session/batch: words whose other
 * characters are upcoming targets would give their answers away, so they are used only as a last resort.
 */
export function pickWord(lx: Lexicon, c: string, levels: number[], avoid?: Set<string>): WordEntry | undefined {
  const all = candidateWords(lx, c, levels);
  if (!all.length) return undefined;
  const clean = avoid ? all.filter((w) => ![...w.s].some((ch) => ch !== c && avoid.has(ch))) : all;
  const ws = clean.length ? clean : all;
  // bias toward the most basic words but vary
  return Math.random() < 0.55 ? ws[0] : rand(ws.slice(0, 4));
}

/** Characters an item puts on screen (prompt cues + revealed answer) and the ones it asks for. */
export function exposureOf(lx: Lexicon, it: SessionItem): Exposure {
  const s = it.sentenceId ? lx.sentences.find((x) => x.id === it.sentenceId) : undefined;
  const text = s ? (it.mode === 'phrase' ? s.zh : s.target) : it.word || it.c;
  const shown = [...new Set([...text, it.c].filter((ch) => lx.byChar.has(ch)))];
  return { targets: [it.c], shown };
}

export function sentenceFor(lx: Lexicon, c: string, avoid?: Set<string>): Sentence | undefined {
  const own = lx.sentences.filter((s) => s.target.includes(c));
  const clean = avoid ? own.filter((s) => ![...s.target].some((ch) => ch !== c && avoid.has(ch))) : own;
  if (clean.length) return rand(clean);
  if (own.length) return rand(own);
  return undefined;
}

const MODE_SETS: Record<number, Mode[]> = {
  0: ['visual', 'components', 'word'],
  1: ['meaning', 'word', 'components', 'visual', 'pinyin'],
  2: ['meaning', 'pinyin', 'dictation', 'word', 'sentence'],
  3: ['dictation', 'sentence', 'meaning', 'pinyin', 'phrase'],
  4: ['dictation', 'phrase', 'sentence', 'meaning'],
};

export function chooseMode(lx: Lexicon, c: string, progress: Progress, last?: Mode): Mode {
  const p = progress.chars[c];
  const stage = stageOf(p);
  let set = MODE_SETS[stage].slice();
  // characters with recent component errors get component reconstruction
  const recent = p?.log?.slice(-3) || [];
  if (recent.some((a) => a.e?.some((e) => ['forgotRadical', 'swapRadical', 'forgotPhonetic', 'position'].includes(e)))) set.push('components', 'components');
  if (progress.settings.intensity === 'light') set = set.filter((m) => m !== 'phrase');
  if (progress.settings.intensity === 'intense') set.push('dictation', 'phrase');
  const hasSentence = lx.sentences.some((s) => s.target.includes(c));
  if (!hasSentence) set = set.filter((m) => m !== 'sentence' && m !== 'phrase');
  const hasMulti = candidateWords(lx, c, progress.settings.levels).some((w) => [...w.s].length > 1);
  if (!hasMulti) set = set.filter((m) => m !== 'word');
  const options = set.filter((m) => m !== last);
  return rand(options.length ? options : set.length ? set : ['meaning']);
}

export function makeItem(lx: Lexicon, c: string, progress: Progress, mode: Mode, extra: Partial<SessionItem> = {}, avoid?: Set<string>): SessionItem {
  const item: SessionItem = { c, mode, ...extra };
  if (mode === 'sentence' || mode === 'phrase') {
    const s = sentenceFor(lx, c, mode === 'phrase' ? undefined : avoid);
    if (s) item.sentenceId = s.id;
    else item.mode = 'meaning';
  }
  if (!item.sentenceId && item.mode !== 'intro') {
    const w = pickWord(lx, c, progress.settings.levels, avoid);
    if (w) item.word = w.s;
  }
  if (item.mode === 'word' && (!item.word || [...item.word].length < 2)) item.mode = 'meaning';
  return item;
}

export function dueChars(lx: Lexicon, progress: Progress, now = Date.now()): CharEntry[] {
  const lv = progress.settings.levels;
  return lx.chars
    .filter((e) => lv.includes(e.lv) || progress.chars[e.c]?.n)
    .filter((e) => isDue(progress.chars[e.c], now))
    .sort((a, b) => duePriority(progress.chars[b.c]!, now) - duePriority(progress.chars[a.c]!, now));
}

/** New characters, clustered by phonetic family so siblings are learnt together. */
export function newCandidates(lx: Lexicon, progress: Progress, limit: number): CharEntry[] {
  const lv = progress.settings.levels;
  const isNew = (e: CharEntry) => lv.includes(e.lv) && !progress.chars[e.c]?.srs && progress.chars[e.c]?.diag !== 5;
  const out: CharEntry[] = [];
  const taken = new Set<string>();
  const push = (e?: CharEntry) => {
    if (e && !taken.has(e.c) && isNew(e) && out.length < limit) { out.push(e); taken.add(e.c); }
  };
  // 1. priority families
  for (const pho of progress.settings.priorityFamilies) {
    const f = lx.familyByPho.get(pho);
    f?.members.forEach((m) => push(lx.byChar.get(m.c)));
  }
  // 2. remaining by level order, pulling family siblings along
  for (const e of lx.chars) {
    if (out.length >= limit) break;
    if (!isNew(e) || taken.has(e.c)) continue;
    push(e);
    for (const pho of e.fam || []) {
      const f = lx.familyByPho.get(pho);
      f?.members.slice(0, 4).forEach((m) => {
        const s = lx.byChar.get(m.c);
        if (s && s.lv <= Math.max(...lv)) push(s);
      });
    }
  }
  return out;
}

/** Problematic characters: by failure rate weighted by recency. */
export function problemChars(lx: Lexicon, progress: Progress, limit = 30): string[] {
  const now = Date.now();
  return Object.entries(progress.chars)
    .filter(([c, p]) => (p.fails || 0) > 0 && lx.byChar.has(c))
    .map(([c, p]) => {
      const recent = (p.log || []).slice(-8);
      const recentFails = recent.filter((a) => a.g <= 2).length;
      const age = p.srs ? (now - p.srs.last) / 86_400_000 : 30;
      return { c, score: (p.fails || 0) / Math.max(1, p.n || 1) * 3 + recentFails + (p.srs?.lapses || 0) * 0.5 - Math.min(age, 30) * 0.02 };
    })
    .filter((x) => x.score > 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.c);
}

export function buildTodaySession(lx: Lexicon, progress: Progress, now = Date.now()): SessionState {
  const s = progress.settings;
  const due = dueChars(lx, progress, now).slice(0, s.maxReviews);
  const room = Math.max(0, s.dailyGoal - due.length);
  const newOnes = newCandidates(lx, progress, Math.min(s.newPerDay, Math.max(room, Math.min(3, s.newPerDay))));
  const items: SessionItem[] = [];
  let last: Mode | undefined;
  const reviews = due.slice(0, Math.max(s.dailyGoal - newOnes.length, 0) || due.length);
  const avoid = new Set([...reviews, ...newOnes].map((e) => e.c));
  for (const e of reviews) {
    const mode = chooseMode(lx, e.c, progress, last);
    last = mode;
    items.push(makeItem(lx, e.c, progress, mode, {}, avoid));
  }
  // new characters: an introduction card, then a delayed visual-recall later in the session
  const introItems: SessionItem[] = [];
  const recallItems: SessionItem[] = [];
  for (const e of newOnes) {
    introItems.push(makeItem(lx, e.c, progress, 'intro', { isNew: true }));
    recallItems.push(makeItem(lx, e.c, progress, rand(['visual', 'meaning', 'word'] as Mode[]), { isNew: true }, avoid));
  }
  const reviewHead = items.slice(0, Math.ceil(items.length / 2));
  const reviewTail = items.slice(Math.ceil(items.length / 2));
  // intro cards show new characters on purpose (study before recall); everything after them is spread so
  // that no target appears right after an item that displayed it
  const all = [...introItems, ...spread([...shuffle(reviewHead), ...recallItems, ...shuffle(reviewTail)], (it) => exposureOf(lx, it))];
  return { id: 'today-' + now, kind: 'today', title: '今日学习', items: all, idx: 0, started: now };
}

export function buildCustomSession(
  lx: Lexicon, progress: Progress, chars: string[], kind: string, title: string, forcedMode?: Mode,
): SessionState {
  let last: Mode | undefined;
  const targets = chars.filter((c) => lx.byChar.has(c));
  const avoid = new Set(targets);
  const items = spread(targets.map((c) => {
    const mode = forcedMode || chooseMode(lx, c, progress, last);
    last = mode;
    return makeItem(lx, c, progress, mode, {}, avoid);
  }), (it) => exposureOf(lx, it));
  return { id: kind + '-' + Date.now(), kind, title, items, idx: 0, started: Date.now(), forcedMode };
}
