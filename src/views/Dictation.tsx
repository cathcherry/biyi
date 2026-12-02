// 听写 — dictation. Batch mode (numbered list, like a classroom 听写) and per-item mode via the session runner.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { Kbd, useHotkeys } from '../components/hotkeys';
import { CharLink, Empty, LevelPicker, PageHead, SpeakButton, useStartSession } from '../components/ui';
import { speak, stopSpeaking, chineseVoices, ttsAvailable } from '../audio/tts';
import { buildCustomSession, dueChars, pickWord, problemChars } from '../pedagogy/session';
import { isHan } from '../data/store';
import type { Mode } from '../progress/model';
import { safeGloss } from './Session';

type Source = 'due' | 'errors' | 'level' | 'sentences' | 'text';
interface DItem { text: string; py?: string; gloss?: string; target?: string }

export default function Dictation() {
  const { lx, progress, L, update } = useApp();
  const start = useStartSession();
  const [source, setSource] = useState<Source>('due');
  const [levels, setLevels] = useState<number[]>([4, 5]);
  const [count, setCount] = useState(10);
  const [textId, setTextId] = useState(lx.texts[0]?.id || '');
  const [items, setItems] = useState<DItem[] | null>(null);
  const rate = progress.settings.ttsRate;
  const texts = [...lx.texts, ...progress.userTexts];

  const build = () => {
    let out: DItem[] = [];
    const fromChars = (cs: string[]) => cs.slice(0, count).flatMap((c) => {
      const w = pickWord(lx, c, progress.settings.levels);
      return w ? [{ text: w.s, py: w.py, gloss: safeGloss(w.en), target: c }] : [];
    });
    if (source === 'due') out = fromChars(dueChars(lx, progress).map((e) => e.c));
    if (source === 'errors') out = fromChars(problemChars(lx, progress, count));
    if (source === 'level') {
      const pool = lx.words.filter((w) => levels.includes(w.lv) && [...w.s].length >= 2);
      out = pool.sort(() => Math.random() - 0.5).slice(0, count).map((w) => ({ text: w.s, py: w.py, gloss: safeGloss(w.en) }));
    }
    if (source === 'sentences') {
      out = lx.sentences.filter((s) => !s.lv || levels.includes(s.lv)).sort(() => Math.random() - 0.5).slice(0, count).map((s) => ({ text: s.zh, py: s.py, gloss: s.pt }));
    }
    if (source === 'text') {
      const t = texts.find((x) => x.id === textId);
      out = (t?.sentences || []).map((s) => ({ text: s.zh, py: s.py, gloss: s.pt }));
    }
    setItems(out);
  };

  return (
    <>
      <PageHead zh="听写" sub={L('Ditado: ouça, escreva no papel, depois confira', 'Dictation: listen, write on paper, then check')} />
      {(!ttsAvailable() || chineseVoices().length === 0) && <p className="warn">{L('Nenhuma voz em mandarim foi encontrada no navegador. No Windows/macOS/Android/iOS, instale a voz “Chinês (China)” nas configurações de idioma do sistema; no Linux, use o Chrome ou instale o speech-dispatcher com uma voz zh.', 'No Mandarin voice found. Install a “Chinese (China)” voice in your system language settings, or use Chrome.')}</p>}
      {!items ? (
        <div className="panel">
          <h3>{L('Ditado em lote', 'Batch dictation')}</h3>
          <div className="chips">
            {([['due', L('Revisões de hoje', 'Due today')], ['errors', L('Caracteres problemáticos', 'Problem characters')], ['level', L('Palavras por nível', 'Words by level')], ['sentences', L('Frases', 'Sentences')], ['text', L('Texto (frase a frase)', 'Text (sentence by sentence)')]] as [Source, string][]).map(([id, label]) => (
              <button key={id} className={`chip ${source === id ? 'on' : ''}`} onClick={() => setSource(id)}>{label}</button>
            ))}
          </div>
          {(source === 'level' || source === 'sentences') && <LevelPicker value={levels} onChange={setLevels} />}
          {source === 'text' && <select value={textId} onChange={(e) => setTextId(e.target.value)}>{texts.map((t) => <option key={t.id} value={t.id}>{t.title} (HSK{t.level})</option>)}</select>}
          {source !== 'text' && <label className="inline">{L('Itens', 'Items')} <select value={count} onChange={(e) => setCount(Number(e.target.value))}>{[5, 10, 15, 20, 30].map((n) => <option key={n}>{n}</option>)}</select></label>}
          <label className="inline">{L('Velocidade', 'Speed')} <input type="range" min={0.4} max={1.2} step={0.05} value={rate} onChange={(e) => update((p) => ({ ...p, settings: { ...p.settings, ttsRate: Number(e.target.value) } }))} /> {rate.toFixed(2)}</label>
          <div className="row gap-s">
            <button className="btn primary" onClick={build}>{L('Preparar ditado', 'Prepare dictation')}</button>
          </div>
          <hr />
          <h3>{L('Ditado item a item (com classificação de erros)', 'Item-by-item dictation (with error classification)')}</h3>
          <p className="muted small">{L('Usa o executor de sessões: cada item é ouvido, escrito, revelado e classificado, alimentando a repetição espaçada.', 'Uses the session runner: each item is heard, written, revealed and classified, feeding spaced repetition.')}</p>
          <div className="row gap-s wrap">
            <button className="btn" onClick={() => start(buildCustomSession(lx, progress, dueChars(lx, progress).slice(0, 20).map((e) => e.c), 'dictation', '听写 · ' + L('revisões', 'reviews'), 'dictation'))}>{L('Revisões de hoje', 'Due today')}</button>
            <button className="btn" onClick={() => start(buildCustomSession(lx, progress, problemChars(lx, progress, 20), 'dictation', '听写 · ' + L('erros', 'errors'), 'dictation'))}>{L('Caracteres problemáticos', 'Problem characters')}</button>
            <button className="btn" onClick={() => start(buildCustomSession(lx, progress, lx.chars.filter((e) => levels.includes(e.lv)).sort(() => Math.random() - 0.5).slice(0, 15).map((e) => e.c), 'dictation', '听写 · ' + L('frases', 'sentences'), 'phrase' as Mode))}>{L('Frases inteiras (níveis acima)', 'Whole sentences (levels above)')}</button>
          </div>
        </div>
      ) : items.length === 0 ? (
        <Empty>{L('Nada para ditar com essa fonte. ', 'Nothing to dictate from this source. ')}<button className="btn" onClick={() => setItems(null)}>{L('Voltar', 'Back')}</button></Empty>
      ) : <Batch items={items} onExit={() => setItems(null)} />}
    </>
  );
}

