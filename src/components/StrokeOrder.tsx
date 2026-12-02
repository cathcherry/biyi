// Stroke order: animated (hanzi-writer, local data) and as numbered static frames for copying on paper.

import { useEffect, useRef, useState } from 'react';
import HanziWriter from 'hanzi-writer';
import { Glyph, loadStrokes, useStrokes } from './Glyph';
import { useApp } from '../progress/AppContext';

export function StrokeAnimation({ c, size = 220 }: { c: string; size?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const writer = useRef<HanziWriter | null>(null);
  const { L } = useApp();
  const [ok, setOk] = useState(true);
  useEffect(() => {
    if (!ref.current) return;
    ref.current.innerHTML = '';
    const css = getComputedStyle(document.documentElement);
    try {
      writer.current = HanziWriter.create(ref.current, c, {
        width: size, height: size, padding: 8, showOutline: true,
        strokeColor: css.getPropertyValue('--ink').trim() || '#222',
        outlineColor: css.getPropertyValue('--ghost').trim() || '#ddd',
        radicalColor: css.getPropertyValue('--sem').trim() || '#2f6f73',
        strokeAnimationSpeed: 1, delayBetweenStrokes: 220,
        charDataLoader: (ch: string, onLoad: (d: any) => void, onErr: (e?: any) => void) => {
          loadStrokes(ch).then((d) => (d ? onLoad(d) : (setOk(false), onErr())));
        },
      });
    } catch { setOk(false); }
    return () => { writer.current = null; };
  }, [c, size]);
  if (!ok) return <p className="muted">{L('Sem dados de traços para este caractere.', 'No stroke data for this character.')}</p>;
  return (
    <div className="stroke-anim">
      <div ref={ref} className="stroke-canvas" style={{ width: size, height: size }} />
      <div className="row gap-s">
        <button className="btn" onClick={() => writer.current?.animateCharacter()}>{L('Animar', 'Animate')}</button>
        <button className="btn ghost" onClick={() => writer.current?.loopCharacterAnimation()}>{L('Repetir', 'Loop')}</button>
      </div>
    </div>
  );
}

export function StrokeFrames({ c, size = 64 }: { c: string; size?: number }) {
  const data = useStrokes(c);
  if (!data) return null;
  return (
    <ol className="stroke-frames">
      {data.strokes.map((_, i) => (
        <li key={i}>
          <Glyph c={c} size={size} upTo={i + 1} current={i} grid="tian" />
          <span>{i + 1}</span>
        </li>
      ))}
    </ol>
  );
}
