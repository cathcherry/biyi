// Session runner: present a prompt (answer hidden) → student writes on paper → reveal → self-classify → schedule.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../progress/AppContext';
import type { SessionItem, SessionState } from '../progress/model';
import { Glyph, RoleLegend, roleOf } from '../components/Glyph';
import { StrokeAnimation, StrokeFrames } from '../components/StrokeOrder';
import { CharLink, Empty, go, LevelTag, PageHead, SpeakButton, StageTag } from '../components/ui';
import { ERROR_TYPES, gradeFromErrors, type ErrorId } from '../pedagogy/errors';
import { speak, ttsAvailable, chineseVoices } from '../audio/tts';
import { gloss, homophoneCount, isHan, STRUCTURES, type Lexicon } from '../data/store';
import type { WordEntry } from '../data/types';
import { exposureOf, makeItem } from '../pedagogy/session';
import { PhotoCapture } from './Photos';
import { Kbd, useHotkeys, useScrollTop } from '../components/hotkeys';

/** One key per self-assessment option: digits for successes, letters (left hand rows) for error types. */
export const ERROR_KEYS: Record<ErrorId, string> = {
  easy: '1', hard: '2', order: '3',
  forgot: 'q', shape: 'w', forgotRadical: 'e', swapRadical: 'r', forgotPhonetic: 't', confused: 'y',
  missingStroke: 'a', extraStroke: 's', wrongStroke: 'd', position: 'f',
};

export const MODE_LABEL: Record<string, { zh: string; pt: string; en: string }> = {
  meaning: { zh: '看意思写', pt: 'Recuperação por significado', en: 'Recall from meaning' },
  pinyin: { zh: '看拼音写', pt: 'Recuperação por pinyin', en: 'Recall from pinyin' },
  dictation: { zh: '听写', pt: 'Ditado', en: 'Dictation' },
  word: { zh: '补全词语', pt: 'Completar a palavra', en: 'Complete the word' },
  sentence: { zh: '补全句子', pt: 'Completar a frase', en: 'Complete the sentence' },
  components: { zh: '部件重组', pt: 'Reconstrução por componentes', en: 'Rebuild from components' },
  visual: { zh: '看后默写', pt: 'Memorização visual → recuperação', en: 'Look, hide, recall' },
  phrase: { zh: '整句默写', pt: 'Frase completa de memória', en: 'Whole sentence from memory' },
  intro: { zh: '新字', pt: 'Caractere novo', en: 'New character' },
};

/** Remove Chinese characters from glosses shown in prompts so the answer never leaks. */
export const safeGloss = (s: string) => s.replace(/\p{Script=Han}+(\|\p{Script=Han}+)?(\[[^\]]*\])?/gu, '～');

function wordEntry(lx: Lexicon, w?: string): WordEntry | undefined {
  return w ? lx.wordsByForm.get(w)?.[0] : undefined;
}

export default function SessionView() {
  const { progress, update, L } = useApp();
  const s = progress.session;
  if (!s) return (
    <>
      <PageHead zh="学习" sub={L('Nenhuma sessão em andamento', 'No session in progress')} />
      <Empty>{L('Comece uma sessão em ', 'Start a session from ')}<a href="#/">今日学习</a>.</Empty>
    </>
  );
  if (s.idx >= s.items.length) return <Summary s={s} onClose={() => { update((p) => ({ ...p, session: undefined })); go(''); }} />;
  return <Runner key={s.id + ':' + s.idx} s={s} />;
}

