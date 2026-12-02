// 打印练习 — printable worksheets (browser print / save as PDF). Memory sheets never print the answer beside the writing space.

import { useMemo, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { PageHead } from '../components/ui';
import { Glyph, GridLines } from '../components/Glyph';
import { dueChars, pickWord, problemChars } from '../pedagogy/session';
import { gloss, isHan, segment } from '../data/store';
import { levelLabel, levelsOf } from '../data/curriculum';
import type { WordEntry } from '../data/types';
import { safeGloss } from './Session';

type Sheet = 'practice' | 'recall' | 'dictation' | 'pinyin' | 'family' | 'cloze' | 'fulltext';
type Src = 'due' | 'errors' | 'level' | 'custom' | 'family';

const SHEETS: { id: Sheet; zh: string; pt: string; en: string }[] = [
  { id: 'practice', zh: '描红练习', pt: 'Grade de prática (com/sem modelo)', en: 'Practice grid (with/without model)' },
  { id: 'recall', zh: '默写纸', pt: 'Folha de recuperação de memória', en: 'Memory-recall sheet' },
  { id: 'dictation', zh: '听写纸', pt: 'Ditado numerado', en: 'Numbered dictation' },
  { id: 'pinyin', zh: '看拼音写词', pt: 'Lista de palavras em pinyin', en: 'Pinyin word list' },
  { id: 'family', zh: '声旁家族练习', pt: 'Exercício de família fonética', en: 'Phonetic family exercise' },
  { id: 'cloze', zh: '课文填空', pt: 'Texto com lacunas', en: 'Text with gaps' },
  { id: 'fulltext', zh: '全文默写', pt: 'Reprodução integral de texto', en: 'Full text reproduction' },
];

interface Item { c: string; w?: WordEntry }

export default function Print({ preset }: { preset?: string[] }) {
  const { lx, progress, L, lang } = useApp();
  const texts = [...lx.texts, ...progress.userTexts];
  const presetText = preset?.[0] === 'text' ? preset[1] : undefined;
  const [sheet, setSheet] = useState<Sheet>(presetText ? 'cloze' : 'recall');
  const [src, setSrc] = useState<Src>('due');
  const [level, setLevel] = useState(4);
  const [count, setCount] = useState(20);
  const [custom, setCustom] = useState('');
  const [fam, setFam] = useState(lx.families[0]?.pho || '');
  const [grid, setGrid] = useState<'mi' | 'tian' | 'none'>('tian');
  const [cell, setCell] = useState(16); // mm
  const [reps, setReps] = useState(8);
  const [model, setModel] = useState(true);
  const [traces, setTraces] = useState(2);
  const [textId, setTextId] = useState(presetText || texts[0]?.id || '');
  const [pct, setPct] = useState(30);
  const [key, setKey] = useState(true);
  const [seed, setSeed] = useState(1);

  const items: Item[] = useMemo(() => {
    let cs: string[] = [];
    if (src === 'due') cs = dueChars(lx, progress).map((e) => e.c);
    if (src === 'errors') cs = problemChars(lx, progress, count);
    if (src === 'level') cs = lx.chars.filter((e) => e.lv === level).map((e) => e.c).sort(() => Math.random() - 0.5);
    if (src === 'custom') cs = [...new Set([...custom].filter((c) => lx.byChar.has(c)))];
    if (src === 'family') cs = lx.familyByPho.get(fam)?.members.map((m) => m.c) || [];
    return cs.slice(0, count).map((c) => ({ c, w: pickWord(lx, c, [1, 2, 3, 4, 5, 6, 7]) }));
  }, [src, level, count, custom, fam, seed, lx]);

  const text = texts.find((t) => t.id === textId);
  const cellStyle = { width: `${cell}mm`, height: `${cell}mm` };
  const Cell = ({ c, ghost, solid }: { c?: string; ghost?: boolean; solid?: boolean }) => (
    <span className="pcell" style={cellStyle}>
      {c ? <Glyph c={c} size={200} grid={grid === 'none' ? 'none' : grid} ghost={ghost} mode="plain" className={solid ? '' : 'ghosted'} /> : <svg viewBox="0 0 1024 1024" width="100%" height="100%">{grid !== 'none' ? <GridLines kind={grid} /> : <rect x="3" y="3" width="1018" height="1018" fill="none" stroke="var(--grid)" strokeWidth="8" />}</svg>}
    </span>
  );
  const blanks = (n: number) => Array.from({ length: n }, (_, i) => <Cell key={i} />);
  const usesChars = ['practice', 'recall', 'dictation', 'pinyin', 'family'].includes(sheet);
  const title = SHEETS.find((s) => s.id === sheet)!;

  // text tokens for cloze
  const clozeHidden = useMemo(() => {
    if (!text) return new Set<string>();
    const keys: string[] = [];
    text.sentences.forEach((s, si) => segment(s.zh, lx).forEach((tok, ti) => [...tok].some(isHan) && keys.push(si + ':' + ti)));
    const n = Math.round((keys.length * pct) / 100);
    return new Set(keys.sort(() => Math.random() - 0.5).slice(0, n));
  }, [text, pct, seed]);

  return (
    <>
      <div className="no-print">
        <PageHead zh="打印练习" sub={L('Folhas para imprimir ou salvar em PDF (Ctrl/Cmd + P)', 'Sheets to print or save as PDF (Ctrl/Cmd + P)')}>
          <button className="btn primary" onClick={() => window.print()}>{L('Imprimir / PDF', 'Print / PDF')}</button>
        </PageHead>
        <div className="print-config">
          <label>{L('Tipo de folha', 'Sheet type')}<select value={sheet} onChange={(e) => setSheet(e.target.value as Sheet)}>{SHEETS.map((s) => <option key={s.id} value={s.id}>{s.zh} · {s[lang]}</option>)}</select></label>
          {usesChars && sheet !== 'family' && (
            <label>{L('Origem', 'Source')}<select value={src} onChange={(e) => setSrc(e.target.value as Src)}>
              <option value="due">{L('Revisões de hoje', 'Due today')}</option>
              <option value="errors">{L('Caderno de erros', 'Error notebook')}</option>
              <option value="level">{L('Nível HSK (aleatório)', 'HSK level (random)')}</option>
              <option value="custom">{L('Caracteres digitados', 'Typed characters')}</option>
              <option value="family">{L('Família fonética', 'Phonetic family')}</option>
            </select></label>
          )}
          {usesChars && src === 'level' && <label>{L('Nível', 'Level')}<select value={level} onChange={(e) => setLevel(Number(e.target.value))}>{levelsOf(progress.settings.curriculum).map((l) => <option key={l} value={l}>{levelLabel(l, progress.settings.curriculum)}</option>)}</select></label>}
          {usesChars && src === 'custom' && <label>{L('Caracteres', 'Characters')}<input className="han" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="清情请晴" /></label>}
          {usesChars && (src === 'family' || sheet === 'family') && <label>{L('Família', 'Family')}<select value={fam} onChange={(e) => { setFam(e.target.value); setSrc('family'); }}>{lx.families.filter((f) => f.members.length >= 3).map((f) => <option key={f.pho} value={f.pho}>{f.pho} ({f.members.length})</option>)}</select></label>}
          {usesChars && <label>{L('Quantidade', 'Count')}<input type="number" min={1} max={80} value={count} onChange={(e) => setCount(Number(e.target.value))} /></label>}
          {!usesChars && <label>{L('Texto', 'Text')}<select value={textId} onChange={(e) => setTextId(e.target.value)}>{texts.map((t) => <option key={t.id} value={t.id}>{t.title} · HSK{t.level}</option>)}</select></label>}
          {sheet === 'cloze' && <label>{L('Ocultar', 'Hide')} {pct}%<input type="range" min={10} max={90} step={5} value={pct} onChange={(e) => setPct(Number(e.target.value))} /></label>}
          <label>{L('Grade', 'Grid')}<select value={grid} onChange={(e) => setGrid(e.target.value as any)}><option value="mi">米字格</option><option value="tian">田字格</option><option value="none">{L('Simples', 'Plain')}</option></select></label>
          <label>{L('Tamanho da célula', 'Cell size')}<select value={cell} onChange={(e) => setCell(Number(e.target.value))}>{[10, 12, 14, 16, 18, 22, 26].map((n) => <option key={n} value={n}>{n} mm</option>)}</select></label>
          {sheet === 'practice' && <>
            <label>{L('Repetições por linha', 'Repetitions per row')}<input type="number" min={2} max={16} value={reps} onChange={(e) => setReps(Number(e.target.value))} /></label>
            <label className="inline"><input type="checkbox" checked={model} onChange={(e) => setModel(e.target.checked)} /> {L('Mostrar modelo', 'Show model')}</label>
            {model && <label>{L('Células para cobrir', 'Trace cells')}<input type="number" min={0} max={8} value={traces} onChange={(e) => setTraces(Number(e.target.value))} /></label>}
          </>}
          {sheet !== 'practice' && <label className="inline"><input type="checkbox" checked={key} onChange={(e) => setKey(e.target.checked)} /> {L('Gabarito em página separada', 'Answer key on a separate page')}</label>}
          <button className="btn ghost" onClick={() => setSeed(seed + 1)}>{L('Sortear de novo', 'Reshuffle')}</button>
        </div>
        {usesChars && !items.length && <p className="warn">{L('Nenhum caractere para esta origem.', 'No characters for this source.')}</p>}
      </div>

      <div className="print-area">
        <div className="sheet">
          <header className="sheet-head"><span className="han">笔忆 · {title.zh}</span><span>{L('Nome', 'Name')} ______ {L('Data', 'Date')} ______</span></header>

          {sheet === 'practice' && items.map((it, i) => (
            <div key={i} className="prow">
              {model ? <Cell c={it.c} solid /> : null}
              {model && Array.from({ length: traces }, (_, k) => <Cell key={'t' + k} c={it.c} ghost />)}
              {blanks(Math.max(0, reps - (model ? 1 + traces : 0)))}
              {!model && <span className="pnote">{it.w?.py} {it.w ? safeGloss(it.w.en).slice(0, 40) : ''}</span>}
            </div>
          ))}

          {sheet === 'recall' && <ol className="plist">{items.map((it, i) => (
            <li key={i}><span className="pprompt">{it.w ? `${it.w.py} — ${safeGloss(it.w.en).slice(0, 60)}` : `${lx.byChar.get(it.c)!.py[0]} — ${gloss(lx.byChar.get(it.c), lang)}`}</span><span className="prow inline">{blanks(it.w ? [...it.w.s].length : 1)}{blanks(2)}</span></li>
          ))}</ol>}

          {sheet === 'dictation' && <ol className="plist dict">{items.map((it, i) => (
            <li key={i}><span className="prow inline">{blanks(it.w ? [...it.w.s].length : 1)}</span></li>
          ))}</ol>}

          {sheet === 'pinyin' && <ol className="plist">{items.map((it, i) => (
            <li key={i}><span className="pprompt py">{it.w?.py || lx.byChar.get(it.c)!.py[0]}</span><span className="prow inline">{blanks(it.w ? [...it.w.s].length : 1)}</span></li>
          ))}</ol>}

          {sheet === 'family' && (() => {
            const f = lx.familyByPho.get(fam);
            if (!f) return null;
            return (
              <>
                <p>{L('Componente compartilhado', 'Shared component')}: <span className="han big">{f.pho}</span> ({f.py[0]}). {L('Complete cada palavra com o membro correto da família.', 'Complete each word with the right family member.')}</p>
                <ol className="plist">{f.members.map((m) => {
                  const e = lx.byChar.get(m.c)!;
                  const w = e.uw[0] !== undefined ? lx.words[e.uw[0]] : undefined;
                  return <li key={m.c}><span className="pprompt">{w ? <span className="han">{[...w.s].map((ch, k) => <span key={k}>{ch === m.c ? '＿' : ch}</span>)}</span> : ''} · {w?.py || e.py[0]} · {w ? safeGloss(w.en).slice(0, 50) : gloss(e, lang)}</span><span className="prow inline">{blanks(1)}{blanks(3)}</span></li>;
                })}</ol>
              </>
            );
          })()}

          {sheet === 'cloze' && text && (
            <div className="ptext han" style={{ fontSize: `${Math.max(12, cell * 0.9)}pt` }}>
              <h2>{text.title}</h2>
              {text.sentences.map((s, si) => (
                <span key={si} className={s.p ? 'pbreak' : ''}>{segment(s.zh, lx).map((tok, ti) => clozeHidden.has(si + ':' + ti) ? <span key={ti} className="pgap">{[...tok].map((_, k) => <span key={k} className="pcell inline" style={cellStyle} />)}</span> : <span key={ti}>{tok}</span>)}</span>
              ))}
            </div>
          )}

          {sheet === 'fulltext' && text && (
            <>
              <h2 className="han">{text.title}</h2>
              <p className="small">{L(`${[...text.sentences.map((s) => s.zh).join('')].length} células · escreva o texto inteiro de memória (pontuação ocupa uma célula).`, `${[...text.sentences.map((s) => s.zh).join('')].length} cells · write the whole text from memory (punctuation takes a cell).`)}</p>
              <div className="pgrid">{blanks(Math.ceil([...text.sentences.map((s) => s.zh).join('')].length * 1.1))}</div>
            </>
          )}
        </div>

        {key && sheet !== 'practice' && (
          <div className="sheet answer-key">
            <header className="sheet-head"><span className="han">答案 · {L('Gabarito', 'Answer key')} — {title.zh}</span></header>
            {usesChars && sheet !== 'family' && <ol className="keylist">{items.map((it, i) => <li key={i}><span className="han">{it.w?.s || it.c}</span> <span className="py small">{it.w?.py}</span></li>)}</ol>}
            {sheet === 'family' && <ol className="keylist">{lx.familyByPho.get(fam)?.members.map((m) => <li key={m.c} className="han">{m.c}</li>)}</ol>}
            {(sheet === 'cloze' || sheet === 'fulltext') && text && <div className="ptext han">{text.sentences.map((s, i) => <p key={i}>{s.zh}</p>)}</div>}
          </div>
        )}
      </div>
    </>
  );
}
