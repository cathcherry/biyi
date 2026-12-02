// Writing diagnosis: self-assessment per character, by level, in small resumable batches.
// Shows a context word (to disambiguate homophones) and hides the character until requested.

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { CharLink, LevelTag, PageHead } from '../components/ui';
import { Glyph } from '../components/Glyph';
import { safeGloss } from './Session';
import { candidateWords } from '../pedagogy/session';
import { gloss } from '../data/store';
import { Kbd, useHotkeys, useScrollTop } from '../components/hotkeys';
import { spread } from '../pedagogy/order';
import { levelLabel, levelsOf } from '../data/curriculum';

export const DIAG_LEVELS = [
  { zh: '没学过', pt: 'Nunca aprendi este caractere', en: 'Never learned it' },
  { zh: '认识，不会写', pt: 'Reconheço, mas não sei escrever', en: 'Recognise, cannot write' },
  { zh: '记得一部分', pt: 'Lembro parcialmente', en: 'Partially remember' },
  { zh: '会写，有错', pt: 'Escrevo com alguns erros', en: 'Write with some errors' },
  { zh: '会写，有把握', pt: 'Consigo escrever com segurança', en: 'Write confidently' },
  { zh: '完全掌握', pt: 'Domino completamente', en: 'Fully mastered' },
];

export default function Diagnostic() {
  const { lx, progress, update, setDiagnosis, L, lang } = useApp();
  const [level, setLevel] = useState<number>(1);
  const [batch, setBatch] = useState(20);
  const [method, setMethod] = useState<'recall' | 'list'>('recall');
  const chars = useMemo(() => lx.chars.filter((e) => e.lv === level), [lx, level]);
  const pending = chars.filter((e) => progress.chars[e.c]?.diag === undefined);
  const pos = progress.diag[level]?.pos ?? 0;

  return (
    <>
      <PageHead zh="写字诊断" sub={L('Diagnóstico da capacidade de escrita — não é um teste de leitura', 'Handwriting diagnosis — not a reading test')} />
      <div className="toolbar">
        <div className="chips">
          {levelsOf(progress.settings.curriculum).filter((l) => l < 10).map((l) => {
            const all = lx.chars.filter((e) => e.lv === l);
            const done = all.filter((e) => progress.chars[e.c]?.diag !== undefined).length;
            return <button key={l} className={`chip ${level === l ? 'on' : ''}`} onClick={() => setLevel(l)}>{levelLabel(l, progress.settings.curriculum)} <small>{done}/{all.length}</small></button>;
          })}
        </div>
        <div className="chips">
          <button className={`chip ${method === 'recall' ? 'on' : ''}`} onClick={() => setMethod('recall')}>{L('Um por vez (com escrita)', 'One at a time (write)')}</button>
          <button className={`chip ${method === 'list' ? 'on' : ''}`} onClick={() => setMethod('list')}>{L('Lista rápida', 'Quick list')}</button>
        </div>
        <label className="inline">{L('Lote', 'Batch')} <select value={batch} onChange={(e) => setBatch(Number(e.target.value))}>{[10, 20, 40, 80].map((n) => <option key={n}>{n}</option>)}</select></label>
      </div>
      <p className="muted small">{L('Recomendado: “um por vez”. Leia a palavra e o significado, tente escrever o caractere destacado no papel, revele e avalie com honestidade. Reconhecer não equivale a saber escrever.', 'Recommended: “one at a time”. Read the word and meaning, try to write the highlighted character on paper, reveal, and rate honestly. Recognising is not writing.')}</p>
      {method === 'recall'
        ? <RecallDiag key={level} level={level} batch={batch} />
        : <ListDiag chars={chars.map((e) => e.c)} batch={batch} start={pos} onPos={(p) => update((x) => ({ ...x, diag: { ...x.diag, [level]: { level, pos: p } } }))} />}
      <p className="muted small">{L(`Pendentes neste nível: ${pending.length} de ${chars.length}.`, `Pending in this level: ${pending.length} of ${chars.length}.`)}</p>
      {void setDiagnosis}{void lang}{void gloss}
    </>
  );
}