function Runner({ s }: { s: SessionState }) {
  const { lx, progress, update, record, L, lang } = useApp();
  const item = s.items[s.idx];
  const e = lx.byChar.get(item.c)!;
  const [revealed, setRevealed] = useState(item.mode === 'intro');
  const [hints, setHints] = useState<string[]>([]);
  const [errors, setErrors] = useState<ErrorId[]>([]);
  const [wrote, setWrote] = useState('');
  const [conf, setConf] = useState('');
  const [note, setNote] = useState('');
  const [others, setOthers] = useState<string[]>([]);
  const [showStrokes, setShowStrokes] = useState(false);
  const [photo, setPhoto] = useState<string | undefined>();
  const started = useRef(Date.now());
  const w = wordEntry(lx, item.word);
  const sentence = item.sentenceId ? lx.sentences.find((x) => x.id === item.sentenceId) : undefined;
  const answerText = sentence ? (item.mode === 'phrase' ? sentence.zh : sentence.target) : w?.s || item.c;

  const advance = (retry?: SessionItem) => {
    update((p) => {
      if (!p.session) return p;
      const items = p.session.items.slice();
      items[p.session.idx] = { ...items[p.session.idx], done: true, result: gradeFromErrors(errors) };
      if (retry) {
        // re-ask the failed character a few items later, at a place where neither its context word
        // reveals an upcoming target nor a recent item displayed it
        const exp = (x: SessionItem) => exposureOf(lx, x);
        const r = exp(retry);
        let at = Math.min(items.length, p.session.idx + 4);
        for (let k = at; k <= Math.min(items.length, at + 6); k++) {
          const before = items.slice(Math.max(p.session.idx + 1, k - 3), k).some((x) => exp(x).shown.some((ch) => r.targets.includes(ch) && ch !== retry.c));
          const after = items.slice(k, k + 3).some((x) => r.shown.some((ch) => exp(x).targets.includes(ch)));
          if (!before && !after) { at = k; break; }
        }
        items.splice(at, 0, retry);
      }
      return { ...p, session: { ...p.session, items, idx: p.session.idx + 1 } };
    });
  };

  const submit = () => {
    const g = gradeFromErrors(errors);
    if (g < 0) return;
    const ms = Date.now() - started.current;
    record(item.c, item, errors, { wrote: wrote || undefined, conf: conf || undefined, note: note || undefined, cued: hints.length > 0, hints: hints.length ? hints : undefined, media: photo ? { id: photo } : undefined }, ms);
    for (const o of others) record(o, { mode: item.mode, word: item.word, sentenceId: item.sentenceId }, ['forgot'], { note: L('na mesma resposta de ', 'in the same answer as ') + item.c });
    const pending = new Set(s.items.slice(s.idx + 1).map((x) => x.c));
    const retry = g <= 1 && !item.retry ? makeItem(lx, item.c, progress, Math.random() < 0.5 ? 'visual' : 'word', { retry: true }, pending) : undefined;
    advance(retry);
  };

  const finishIntro = () => {
    update((p) => ({ ...p, chars: { ...p.chars, [item.c]: { ...(p.chars[item.c] || {}), introduced: Date.now() } } }));
    advance();
  };

  const done = s.items.filter((x) => x.done).length;
  const label = MODE_LABEL[item.mode] || MODE_LABEL.meaning;
  // "correct" verdicts (easy/hard) are exclusive; error types can be combined (and with "wrong stroke order")
  const toggle = (id: ErrorId) => setErrors((x) => {
    if (x.includes(id)) return x.filter((y) => y !== id);
    if (id === 'easy' || id === 'hard') return [id];
    return [...x.filter((y) => y !== 'easy' && y !== 'hard'), id];
  });

  // keyboard: one hand on the pen, the other on the keys
  const top = useScrollTop<HTMLDivElement>(s.idx);
  useHotkeys({
    space: () => (item.mode === 'intro' ? finishIntro() : !revealed && setRevealed(true)),
    enter: () => (item.mode === 'intro' ? finishIntro() : !revealed ? setRevealed(true) : errors.length ? submit() : undefined),
    ...Object.fromEntries(ERROR_TYPES.map((t) => [ERROR_KEYS[t.id], () => revealed && toggle(t.id)])),
    o: () => revealed && setShowStrokes((x) => !x),
    p: () => revealed && (document.querySelector('.photo-capture button') as HTMLButtonElement | null)?.click(),
    escape: () => go(''),
  });

  return (
    <div className="session" ref={top}>
      <div className="session-bar">
        <button className="btn ghost" onClick={() => go('')}>← {L('Pausar', 'Pause')}</button>
        <div className="progressline" aria-label="progress"><span style={{ width: `${(done / s.items.length) * 100}%` }} /></div>
        <span className="muted small">{s.idx + 1} / {s.items.length}</span>
      </div>
      <div className="mode-label"><span className="han">{label.zh}</span> · {label[lang]}{item.retry && <em> · {L('nova tentativa', 'retry')}</em>}</div>

      {!(revealed && item.mode !== 'intro') && <section className="prompt-card">
        {item.mode === 'intro' ? <Intro c={item.c} /> : <Prompt item={item} w={w} sentence={sentence} hints={hints} setHints={setHints} revealed={revealed} />}
      </section>}

      {item.mode !== 'intro' && !revealed && (
        <div className="reveal-row">
          <p className="muted">{item.mode === 'components'
            ? L('Escreva no papel os componentes e depois o caractere completo.', 'Write the components on paper, then the full character.')
            : L('Escreva a resposta no papel. Depois revele.', 'Write the answer on paper, then reveal.')}</p>
          <button className="btn primary big" onClick={() => setRevealed(true)}>{L('Revelar resposta', 'Reveal answer')} <Kbd k={L('espaço', 'space')} /></button>
        </div>
      )}

      {item.mode === 'intro' && (
        <div className="reveal-row">
          <p className="muted">{L('Estude a forma e a ordem dos traços; copie 2–3 vezes no papel. Ele voltará mais adiante, oculto.', 'Study the form and stroke order; copy it 2–3 times. It will come back later, hidden.')}</p>
          <button className="btn primary big" onClick={finishIntro}>{L('Continuar', 'Continue')} <Kbd k={L('espaço', 'space')} /></button>
        </div>
      )}

      {item.mode !== 'intro' && revealed && (
        <section className="answer two-col">
          <div className="answer-left">
          <div className="answer-main">
            <div className="answer-word han">
              {[...answerText].map((ch, i) => (
                <span key={i} className={ch === item.c ? 'target' : isHan(ch) && answerText.length > 1 ? 'other' : ''}>{ch}</span>
              ))}
            </div>
            {sentence && <p className="py">{sentence.py}</p>}
            {sentence && <p className="tr">{sentence.pt}</p>}
            {!sentence && w && <p className="py">{w.py} <SpeakButton text={w.s} /></p>}
            {!sentence && w && <p className="tr">{safeGloss(w.en)}</p>}
          </div>
          <div className="answer-glyph">
            <Glyph c={item.c} size={150} mode="roles" grid="mi" />
            <div>
              <div className="row gap-s"><CharLink c={item.c} className="big-link" /> <LevelTag lv={e.lv} /> <StageTag c={item.c} /></div>
              <p className="py">{e.py.join(' · ')}</p>
              <p>{gloss(e, lang)}</p>
              <Decomp c={item.c} />
              <RoleLegend L={L} />
              <button className="btn ghost small" onClick={() => setShowStrokes((x) => !x)}>{showStrokes ? L('Ocultar ordem dos traços', 'Hide stroke order') : L('Ordem dos traços', 'Stroke order')} ({e.sc}) <Kbd k="O" /></button>
            </div>
          </div>
          {showStrokes && <div className="strokes-box"><StrokeAnimation c={item.c} size={180} /><StrokeFrames c={item.c} size={48} /></div>}
          </div>

          <div className="grade">
            <h3>{L('Como foi a sua escrita de', 'How did you write')} <span className="han accent">{item.c}</span>?</h3>
            <div className="err-grid compact">
              {[...ERROR_TYPES.filter((t) => t.ok).reverse(), ...ERROR_TYPES.filter((t) => !t.ok)].map((t) => (
                <button key={t.id} aria-pressed={errors.includes(t.id)} className={`err ${errors.includes(t.id) ? 'on' : ''} ${t.ok ? 'ok' : ''}`} onClick={() => toggle(t.id)}>
                  <Kbd k={ERROR_KEYS[t.id].toUpperCase()} /><span className="err-txt"><span className="han">{t.zh}</span><span>{t[lang]}</span></span>
                </button>
              ))}
            </div>
            {errors.length > 0 && errors.some((x) => !['easy', 'hard'].includes(x)) && (
              <div className="err-details">
                <label>{L('O que escrevi no lugar (caractere, componente ou descrição — não precisa existir no Unicode)', 'What I wrote instead (character, component or description — need not exist in Unicode)')}
                  <input value={wrote} onChange={(ev) => setWrote(ev.target.value)} placeholder={L('己 / “页 sem o último traço”', '己 / “页 missing last stroke”')} maxLength={80} />
                </label>
                {(errors.includes('confused') || errors.includes('swapRadical')) && (
                  <label>{L('Confundi com o caractere', 'Confused with character')}
                    <input value={conf} onChange={(ev) => setConf([...ev.target.value].filter(isHan).slice(0, 1).join(''))} placeholder="情" />
                  </label>
                )}
                <label className="wide">{L('Observação', 'Note')}
                  <input value={note} onChange={(ev) => setNote(ev.target.value)} placeholder={L('ex.: lembrei o formato, mas esqueci 口', 'e.g. remembered the shape, forgot 口')} />
                </label>
              </div>
            )}
            {[...new Set([...answerText].filter((ch) => isHan(ch) && ch !== item.c && lx.byChar.has(ch)))].length > 0 && (
              <div className="others">
                <span className="muted small">{L('Outros caracteres desta resposta que não consegui escrever:', 'Other characters in this answer I could not write:')}</span>
                <div className="chips">
                  {[...new Set([...answerText].filter((ch) => isHan(ch) && ch !== item.c && lx.byChar.has(ch)))].map((ch) => (
                    <button key={ch} className={`chip han ${others.includes(ch) ? 'on bad' : ''}`} onClick={() => setOthers((o) => (o.includes(ch) ? o.filter((x) => x !== ch) : [...o, ch]))}>{ch}</button>
                  ))}
                </div>
              </div>
            )}
            <PhotoCapture label={L('拍照记录 · fotografar (P)', '拍照记录 · photograph (P)')} chars={[item.c]} onSaved={setPhoto} />
            <div className="submit-bar">
              <span className="small muted hk-help">1 {L('fácil', 'easy')} · 2 {L('com esforço', 'with effort')} · Q–F {L('erros', 'errors')} · ↵ {L('registrar', 'save')}</span>
              <button className="btn primary big" disabled={!errors.length} onClick={submit}>{L('Registrar e continuar', 'Save and continue')} <Kbd k="↵" /></button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

function Prompt({ item, w, sentence, hints, setHints, revealed }: {
  item: SessionItem; w?: WordEntry; sentence?: import('../data/types').Sentence; hints: string[]; setHints: (h: string[]) => void; revealed: boolean;
}) {
  const { lx, progress, L, lang } = useApp();
  const e = lx.byChar.get(item.c)!;
  const rate = progress.settings.ttsRate;
  const addHint = (h: string) => !hints.includes(h) && setHints([...hints, h]);
  const word = w?.s || item.c;
  const boxes = (text: string, hideAll: boolean) => (
    <div className="boxes han">
      {[...text].map((ch, i) => (
        isHan(ch)
          ? <span key={i} className={`box ${ch === item.c ? 'target' : ''}`}>{hideAll || ch === item.c ? (revealed ? ch : '') : ch}</span>
          : <span key={i} className="punct">{ch}</span>
      ))}
    </div>
  );
  const pinyinHint = (py: string) => hints.includes('py')
    ? <p className="py">{py}</p>
    : <button className="btn ghost small" onClick={() => addHint('py')}>{L('Mostrar pinyin (pista)', 'Show pinyin (hint)')}</button>;
  const homo = w ? homophoneCount(lx, w) : 0;

  switch (item.mode) {
    case 'meaning':
      return (
        <div className="prompt">
          <p className="gloss-big">{w ? safeGloss(w.en) : gloss(e, lang)}</p>
          {w && e.pt && <p className="muted">{L('Caractere-alvo', 'Target character')}: {e.pt.replace(/\p{Script=Han}/gu, '～')}</p>}
          {boxes(word, true)}
          {w && pinyinHint(w.py)}
        </div>
      );
    case 'pinyin':
      return (
        <div className="prompt">
          <p className="py-big">{w?.py || e.py[0]}</p>
          <p className="gloss">{w ? safeGloss(w.en) : gloss(e, lang)}</p>
          {homo > 0 && <p className="muted small">{L(`Atenção: há ${homo} outra(s) palavra(s) HSK com o mesmo pinyin — use o significado.`, `Note: ${homo} other HSK word(s) share this pinyin — use the meaning.`)}</p>}
          {boxes(word, true)}
        </div>
      );
    case 'dictation':
      return <DictationPrompt text={word} rate={rate} w={w} boxes={boxes(word, true)} hints={hints} addHint={addHint} />;
    case 'word':
      return (
        <div className="prompt">
          {boxes(word, false)}
          <p className="gloss">{w ? safeGloss(w.en) : ''}</p>
          {hints.includes('py') ? <p className="py">{w?.py}</p> : <button className="btn ghost small" onClick={() => addHint('py')}>{L('Mostrar pinyin (pista)', 'Show pinyin (hint)')}</button>}
        </div>
      );
    case 'sentence': {
      if (!sentence) return null;
      const idx = sentence.zh.indexOf(sentence.target);
      const before = sentence.zh.slice(0, idx), after = sentence.zh.slice(idx + sentence.target.length);
      return (
        <div className="prompt">
          <p className="sentence han">{before}<span className="gap">{[...sentence.target].map((_, i) => <span key={i} className="box inline" />)}</span>{after}</p>
          <p className="tr">{sentence.pt}</p>
          {pinyinHint(sentence.py)}
        </div>
      );
    }
    case 'phrase':
      if (!sentence) return null;
      return (
        <div className="prompt">
          <p className="gloss-big">{sentence.pt}</p>
          <p className="muted">{L(`Escreva a frase inteira (${[...sentence.zh].filter(isHan).length} caracteres).`, `Write the whole sentence (${[...sentence.zh].filter(isHan).length} characters).`)}</p>
          <div className="row gap-s">
            <SpeakButton text={sentence.zh} label={L('Ouvir', 'Listen')} />
            <SpeakButton text={sentence.zh} label={L('Devagar', 'Slow')} rate={rate * 0.7} />
          </div>
          {pinyinHint(sentence.py)}
        </div>
      );
    case 'components':
      return <ComponentsPrompt c={item.c} w={w} />;
    case 'visual':
      return <VisualPrompt c={item.c} w={w} />;
  }
  return null;
}

function DictationPrompt({ text, rate, w, boxes, hints, addHint }: { text: string; rate: number; w?: WordEntry; boxes: JSX.Element; hints: string[]; addHint: (h: string) => void }) {
  const { L, progress } = useApp();
  useEffect(() => { const t = setTimeout(() => speak(text, { rate, voice: progress.settings.ttsVoice }), 300); return () => clearTimeout(t); }, [text]);
  return (
    <div className="prompt">
      <div className="row gap-s center">
        <SpeakButton text={text} label={L('Repetir', 'Repeat')} />
        <SpeakButton text={text} label={L('Devagar', 'Slow')} rate={rate * 0.65} />
      </div>
      {!ttsAvailable() || chineseVoices().length === 0 ? <p className="warn small">{L('Nenhuma voz chinesa detectada no navegador. Instale uma voz zh-CN no sistema ou use o pinyin.', 'No Chinese voice detected. Install a zh-CN system voice or use the pinyin hint.')}</p> : null}
      {boxes}
      {hints.includes('meaning') ? <p className="gloss">{w ? safeGloss(w.en) : ''}</p> : <button className="btn ghost small" onClick={() => addHint('meaning')}>{L('Mostrar significado (homófonos)', 'Show meaning (homophones)')}</button>}
      {progress.settings.showPinyinInDictation && w && <p className="py">{w.py}</p>}
    </div>
  );
}

function ComponentsPrompt({ c, w }: { c: string; w?: WordEntry }) {
  const { lx, L, lang } = useApp();
  const e = lx.byChar.get(c)!;
  const st = STRUCTURES.find((x) => x.id === e.struct);
  return (
    <div className="prompt">
      <div className="boxes han">{w ? [...w.s].map((ch, i) => <span key={i} className={`box ${ch === c ? 'target' : ''}`}>{ch === c ? '' : ch}</span>) : <span className="box target" />}</div>
      <p className="py">{w?.py || e.py[0]} · {w ? safeGloss(w.en) : gloss(e, lang)}</p>
      <div className="comp-task">
        <StructureDiagram struct={e.struct} op={e.op} n={e.comps.length || 1} />
        <ul>
          <li>{L('Estrutura', 'Structure')}: <b className="han">{st?.zh}</b> — {st?.[lang]}</li>
          <li>{L('Traços', 'Strokes')}: <b>{e.sc}</b></li>
          {e.comps.length > 0 && <li>{L('Componentes de primeiro nível', 'Top-level components')}: <b>{e.comps.length}</b></li>}
          {e.ety?.sem && <li>{L('Pista semântica', 'Semantic clue')}: {(lx.components[e.ety.sem]?.note?.[lang]) || L('relacionada ao significado', 'related to the meaning')}</li>}
          {e.ety?.pho && <li>{L('Há um componente fonético', 'There is a phonetic component')}{lx.byChar.get(e.ety.pho) ? ` (${lx.byChar.get(e.ety.pho)!.py[0]})` : ''}</li>}
        </ul>
      </div>
    </div>
  );
}

export function StructureDiagram({ struct, op, n, size = 72 }: { struct: string; op?: string; n: number; size?: number }) {
  const cells: JSX.Element[] = [];
  const S = 100;
  const r = (x: number, y: number, w: number, h: number, k: number) => <rect key={k} x={x} y={y} width={w} height={h} className="sd-cell" />;
  if (struct === 'lr') { cells.push(r(4, 4, 40, 92, 0), r(48, 4, 48, 92, 1)); }
  else if (struct === 'lmr') { cells.push(r(4, 4, 28, 92, 0), r(36, 4, 28, 92, 1), r(68, 4, 28, 92, 2)); }
  else if (struct === 'tb') { cells.push(r(4, 4, 92, 40, 0), r(4, 48, 92, 48, 1)); }
  else if (struct === 'tmb') { cells.push(r(4, 4, 92, 28, 0), r(4, 36, 92, 28, 1), r(4, 68, 92, 28, 2)); }
  else if (struct === 'enc') { cells.push(r(4, 4, 92, 92, 0), r(26, 26, 48, 48, 1)); }
  else if (struct === 'semi') {
    const p: Record<string, JSX.Element[]> = {
      '⿵': [<path key="a" d="M4 96V4h92v92h-14V22H18v74z" className="sd-cell" />, r(26, 30, 48, 62, 1)],
      '⿶': [<path key="a" d="M4 4v92h92V4H82v74H18V4z" className="sd-cell" />, r(26, 8, 48, 62, 1)],
      '⿷': [<path key="a" d="M96 4H4v92h92V82H22V18h74z" className="sd-cell" />, r(30, 26, 62, 48, 1)],
      '⿸': [<path key="a" d="M96 4H4v92h18V22h74z" className="sd-cell" />, r(30, 30, 62, 62, 1)],
      '⿹': [<path key="a" d="M4 4h92v92H78V22H4z" className="sd-cell" />, r(8, 30, 62, 62, 1)],
      '⿺': [<path key="a" d="M4 4v92h92V78H22V4z" className="sd-cell" />, r(30, 8, 62, 62, 1)],
    };
    cells.push(...(p[op || '⿸'] || p['⿸']));
  } else if (struct === 'overlay') { cells.push(r(4, 4, 92, 92, 0), r(24, 24, 52, 52, 1)); }
  else cells.push(r(4, 4, 92, 92, 0));
  void n;
  return <svg className="struct-diagram" width={size} height={size} viewBox={`0 0 ${S} ${S}`}>{cells}</svg>;
}

function VisualPrompt({ c, w }: { c: string; w?: WordEntry }) {
  const { progress, L } = useApp();
  // exposure, then a growing retention delay before writing
  const prior = (progress.chars[c]?.log || []).filter((a) => a.mode === 'visual').length;
  const expose = progress.settings.visualSeconds;
  const delay = Math.min(60, 3 * 2 ** prior);
  const [phase, setPhase] = useState<'show' | 'wait' | 'write'>('show');
  const [left, setLeft] = useState(expose);
  useEffect(() => {
    if (phase === 'write') return;
    if (left <= 0) {
      if (phase === 'show') { setPhase('wait'); setLeft(delay); } else setPhase('write');
      return;
    }
    const t = setTimeout(() => setLeft((x) => x - 1), 1000);
    return () => clearTimeout(t);
  }, [left, phase]);
  const text = w?.s || c;
  return (
    <div className="prompt">
      {phase === 'show' && (
        <>
          <p className="muted">{L('Observe com atenção', 'Look carefully')} — {left}s</p>
          <div className="visual-show han">{text}</div>
          {w && <p className="py">{w.py}</p>}
        </>
      )}
      {phase === 'wait' && (
        <>
          <p className="muted">{L('Oculto. Aguarde antes de escrever', 'Hidden. Wait before writing')} — {left}s</p>
          <div className="visual-wait" aria-hidden="true">· · ·</div>
          <button className="btn ghost small" onClick={() => setPhase('write')}>{L('Pular espera', 'Skip wait')}</button>
        </>
      )}
      {phase === 'write' && (
        <>
          <p className="gloss-big">{L('Agora escreva de memória', 'Now write it from memory')}</p>
          <div className="boxes han">{[...text].map((_, i) => <span key={i} className="box" />)}</div>
          {w && <p className="gloss">{safeGloss(w.en)}</p>}
        </>
      )}
    </div>
  );
}

export function Decomp({ c }: { c: string }) {
  const { lx, L, lang } = useApp();
  const e = lx.byChar.get(c);
  if (!e) return null;
  if (!e.comps.length) return <p className="muted small">{L('Caractere independente (独体字).', 'Single-component character (独体字).')}</p>;
  return (
    <div className="decomp">
      <span className="han ids">{e.ids}</span>
      {e.comps.map((comp, k) => {
        const role = roleOf(e, comp);
        const label = role === 'pho' ? L('fonético', 'phonetic') : role === 'sem' ? L('semântico', 'semantic') : role === 'rad' ? L('radical', 'radical') : '';
        return (
          <span key={k} className={`comp-chip role-${role}`}>
            {[...comp].length === 1 ? <CharLink c={comp} /> : <span className="han">{comp.replace(/？/g, '?')}</span>}
            {label && <small>{label}</small>}
          </span>
        );
      })}
      {e.ety?.hint && e.ety.type !== 'pictophonetic' && <p className="muted small">{L('Nota etimológica (Make Me a Hanzi, em inglês): ', 'Etymology note (Make Me a Hanzi): ')}{e.ety.hint}</p>}
      {void lang}
    </div>
  );
}

function Intro({ c }: { c: string }) {
  const { lx, L, lang } = useApp();
  const e = lx.byChar.get(c)!;
  const ws = e.uw.length ? e.uw.map((i) => lx.words[i]) : e.w.slice(0, 3).map((i) => lx.words[i]);
  return (
    <div className="intro">
      <div className="intro-glyph"><Glyph c={c} size={200} mode="roles" grid="mi" /></div>
      <div>
        <div className="row gap-s"><span className="han huge">{c}</span><LevelTag lv={e.lv} /></div>
        <p className="py">{e.py.join(' · ')} <SpeakButton text={c} /></p>
        <p>{gloss(e, lang)}</p>
        <Decomp c={c} />
        <ul className="wordlist">
          {ws.map((w) => <li key={w.s}><span className="han">{w.s}</span> <span className="py">{w.py}</span> <span className="muted">{w.en}</span></li>)}
        </ul>
        <StrokeAnimation c={c} size={160} />
      </div>
      <div className="wide"><StrokeFrames c={c} size={52} /></div>
    </div>
  );
}

function Summary({ s, onClose }: { s: SessionState; onClose: () => void }) {
  const { L } = useApp();
  const graded = s.items.filter((i) => i.done && i.mode !== 'intro' && (i.result ?? -1) >= 0);
  const ok = graded.filter((i) => (i.result ?? 0) >= 3);
  const bad = [...new Set(graded.filter((i) => (i.result ?? 0) <= 2).map((i) => i.c))];
  const mins = Math.round((Date.now() - s.started) / 60000);
  return (
    <div className="summary">
      <PageHead zh="完成" sub={L('Sessão concluída', 'Session complete')} />
      <div className="stat-row">
        <div><b>{graded.length}</b><span>{L('recuperações', 'recalls')}</span></div>
        <div><b>{ok.length}</b><span>{L('corretas', 'correct')}</span></div>
        <div><b>{bad.length}</b><span>{L('caracteres com erro', 'characters with errors')}</span></div>
        <div><b>{mins}</b><span>min</span></div>
      </div>
      {bad.length > 0 && (
        <>
          <h3>{L('Para revisar', 'To review')}</h3>
          <div className="charrow">{bad.map((c) => <CharLink key={c} c={c} className="cell" />)}</div>
          <p className="muted small">{L('Estes caracteres já foram reagendados com intervalos curtos e aparecem no 错字本.', 'These have been rescheduled with short intervals and appear in the 错字本.')}</p>
        </>
      )}
      <button className="btn primary big" onClick={onClose}>{L('Voltar ao início', 'Back to start')}</button>
    </div>
  );
}
