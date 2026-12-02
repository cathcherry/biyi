// Ordering that protects recall: a character that was just SHOWN (in a prompt cue or in a revealed
// answer — e.g. 候 while answering 时候) must not be the hidden target of one of the next items.

export interface Exposure { targets: string[]; shown: string[] }

/**
 * Greedy, stable reordering: keeps the original priority order where possible, but never places an
 * item whose targets were shown in the previous `gap` items. When no item fits (e.g. a tiny family),
 * picks the one whose conflict lies furthest back.
 */
function spreadOnce<T>(items: T[], exp: (t: T) => Exposure, gap: number): T[] {
  const pool = items.slice();
  const out: T[] = [];
  const shownAt = new Map<string, number>(); // char -> last position where it was shown
  while (pool.length) {
    let best = -1, bestDist = -1;
    for (let k = 0; k < pool.length; k++) {
      const e = exp(pool[k]);
      // distance to the most recent exposure of any of this item's targets
      let dist = Infinity;
      for (const c of e.targets) { const at = shownAt.get(c); if (at !== undefined) dist = Math.min(dist, out.length - at); }
      if (dist > gap) { best = k; break; }
      if (dist > bestDist) { bestDist = dist; best = k; }
    }
    const [it] = pool.splice(best, 1);
    const e = exp(it);
    for (const c of e.shown) shownAt.set(c, out.length);
    out.push(it);
  }
  return out;
}

/** Number of adjacent conflicts (a target shown within the previous `gap` items) — used by tests and reports. */
export function conflicts<T>(items: T[], exp: (t: T) => Exposure, gap = 6): number {
  let n = 0;
  items.forEach((it, i) => {
    const t = exp(it).targets;
    for (let j = Math.max(0, i - gap); j < i; j++) if (exp(items[j]).shown.some((c) => t.includes(c))) { n++; break; }
  });
  return n;
}

/**
 * Greedy, mostly stable reordering: keeps the original priority order where possible, but never places
 * an item whose targets were shown in the previous `gap` items. If the greedy pass gets stuck (dense
 * groups such as 清楚/情况/请问), it retries from perturbed orders and keeps the best arrangement.
 */
export function spread<T>(items: T[], exp: (t: T) => Exposure, gap = 6): T[] {
  let best = spreadOnce(items, exp, gap);
  let score = conflicts(best, exp, gap);
  for (let attempt = 0; score > 0 && attempt < 60; attempt++) {
    // move the conflicting items to the front, then shuffle lightly
    const bad = new Set(best.filter((it, i) => best.slice(Math.max(0, i - gap), i).some((x) => exp(x).shown.some((c) => exp(it).targets.includes(c)))));
    const seed = [...best.filter((x) => bad.has(x)), ...best.filter((x) => !bad.has(x))];
    for (let i = seed.length - 1; i > 0 && attempt > 0; i--) { if (Math.random() < 0.3) { const j = Math.floor(Math.random() * (i + 1)); [seed[i], seed[j]] = [seed[j], seed[i]]; } }
    const cand = spreadOnce(seed, exp, gap);
    const sc = conflicts(cand, exp, gap);
    if (sc < score) { best = cand; score = sc; }
  }
  return best;
}