function RecallDiag({ level, batch }: { level: number; batch: number }) {
  const { lx, progress, setDiagnosis, L, lang } = useApp();
  const [round, setRound] = useState(0);
  // the queue is fixed for the duration of a batch, recomputed for the next one
  // context words avoid other characters of this batch, and the order keeps any character that was
  // displayed (cue or revealed answer) away from the next items where it is the hidden target
  const plan = useMemo(() => {
    const cs = lx.chars.filter((e) => e.lv === level && progress.chars[e.c]?.diag === undefined).slice(0, batch).map((e) => e.c);
    const avoid = new Set(cs);
    const withWords = cs.map((c) => {
      const all = candidateWords(lx, c, [level, 7]);
      const clean = all.filter((w) => ![...w.s].some((ch) => ch !== c && avoid.has(ch)));
      return { c, w: (clean.length ? clean : all)[0] };
    });
    return spread(withWords, (x) => ({ targets: [x.c], shown: x.w ? [...x.w.s] : [x.c] }));
  }, [level, batch, round]);
  const queue = plan.map((x) => x.c);
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => setShown(false), [i]);
  const card = useScrollTop<HTMLDivElement>(`${round}`);
  // on small screens the rating buttons sit below the prompt: bring them into view on reveal
  useEffect(() => { if (shown) document.querySelector('.diag-answer')?.scrollIntoView({ block: 'nearest' }); }, [shown]);
  const done = !queue.length || i >= queue.length;
  const c = queue[i];
  const rate = (lvl: number) => { if (!c) return; setDiagnosis(c, lvl); setLast(c); setI(i + 1); };
  useHotkeys({
    space: () => (done ? undefined : shown ? undefined : setShown(true)),
    enter: () => { if (!done && !shown) setShown(true); else if (i >= queue.length && queue.length) { setRound(round + 1); setI(0); } },
    ...Object.fromEntries(DIAG_LEVELS.map((_, k) => [String(k + 1), () => shown && rate(k)])),
    s: () => !done && setI(i + 1),
    arrowright: () => !done && setI(i + 1),
    arrowleft: () => i > 0 && setI(i - 1),
    backspace: () => i > 0 && setI(i - 1),
  });
  if (!queue.length) return <div className="empty">{L('Todos os caracteres deste nível já foram avaliados. Você pode reavaliá-los na lista rápida.', 'Every character in this level is assessed. You can re-rate them in the quick list.')}</div>;
  if (i >= queue.length) return (
    <div className="empty">
      <p>{L('Lote concluído e salvo.', 'Batch complete and saved.')}</p>
      <button className="btn primary" onClick={() => { setRound(round + 1); setI(0); }}>{L('Próximo lote', 'Next batch')} <Kbd k="↵" /></button>
    </div>
  );
  const e = lx.byChar.get(c)!;
  const w = plan[i].w;
  return (
    <div className={`diag-card compact ${shown ? 'shown' : ''}`} ref={card}>
      <div className="diag-top muted small">
        <span>{i + 1} / {queue.length} · <LevelTag lv={e.lv} /></span>
        <span className="hk-help">{L('atalhos', 'shortcuts')}: <Kbd k="espaço" /> {L('revelar', 'reveal')} · <Kbd k="1" />–<Kbd k="6" /> {L('avaliar', 'rate')} · <Kbd k="S" /> {L('pular', 'skip')} · <Kbd k="←" /> {L('voltar', 'back')}</span>
      </div>
      <div className="diag-main">
        <div className="diag-prompt">
          {w && (
            <div className="boxes han">{[...w.s].map((ch, k) => <span key={k} className={`box ${ch === c ? 'target' : ''}`}>{ch === c ? (shown ? ch : '') : ch}</span>)}</div>
          )}
          <p className="py">{w ? w.py : e.py[0]}</p>
          <p className="gloss">{w ? safeGloss(w.en) : gloss(e, lang)}</p>
          {!shown && <button className="btn primary big" onClick={() => setShown(true)}>{L('Revelar', 'Reveal')} <Kbd k="espaço" /></button>}
        </div>
        {shown && (
          <div className="diag-answer">
            <div className="diag-reveal"><Glyph c={c} size={110} mode="roles" grid="tian" /><CharLink c={c} className="huge" /></div>
            <div className="diag-buttons">
              {DIAG_LEVELS.map((d, k) => (
                <button key={k} className={`btn diag d${k}`} onClick={() => rate(k)}><span className="han"><Kbd k={String(k + 1)} /> {d.zh}</span><span>{d[lang]}</span></button>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="row gap-s">
        {i > 0 && <button className="btn ghost small" onClick={() => setI(i - 1)}>← {L('Voltar', 'Back')}</button>}
        <button className="btn ghost small" onClick={() => setI(i + 1)}>{L('Pular', 'Skip')} <Kbd k="S" /></button>
        {last && <span className="small muted">{L('salvo: ', 'saved: ')}<span className="han">{last}</span></span>}
      </div>
    </div>
  );
}

function ListDiag({ chars, batch, start, onPos }: { chars: string[]; batch: number; start: number; onPos: (p: number) => void }) {
  const { progress, setDiagnosis, L, lang } = useApp();
  const [page, setPage] = useState(Math.floor(start / batch));
  const slice = chars.slice(page * batch, page * batch + batch);
  const pages = Math.ceil(chars.length / batch);
  useEffect(() => onPos(page * batch), [page]);
  return (
    <div>
      <table className="diag-table">
        <thead><tr><th></th>{DIAG_LEVELS.map((d, k) => <th key={k} title={d[lang]}><span className="han">{d.zh}</span></th>)}</tr></thead>
        <tbody>
          {slice.map((c) => (
            <tr key={c}>
              <td><CharLink c={c} className="han big-link" /></td>
              {DIAG_LEVELS.map((_, k) => (
                <td key={k}><input type="radio" name={'d' + c} aria-label={DIAG_LEVELS[k][lang]} checked={progress.chars[c]?.diag === k} onChange={() => setDiagnosis(c, k)} /></td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row gap-s">
        <button className="btn" disabled={page === 0} onClick={() => setPage(page - 1)}>←</button>
        <span className="muted">{page + 1} / {pages}</span>
        <button className="btn" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>→</button>
        <span className="muted small">{L('Esta lista mostra os caracteres: use-a para quem já fez o diagnóstico por escrita.', 'This list shows the characters: use it for quick re-rating.')}</span>
      </div>
    </div>
  );
}
