// Renders a character from its stroke outlines (Make Me a Hanzi / hanzi-writer-data),
// optionally colouring each graphic component and its function (semantic / phonetic).

import { useEffect, useState } from 'react';
import type { CharEntry } from '../data/types';
import { getLexicon } from '../data/store';

export interface StrokeFile { strokes: string[]; medians: number[][][] }

const cache = new Map<string, Promise<StrokeFile | null>>();
const base = import.meta.env.BASE_URL || './';

export function loadStrokes(c: string): Promise<StrokeFile | null> {
  if (!cache.has(c)) {
    cache.set(c, fetch(`${base}strokes/${encodeURIComponent(c)}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null));
  }
  return cache.get(c)!;
}

export function useStrokes(c: string) {
  const [data, setData] = useState<StrokeFile | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    setData(undefined);
    loadStrokes(c).then((d) => alive && setData(d));
    return () => { alive = false; };
  }, [c]);
  return data;
}

export type ColorMode = 'plain' | 'components' | 'roles';

/** CSS colour variable for component k of a character. */
export function compColor(e: CharEntry | undefined, k: number, mode: ColorMode): string {
  if (!e || k < 0 || mode === 'plain') return 'var(--ink)';
  const comp = e.comps[k];
  if (mode === 'roles') {
    if (e.ety?.pho && comp === e.ety.pho) return 'var(--pho)';
    if (e.ety?.sem && comp === e.ety.sem) return 'var(--sem)';
    if (e.rad && comp === e.rad) return 'var(--sem)';
    return 'var(--other)';
  }
  return `var(--c${k % 4})`;
}

export function roleOf(e: CharEntry | undefined, comp: string): 'pho' | 'sem' | 'rad' | 'other' {
  if (!e) return 'other';
  if (e.ety?.pho === comp) return 'pho';
  if (e.ety?.sem === comp) return 'sem';
  if (e.rad === comp) return 'rad';
  return 'other';
}

interface Props {
  c: string;
  size?: number;
  mode?: ColorMode;
  /** component indexes to emphasise; others are dimmed */
  focus?: number[];
  grid?: 'none' | 'tian' | 'mi';
  upTo?: number; // draw only the first N strokes (stroke-order frames)
  current?: number; // highlight stroke index
  ghost?: boolean;
  title?: string;
  className?: string;
}

export function Glyph({ c, size = 120, mode = 'plain', focus, grid = 'none', upTo, current, ghost, title, className }: Props) {
  const data = useStrokes(c);
  const e = getLexicon().byChar.get(c);
  const n = data?.strokes.length ?? 0;
  const smap = e?.smap && e.smap.length === n ? e.smap : null;
  return (
    <svg className={`glyph ${className || ''}`} width={size} height={size} viewBox="0 0 1024 1024" role="img" aria-label={title || c}>
      {grid !== 'none' && <GridLines kind={grid} />}
      {data === null && (
        <text x="512" y="800" fontSize="860" textAnchor="middle" className="glyph-fallback">{c}</text>
      )}
      {data && (
        <g transform="scale(1,-1) translate(0,-900)">
          {data.strokes.map((d, i) => {
            if (upTo !== undefined && i >= upTo) return null;
            const k = smap ? smap[i] : -1;
            let fill = ghost ? 'var(--ghost)' : compColor(e, k, mode);
            let opacity = 1;
            if (focus && !ghost) opacity = focus.includes(k) ? 1 : 0.22;
            if (current !== undefined) {
              if (i === current) fill = 'var(--accent)';
              else if (!ghost) fill = 'var(--ink)';
            }
            return <path key={i} d={d} fill={fill} opacity={opacity} />;
          })}
        </g>
      )}
    </svg>
  );
}

export function GridLines({ kind }: { kind: 'tian' | 'mi' }) {
  return (
    <g className="grid-lines" stroke="var(--grid)" strokeWidth="6" fill="none">
      <rect x="3" y="3" width="1018" height="1018" strokeWidth="8" />
      <line x1="512" y1="0" x2="512" y2="1024" strokeDasharray="28 22" />
      <line x1="0" y1="512" x2="1024" y2="512" strokeDasharray="28 22" />
      {kind === 'mi' && (
        <>
          <line x1="0" y1="0" x2="1024" y2="1024" strokeDasharray="28 22" />
          <line x1="1024" y1="0" x2="0" y2="1024" strokeDasharray="28 22" />
        </>
      )}
    </g>
  );
}

/** Small inline swatches that explain the colour coding. */
export function RoleLegend({ L }: { L: (pt: string, en: string) => string }) {
  return (
    <div className="legend">
      <span><i style={{ background: 'var(--sem)' }} />{L('semântico / radical', 'semantic / radical')}</span>
      <span><i style={{ background: 'var(--pho)' }} />{L('fonético', 'phonetic')}</span>
      <span><i style={{ background: 'var(--other)' }} />{L('outro componente', 'other component')}</span>
    </div>
  );
}