function Batch({ items, onExit }: { items: DItem[]; onExit: () => void }) {
  const { lx, progress, L, record } = useApp();
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<'play' | 'check'>('play');
  const [auto, setAuto] = useState(false);
  const [pause, setPause] = useState(8);
  const [wrong, setWrong] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState(false);
  const rate = progress.settings.ttsRate;
  const timer = useRef<number>();

  const play = (k: number, r = rate) => speak(items[k].text, { rate: r, voice: progress.settings.ttsVoice, onEnd: () => {
    if (auto && k + 1 < items.length) timer.current = window.setTimeout(() => { setI(k + 1); }, pause * 1000);
  } });
  useEffect(() => { if (phase === 'play') play(i); return () => window.clearTimeout(timer.current); }, [i, phase]);
  useEffect(() => () => stopSpeaking(), []);
  useHotkeys({
    space: () => phase === 'play' && play(i),
    s: () => phase === 'play' && play(i, rate * 0.65),
    arrowright: () => { if (phase !== 'play') return; if (i + 1 < items.length) setI(i + 1); else { stopSpeaking(); setPhase('check'); } },
    enter: () => { if (phase !== 'play') return; if (i + 1 < items.length) setI(i + 1); else { stopSpeaking(); setPhase('check'); } },
    arrowleft: () => phase === 'play' && i > 0 && setI(i - 1),
  });

  const allChars = useMemo(() => items.map((it) => [...it.text].filter((c) => isHan(c) && lx.byChar.has(c))), [items]);

  const save = () => {
    // wrong characters → recorded as failures; the remaining characters of each item → correct recall in context
    items.forEach((it, k) => {
      const mode: Mode = [...it.text].length > 4 ? 'phrase' : 'dictation';
      allChars[k].forEach((c) => {
        const key = k + ':' + c;
        // correct characters only update characters already in study; wrong ones always enter review
        if (!wrong.has(key) && !progress.chars[c]?.srs) return;
        record(c, { mode, word: it.text.length <= 6 ? it.text : undefined }, wrong.has(key) ? ['forgot'] : ['easy']);
      });
    });
    setSaved(true);
  };

  if (phase === 'play') return (
    <div className="panel dict-batch">
      <div className="dict-number">{i + 1}<small>/{items.length}</small></div>
      <div className="row gap-s center wrap">
        <button className="btn" onClick={() => play(i)}>{L('Repetir', 'Repeat')}</button>
        <button className="btn" onClick={() => play(i, rate * 0.65)}>{L('Devagar', 'Slow')}</button>
        <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>← {L('Anterior', 'Previous')}</button>
        {i + 1 < items.length
          ? <button className="btn primary" onClick={() => setI(i + 1)}>{L('Próximo', 'Next')} →</button>
          : <button className="btn primary" onClick={() => { stopSpeaking(); setPhase('check'); }}>{L('Terminar e conferir', 'Finish and check')}</button>}
      </div>
      <div className="row gap-s center wrap small">
        <label className="inline"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> {L('Avançar automaticamente', 'Auto-advance')}</label>
        <label className="inline">{L('pausa', 'pause')} <input type="number" min={2} max={60} value={pause} onChange={(e) => setPause(Number(e.target.value))} style={{ width: 56 }} />s</label>
      </div>
      <p className="muted small">{L('Numere as linhas no papel. As respostas só aparecem ao final.', 'Number your lines on paper. Answers appear only at the end.')}</p>
      <p className="small muted hk-help"><Kbd k={L('espaço', 'space')} /> {L('repetir', 'repeat')} · <Kbd k="S" /> {L('devagar', 'slow')} · <Kbd k="→" />/<Kbd k="↵" /> {L('próximo', 'next')} · <Kbd k="←" /> {L('anterior', 'previous')}</p>
      <button className="btn ghost small" onClick={onExit}>{L('Cancelar', 'Cancel')}</button>
    </div>
  );

  return (
    <div className="panel">
      <h3>{L('Conferência — toque nos caracteres que você errou ou não escreveu', 'Check — tap the characters you got wrong or missed')}</h3>
      <ol className="dict-check">
        {items.map((it, k) => (
          <li key={k}>
            <div className="han dict-answer">
              {[...it.text].map((ch, j) => {
                const key = k + ':' + ch;
                const can = lx.byChar.has(ch);
                return can
                  ? <button key={j} className={`dch ${wrong.has(key) ? 'bad' : ''}`} disabled={saved} onClick={() => setWrong((w) => { const n = new Set(w); n.has(key) ? n.delete(key) : n.add(key); return n; })}>{ch}</button>
                  : <span key={j}>{ch}</span>;
              })}
              <SpeakButton text={it.text} />
            </div>
            <div className="py small">{it.py}</div>
            <div className="muted small">{it.gloss}</div>
          </li>
        ))}
      </ol>
      {!saved ? (
        <button className="btn primary" onClick={save}>{L(`Registrar resultado (${wrong.size} erros)`, `Save result (${wrong.size} errors)`)}</button>
      ) : (
        <p>{L('Registrado. Os caracteres errados entram na revisão.', 'Saved. Wrong characters go to review.')} {[...wrong].map((k) => <CharLink key={k} c={k.split(':')[1]} />)}</p>
      )}
      <button className="btn ghost" onClick={onExit}>{L('Novo ditado', 'New dictation')}</button>
    </div>
  );
}
