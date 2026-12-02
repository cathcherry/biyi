// Pinyin utilities for search and comparison.

const MARKS: Record<string, string> = {
  a: 'āáǎàa', e: 'ēéěèe', i: 'īíǐìi', o: 'ōóǒòo', u: 'ūúǔùu', ü: 'ǖǘǚǜü',
};

/** "qīng" -> "qing", "lǜ" -> "lv" */
export function stripTones(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ü/g, 'v').toLowerCase();
}

/** "qīng" -> "qing1"; neutral tone -> 5 */
export function toNumbered(syl: string): string {
  const nfd = syl.normalize('NFD');
  let tone = 5;
  if (nfd.includes('\u0304')) tone = 1;
  else if (nfd.includes('\u0301')) tone = 2;
  else if (nfd.includes('\u030c')) tone = 3;
  else if (nfd.includes('\u0300')) tone = 4;
  return stripTones(syl) + tone;
}

/** "qing1" or "lv4" -> tone-marked */
export function numToMark(syl: string): string {
  const m = syl.match(/^([a-zü:v]+)([1-5])$/i);
  if (!m) return syl;
  let body = m[1].replace(/u:|v/gi, 'ü');
  const t = Number(m[2]) - 1;
  const lower = body.toLowerCase();
  let idx = -1;
  if (lower.includes('a')) idx = lower.indexOf('a');
  else if (lower.includes('e')) idx = lower.indexOf('e');
  else if (lower.includes('ou')) idx = lower.indexOf('o');
  else for (let i = lower.length - 1; i >= 0; i--) if ('aeiouü'.includes(lower[i])) { idx = i; break; }
  if (idx < 0) return body;
  return body.slice(0, idx) + MARKS[lower[idx]][t] + body.slice(idx + 1);
}

/** Normalises a pinyin query: tone marks or numbers, spaces optional. Returns {plain, numbered|null} */
export function normalisePinyinQuery(q: string): { plain: string; withTones: string | null } {
  const s = q.trim().toLowerCase().replace(/u:/g, 'v').replace(/ü/g, 'v');
  const hasMarks = /[\u0300-\u036f]/.test(q.normalize('NFD'));
  const hasNums = /[a-z][1-5]/.test(s);
  const plain = stripTones(s).replace(/[1-5\s']/g, '');
  let withTones: string | null = null;
  if (hasMarks) withTones = q.trim().split(/\s+/).map(toNumbered).join('').replace(/5/g, '');
  else if (hasNums) withTones = s.replace(/\s|'/g, '').replace(/5/g, '');
  return { plain, withTones };
}

/** Query -> tone-marked compact form ("qing1 chu" -> "qīngchu"), or null if the query has no tones */
export function queryToMarked(q: string): string | null {
  const s = q.trim().toLowerCase();
  if (/[\u0300-\u036f]/.test(s.normalize('NFD'))) return s.normalize('NFC').replace(/[\s']/g, '');
  if (!/[a-zü:v]+[1-5]/.test(s)) return null;
  return s.replace(/[\s']/g, '').replace(/([a-zü:v]+?)([1-5])/g, (_, b, t) => (t === '5' ? b.replace(/u:|v/g, 'ü') : numToMark(b + t)));
}

export const compactPy = (py: string) => py.toLowerCase().normalize('NFC').replace(/[\s'·-]/g, '');

export function syllable(py: string): string {
  return stripTones(py).replace(/[^a-zv]/g, '');
}

export function toneOf(py: string): number {
  const n = toNumbered(py);
  return Number(n.slice(-1));
}
