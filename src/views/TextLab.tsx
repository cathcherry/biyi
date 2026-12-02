// 默写实验室 — text laboratory: from reading to full reproduction from memory and own production.

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { CharLink, Empty, href, LevelTag, PageHead, SpeakButton, useStartSession } from '../components/ui';
import { gloss, isHan, loadCedictLite, segment } from '../data/store';
import type { TextEntry } from '../data/types';
import { speak, stopSpeaking } from '../audio/tts';
import { buildCustomSession } from '../pedagogy/session';
import { stageOf, STAGES } from '../pedagogy/srs';
import { dayKey, emptyDay } from '../progress/model';

export const GENRES: Record<string, { zh: string; pt: string; en: string }> = {
  cotidiano: { zh: '日常', pt: 'Cotidiano', en: 'Everyday' },
  academico: { zh: '学术', pt: 'Acadêmico', en: 'Academic' },
  cultural: { zh: '文化', pt: 'Cultural', en: 'Culture' },
  argumentativo: { zh: '议论', pt: 'Argumentativo', en: 'Argumentative' },
  narrativo: { zh: '叙事', pt: 'Narrativo', en: 'Narrative' },
  social: { zh: '社会', pt: 'Social', en: 'Society' },
  proprio: { zh: '自选', pt: 'Importado', en: 'Imported' },
};

const MODES = [
  { id: 'read', zh: '阅读', pt: 'Leitura e compreensão', en: 'Reading' },
  { id: 'vocab', zh: '词汇', pt: 'Análise de vocabulário', en: 'Vocabulary analysis' },
  { id: 'copy', zh: '抄写', pt: 'Cópia com texto visível', en: 'Copying (visible)' },
  { id: 'few', zh: '少量空格', pt: 'Poucos caracteres ocultos', en: 'Few gaps' },
  { id: 'many', zh: '大量空格', pt: 'Muitas lacunas', en: 'Many gaps' },
  { id: 'pinyin', zh: '看拼音写', pt: 'A partir do pinyin', en: 'From pinyin' },
  { id: 'dict', zh: '逐句听写', pt: 'Ditado por frases', en: 'Sentence dictation' },
  { id: 'fulldict', zh: '全文听写', pt: 'Ditado do texto completo', en: 'Full-text dictation' },
  { id: 'keywords', zh: '关键词', pt: 'A partir de palavras-chave', en: 'From keywords' },
  { id: 'moxie', zh: '默写', pt: 'Reprodução integral de memória', en: 'Full reproduction from memory' },
  { id: 'produce', zh: '自由写作', pt: 'Produção de texto próprio', en: 'Write your own text' },
] as const;
type ModeId = typeof MODES[number]['id'];

export default function TextLab({ id, mode }: { id?: string; mode?: string }) {
  const { lx, progress, L } = useApp();
  const all = [...lx.texts, ...progress.userTexts];
  if (id === 'import') return <ImportText />;
  if (id) {
    const t = all.find((x) => x.id === id);
    if (!t) return <Empty>{L('Texto não encontrado.', 'Text not found.')} <a href={href('texts')}>←</a></Empty>;
    return <TextView key={t.id} t={t} initial={(mode as ModeId) || 'read'} />;
  }
  return <TextList />;
}

function textChars(t: TextEntry): string[] {
  return t.sentences.flatMap((s) => [...s.zh].filter(isHan));
}

function TextList() {
  const { lx, progress, L, lang } = useApp();
  const [lv, setLv] = useState<number | 0>(0);
  const [genre, setGenre] = useState('');
  const all = [...lx.texts, ...progress.userTexts].filter((t) => (!lv || t.level === lv) && (!genre || t.genre === genre));
  return (
    <>
      <PageHead zh="默写实验室" sub={L('Laboratório de textos: da leitura à reprodução integral e à produção própria', 'Text lab: from reading to full reproduction and your own writing')}>
        <a className="btn" href={href('texts/import')}>{L('Importar texto próprio', 'Import your own text')}</a>
      </PageHead>
      <p className="lede">{L('Memorizar um texto específico (modos 3–10) e produzir textos originais (modo 11) são habilidades diferentes; o painel de progresso registra as duas separadamente.', 'Memorising a specific text (modes 3–10) and producing original texts (mode 11) are different skills; progress tracks them separately.')}</p>
      <div className="toolbar">
        <div className="chips">{[0, 3, 4, 5].map((l) => <button key={l} className={`chip ${lv === l ? 'on' : ''}`} onClick={() => setLv(l)}>{l ? 'HSK' + l : L('Todos', 'All')}</button>)}</div>
        <select value={genre} onChange={(e) => setGenre(e.target.value)}><option value="">{L('Todos os gêneros', 'All genres')}</option>{Object.entries(GENRES).map(([k, g]) => <option key={k} value={k}>{g.zh} · {g[lang]}</option>)}</select>
      </div>
      {!all.length && <Empty>{L('Nenhum texto com estes filtros.', 'No texts for these filters.')}</Empty>}
      <div className="text-list">
        {all.map((t) => {
          const chars = textChars(t);
          const atts = progress.texts[t.id] || [];
          const last = atts[atts.length - 1];
          const known = [...new Set(chars)].filter((c) => stageOf(progress.chars[c]) >= 2).length;
          return (
            <a key={t.id} className="text-card" href={href('texts/' + t.id)}>
              <span className="han tc-title">{t.title}</span>
              <span className="small muted">{t.titlePt}</span>
              <span className="row gap-s small"><LevelTag lv={t.level} /> <span>{GENRES[t.genre]?.[lang] || t.genre}</span> · {chars.length} 字</span>
              <span className="small">{L('caracteres em revisão', 'chars in review')}: {known}/{new Set(chars).size}</span>
              {last && <span className="small">{L('última tentativa', 'last attempt')}: {MODES.find((m) => m.id === last.mode)?.zh} · {Math.round((1 - last.failed.length / Math.max(1, last.total)) * 100)}%</span>}
            </a>
          );
        })}
      </div>
    </>
  );
}

function seededShuffle(n: number, seed: number) {
  const idx = Array.from({ length: n }, (_, i) => i);
  let s = seed;
  for (let i = n - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

function TextView({ t, initial }: { t: TextEntry; initial: ModeId }) {
  const { lx, progress, update, record, L, lang } = useApp();
  const start = useStartSession();
  const [mode, setMode] = useState<ModeId>(initial);
  const [showPy, setShowPy] = useState(false);
  const [showTr, setShowTr] = useState(false);
  const [pct, setPct] = useState(initial === 'many' ? 50 : 15);
  const [seed, setSeed] = useState(1);
  const [manual, setManual] = useState<Set<string> | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [revealAll, setRevealAll] = useState(false);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [savedMsg, setSavedMsg] = useState('');

  // tokens per sentence (word segmentation with the HSK lexicon)
  const tokens = useMemo(() => t.sentences.map((s) => segment(s.zh, lx)), [t]);
  const wordKeys = useMemo(() => tokens.flatMap((ts, si) => ts.map((tok, ti) => ({ k: si + ':' + ti, tok })).filter((x) => [...x.tok].some(isHan))), [tokens]);
  const autoHidden = useMemo(() => {
    const n = Math.round((wordKeys.length * pct) / 100);
    return new Set(seededShuffle(wordKeys.length, seed).slice(0, n).map((i) => wordKeys[i].k));
  }, [wordKeys, pct, seed]);
  const hidden = manual || autoHidden;

  useEffect(() => { setChecking(false); setFailed(new Set()); setRevealed(new Set()); setRevealAll(false); setSavedMsg(''); if (mode === 'few') setPct(15); if (mode === 'many') setPct(50); setManual(null); }, [mode]);
  useEffect(() => () => stopSpeaking(), []);

  const cloze = mode === 'few' || mode === 'many';
  const fullRecall = ['pinyin', 'dict', 'fulldict', 'keywords', 'moxie'].includes(mode);
  const allChars = textChars(t);

  // chars that count for the check: hidden ones in cloze, all in full recall / copy
  const checkable = (si: number, ti: number) => (cloze ? hidden.has(si + ':' + ti) : true);
  const totalCheck = tokens.reduce((acc, ts, si) => acc + ts.reduce((a, tok, ti) => a + (checkable(si, ti) ? [...tok].filter(isHan).length : 0), 0), 0);

  const saveAttempt = () => {
    const failedChars = [...failed].map((k) => k.split(':')[2]);
    const uniqFailed = [...new Set(failedChars)];
    // failures → review queue; correctly written characters already in study get a context success
    for (const c of uniqFailed) if (lx.byChar.has(c)) record(c, { mode: 'text', word: t.id }, ['forgot'], { note: t.title });
    const ok = new Set<string>();
    tokens.forEach((ts, si) => ts.forEach((tok, ti) => { if (checkable(si, ti)) [...tok].filter(isHan).forEach((c) => ok.add(c)); }));
    for (const c of ok) if (!uniqFailed.includes(c) && progress.chars[c]?.srs && mode !== 'copy') record(c, { mode: 'text', word: t.id }, ['easy']);
    update((p) => {
      const dk = dayKey();
      const day = { ...(p.daily[dk] || emptyDay()) };
      day.textChars += totalCheck;
      day.textFailed += failedChars.length;
      return { ...p, texts: { ...p.texts, [t.id]: [...(p.texts[t.id] || []), { t: Date.now(), mode, total: totalCheck, failed: failedChars, hidePct: cloze ? pct : undefined }] }, daily: { ...p.daily, [dk]: day } };
    });
    setSavedMsg(L(`Registrado: ${totalCheck - failedChars.length}/${totalCheck} caracteres corretos. ${uniqFailed.length} adicionados à revisão.`, `Saved: ${totalCheck - failedChars.length}/${totalCheck} correct. ${uniqFailed.length} added to review.`));
  };

  const renderToken = (tok: string, si: number, ti: number) => {
    const k = si + ':' + ti;
    const han = [...tok].some(isHan);
    if (!han) return <span key={ti} className="punct">{tok}</span>;
    const isHidden = cloze && hidden.has(k) && !revealAll && !revealed.has(k) && !checking;
    if (checking) {
      return (
        <span key={ti} className={`tok ${cloze && hidden.has(k) ? 'was-hidden' : ''}`}>
          {[...tok].map((ch, ci) => {
            const fk = `${si}:${ti}:${ch}:${ci}`;
            return checkable(si, ti)
              ? <button key={ci} className={`dch ${failed.has(fk) ? 'bad' : ''}`} onClick={() => setFailed((f) => { const n = new Set(f); n.has(fk) ? n.delete(fk) : n.add(fk); return n; })}>{ch}</button>
              : <span key={ci}>{ch}</span>;
          })}
        </span>
      );
    }
    if (isHidden) return <button key={ti} className="tok gap-tok" onClick={() => setRevealed((r) => new Set(r).add(k))} title={L('revelar esta lacuna', 'reveal this gap')}>{[...tok].map((_, i) => <span key={i} className="box inline" />)}</button>;
    if (cloze && !checking) {
      return <span key={ti} className={`tok selectable ${hidden.has(k) ? 'hid' : ''}`} onDoubleClick={() => { const n = new Set(hidden); n.has(k) ? n.delete(k) : n.add(k); setManual(n); }}>{tok}</span>;
    }
    return <span key={ti} className="tok">{tok}</span>;
  };

  const showText = mode === 'read' || mode === 'copy' || cloze || revealAll || checking;
  const atts = progress.texts[t.id] || [];

  return (
    <>
      <PageHead zh={t.title} sub={`${t.titlePt || ''} · HSK${t.level} · ${GENRES[t.genre]?.[lang] || ''} · ${allChars.length} 字`}>
        <a className="btn ghost" href={href('texts')}>← {L('Textos', 'Texts')}</a>
        <a className="btn ghost" href={href('print/text/' + t.id)}>{L('Imprimir', 'Print')}</a>
      </PageHead>
      <div className="mode-strip">
        {MODES.map((m, i) => (
          <button key={m.id} className={mode === m.id ? 'on' : ''} onClick={() => setMode(m.id)} title={m[lang]}>
            <small>{i + 1}</small><span className="han">{m.zh}</span><span className="mlabel">{m[lang]}</span>
          </button>
        ))}
      </div>

      {mode === 'vocab' && <Vocab t={t} tokens={tokens} />}
      {mode === 'produce' && <Produce t={t} />}

      {mode !== 'vocab' && mode !== 'produce' && (
        <div className="textlab">
          <div className="toolbar">
            {(mode === 'read' || mode === 'copy') && <>
              <label className="inline"><input type="checkbox" checked={showPy} onChange={(e) => setShowPy(e.target.checked)} /> 拼音</label>
              <label className="inline"><input type="checkbox" checked={showTr} onChange={(e) => setShowTr(e.target.checked)} /> {L('tradução', 'translation')}</label>
              <SpeakButton text={t.sentences.map((s) => s.zh).join('')} label={L('Ouvir tudo', 'Play all')} />
            </>}
            {cloze && !checking && <>
              <label className="inline">{L('Ocultar', 'Hide')} <input type="range" min={5} max={100} step={5} value={pct} onChange={(e) => { setPct(Number(e.target.value)); setManual(null); }} /> {pct}%</label>
              <button className="btn ghost small" onClick={() => { setSeed(seed + 1); setManual(null); }}>{L('Sortear outras', 'Reshuffle')}</button>
              <span className="muted small">{L('Duplo clique numa palavra visível para ocultá-la/mostrá-la.', 'Double-click a visible word to hide/show it.')}</span>
            </>}
          </div>

          {mode === 'keywords' && !revealAll && !checking && (
            <div className="keywords han">{(t.keywords || []).map((k, i) => <span key={i}>{k}</span>)}</div>
          )}
          {mode === 'moxie' && !revealAll && !checking && (
            <div className="moxie-prompt">
              <p className="han big">{t.title}</p>
              <p className="muted">{L(`Escreva o texto inteiro de memória (${allChars.length} caracteres, ${t.sentences.length} frases).`, `Write the whole text from memory (${allChars.length} characters, ${t.sentences.length} sentences).`)}</p>
              {t.task && <details><summary>{L('Lembrete do tema (pista)', 'Topic reminder (hint)')}</summary><p>{t.titlePt}</p></details>}
            </div>
          )}

          <div className="text-body">
            {t.sentences.map((s, si) => (
              <div key={si} className={`tsent ${s.p ? 'para' : ''}`}>
                {mode === 'pinyin' && !revealAll && !checking && <p className="py">{s.py || '—'}</p>}
                {mode === 'dict' && !revealAll && !checking && <SentenceDictation idx={si} text={s.zh} />}
                {showText && <p className="han tline">{tokens[si].map((tok, ti) => renderToken(tok, si, ti))}</p>}
                {showText && showPy && (mode === 'read' || mode === 'copy') && <p className="py small">{s.py}</p>}
                {showText && showTr && (mode === 'read' || mode === 'copy') && <p className="tr small">{s.pt}</p>}
              </div>
            ))}
            {mode === 'fulldict' && !revealAll && !checking && <FullDictation t={t} />}
          </div>

          {mode !== 'read' && (
            <div className="row gap-s wrap check-row">
              {!checking && (fullRecall || cloze) && !revealAll && <button className="btn" onClick={() => setRevealAll(true)}>{L('Revelar texto', 'Reveal text')}</button>}
              {!checking && <button className="btn primary" onClick={() => setChecking(true)}>{L('Conferir e marcar erros', 'Check and mark errors')}</button>}
              {checking && !savedMsg && <>
                <span className="muted small">{L(`Toque nos caracteres que você não conseguiu escrever ou errou (${failed.size} marcados de ${totalCheck}).`, `Tap the characters you could not write or got wrong (${failed.size} of ${totalCheck}).`)}</span>
                <button className="btn primary" onClick={saveAttempt}>{L('Salvar tentativa', 'Save attempt')}</button>
              </>}
              {savedMsg && <span>{savedMsg}</span>}
            </div>
          )}
        </div>
      )}

      {atts.length > 0 && (
        <section>
          <h3>{L('Histórico neste texto', 'History for this text')}</h3>
          <table className="logtable">
            <thead><tr><th>{L('Data', 'Date')}</th><th>{L('Modo', 'Mode')}</th><th>{L('Caracteres', 'Characters')}</th><th>{L('Acerto', 'Accuracy')}</th></tr></thead>
            <tbody>{atts.slice().reverse().map((a, i) => (
              <tr key={i}><td className="small">{new Date(a.t).toLocaleString()}</td><td>{MODES.find((m) => m.id === a.mode)?.[lang]}{a.hidePct ? ` (${a.hidePct}%)` : ''}</td><td>{a.total}</td><td>{Math.round((1 - a.failed.length / Math.max(1, a.total)) * 100)}% {a.failed.length > 0 && <span className="han small">· {[...new Set(a.failed)].join('')}</span>}</td></tr>
            ))}</tbody>
          </table>
          {(() => { const f = [...new Set(atts.flatMap((a) => a.failed))].filter((c) => lx.byChar.has(c)); return f.length ? <button className="btn" onClick={() => start(buildCustomSession(lx, progress, f.slice(0, 40), 'text:' + t.id, t.title + ' · ' + L('caracteres falhados', 'failed characters')))}>{L('Treinar caracteres falhados neste texto', 'Train characters failed in this text')}</button> : null; })()}
        </section>
      )}
    </>
  );
}

function SentenceDictation({ idx, text }: { idx: number; text: string }) {
  const { progress, L } = useApp();
  const [show, setShow] = useState(false);
  const r = progress.settings.ttsRate;
  return (
    <div className="sdict">
      <span className="muted">{idx + 1}.</span>
      <button className="btn small" onClick={() => speak(text, { rate: r, voice: progress.settings.ttsVoice })}>{L('Ouvir', 'Play')}</button>
      <button className="btn ghost small" onClick={() => speak(text, { rate: r * 0.65, voice: progress.settings.ttsVoice })}>{L('Devagar', 'Slow')}</button>
      {show ? <span className="han">{text}</span> : <button className="btn ghost small" onClick={() => setShow(true)}>{L('revelar frase', 'reveal sentence')}</button>}
    </div>
  );
}

function FullDictation({ t }: { t: TextEntry }) {
  const { progress, L } = useApp();
  const [i, setI] = useState(-1);
  const [gap, setGap] = useState(10);
  const r = progress.settings.ttsRate;
  useEffect(() => {
    if (i < 0 || i >= t.sentences.length) return;
    let timer: number;
    speak(t.sentences[i].zh, { rate: r, voice: progress.settings.ttsVoice, onEnd: () => { timer = window.setTimeout(() => setI((x) => (x === i ? x + 1 : x)), gap * 1000); } });
    return () => window.clearTimeout(timer);
  }, [i]);
  return (
    <div className="panel">
      <p>{L('O texto é lido frase a frase, com pausa para escrever.', 'The text is read sentence by sentence, with a pause to write.')}</p>
      <label className="inline">{L('Pausa entre frases', 'Pause between sentences')} <input type="number" min={3} max={90} value={gap} onChange={(e) => setGap(Number(e.target.value))} style={{ width: 60 }} />s</label>
      <div className="row gap-s">
        {i < 0 || i >= t.sentences.length
          ? <button className="btn primary" onClick={() => setI(0)}>{i >= t.sentences.length ? L('Ouvir de novo', 'Play again') : L('Começar', 'Start')}</button>
          : <>
            <span>{i + 1}/{t.sentences.length}</span>
            <button className="btn" onClick={() => { const k = i; setI(-1); setTimeout(() => setI(k), 10); }}>{L('Repetir frase', 'Repeat sentence')}</button>
            <button className="btn" onClick={() => setI(i + 1)}>{L('Próxima', 'Next')}</button>
            <button className="btn ghost" onClick={() => { stopSpeaking(); setI(-1); }}>{L('Parar', 'Stop')}</button>
          </>}
        <SpeakButton text={t.sentences.map((s) => s.zh).join('')} label={L('Texto inteiro sem pausas', 'Whole text without pauses')} />
      </div>
    </div>
  );
}

function Vocab({ t, tokens }: { t: TextEntry; tokens: string[][] }) {
  const { lx, progress, L, lang } = useApp();
  const start = useStartSession();
  const words = [...new Set(tokens.flat().filter((x) => [...x].some(isHan)))];
  const chars = [...new Set(textChars(t))];
  const missing = chars.filter((c) => !lx.byChar.has(c));
  const notStudied = chars.filter((c) => lx.byChar.has(c) && stageOf(progress.chars[c]) < 2);
  return (
    <div>
      <section>
        <h3>{L('Palavras', 'Words')} <span className="count">{words.length}</span></h3>
        <table className="libtable">
          <tbody>{words.map((w) => {
            const e = lx.wordsByForm.get(w)?.[0];
            return <tr key={w}><td className="han">{[...w].map((c, i) => <CharLink key={i} c={c} />)}</td><td className="py">{e?.py || ''}</td><td className="small">{e?.en || (w.length === 1 ? gloss(lx.byChar.get(w), lang) : '')}</td><td>{e ? <LevelTag lv={e.lv} /> : <span className="muted small">{L('fora do HSK', 'not in HSK')}</span>}</td></tr>;
          })}</tbody>
        </table>
      </section>
      <section>
        <h3>{L('Caracteres do texto e seu progresso', 'Characters in the text and your progress')} <span className="count">{chars.length}</span></h3>
        <div className="charrow">{chars.map((c) => <CharLink key={c} c={c} className={`cell st${stageOf(progress.chars[c])}`} />)}</div>
        <p className="small muted">{STAGES.map((s, i) => <span key={i} className={`legend-st st${i}`}>{s[lang]}</span>)}</p>
        {missing.length > 0 && <p className="small">{L('Fora da biblioteca HSK: ', 'Outside the HSK library: ')}<span className="han">{missing.join(' ')}</span></p>}
        {notStudied.length > 0 && <button className="btn primary" onClick={() => start(buildCustomSession(lx, progress, notStudied.slice(0, 40), 'text:' + t.id, t.title + ' · ' + L('preparação', 'preparation')))}>{L(`Estudar ${Math.min(40, notStudied.length)} caracteres ainda não consolidados`, `Study ${Math.min(40, notStudied.length)} characters not yet reviewing`)}</button>}
      </section>
    </div>
  );
}

function Produce({ t }: { t: TextEntry }) {
  const { lx, record, update, L, lang } = useApp();
  const [mins, setMins] = useState(20);
  const [end, setEnd] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [own, setOwn] = useState('');
  const [failedRaw, setFailedRaw] = useState('');
  const [saved, setSaved] = useState('');
  useEffect(() => { if (!end) return; const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, [end]);
  const left = end ? Math.max(0, Math.round((end - now) / 1000)) : 0;
  const save = () => {
    const failed = [...new Set([...failedRaw].filter((c) => isHan(c)))];
    failed.forEach((c) => lx.byChar.has(c) && record(c, { mode: 'text', word: t.id + ':produce' }, ['forgot'], { note: L('produção própria', 'own writing') }));
    const ownChars = [...own].filter(isHan);
    update((p) => ({ ...p, texts: { ...p.texts, [t.id + ':produce']: [...(p.texts[t.id + ':produce'] || []), { t: Date.now(), mode: 'produce', total: ownChars.length, failed }] } }));
    setSaved(L(`Registrado: ${ownChars.length} caracteres produzidos; ${failed.length} caracteres que faltaram foram para a revisão.`, `Saved: ${ownChars.length} characters produced; ${failed.length} missing characters sent to review.`));
  };
  return (
    <div className="panel produce">
      {t.task ? <><p className="han big">{t.task.zh}</p><p>{t.task.pt}</p></> : <p>{L('Escreva um texto próprio sobre o mesmo tema, sem consultar nada.', 'Write your own text on the same topic, without looking anything up.')}</p>}
      <div className="row gap-s">
        <label className="inline">{L('Tempo', 'Time')} <input type="number" min={5} max={90} value={mins} onChange={(e) => setMins(Number(e.target.value))} style={{ width: 60 }} /> min</label>
        <button className="btn primary" onClick={() => { setEnd(Date.now() + mins * 60000); setNow(Date.now()); }}>{L('Iniciar cronômetro', 'Start timer')}</button>
        {end && <span className={`timer ${left === 0 ? 'done' : ''}`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}
      </div>
      <p className="muted small">{L('Escreva no papel. Ao terminar, registre os caracteres que você quis usar mas não conseguiu escrever (procure-os depois e digite-os aqui). Opcionalmente, digite seu texto para contar os caracteres produzidos.', 'Write on paper. When done, enter the characters you wanted to use but could not write (look them up afterwards). Optionally type your text to count characters produced.')}</p>
      <label>{L('Caracteres que não consegui escrever', 'Characters I could not write')}<input value={failedRaw} onChange={(e) => setFailedRaw(e.target.value)} className="han" placeholder="例：缺 遗憾" /></label>
      <label>{L('Meu texto (opcional)', 'My text (optional)')}<textarea value={own} onChange={(e) => setOwn(e.target.value)} rows={6} className="han" /></label>
      <button className="btn primary" onClick={save}>{L('Registrar produção', 'Save writing')}</button>
      {saved && <p>{saved}</p>}
    </div>
  );
}

function ImportText() {
  const { lx, progress, update, L } = useApp();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [level, setLevel] = useState(5);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const chars = [...new Set([...body].filter(isHan))];
  const inLib = chars.filter((c) => lx.byChar.has(c));
  const save = async () => {
    if (!body.trim() || !chars.length) { setErr(L('Cole um texto em chinês.', 'Paste a Chinese text.')); return; }
    setBusy(true);
    try {
      const ced = await loadCedictLite();
      const parts = body.replace(/\r/g, '').split(/\n+/).flatMap((para, pi) => (para.match(/[^。！？!?]+[。！？!?]?[”」』]?/g) || []).map((zh, k) => ({ zh: zh.trim(), p: pi > 0 && k === 0 })));
      const sentences = parts.filter((s) => s.zh).map((s) => {
        const toks = segment(s.zh, lx, ced);
        const py = toks.map((tok) => {
          if (![...tok].some(isHan)) return tok.replace(/，/g, ',').replace(/。/g, '.').replace(/？/g, '?').replace(/！/g, '!');
          const w = lx.wordsByForm.get(tok)?.[0]?.py || ced[tok]?.[0];
          if (w) return ' ' + w;
          return ' ' + [...tok].map((c) => lx.byChar.get(c)?.py[0] || '').join('');
        }).join('').trim();
        return { zh: s.zh, py, p: s.p };
      });
      const id = 'u' + Date.now();
      const t: TextEntry = { id, level, genre: 'proprio', title: title || sentences[0].zh.slice(0, 12), titlePt: L('Texto importado · pinyin automático (verifique polifônicos)', 'Imported text · automatic pinyin (check polyphones)'), sentences, user: true, created: Date.now(), keywords: [] };
      update((p) => ({ ...p, userTexts: [...p.userTexts, t] }));
      location.hash = '#/texts/' + id;
    } catch (e: any) {
      setErr(String(e?.message || e));
    } finally { setBusy(false); }
  };
  return (
    <>
      <PageHead zh="导入文本" sub={L('Importar um texto próprio e transformá-lo em atividades', 'Import your own text and turn it into activities')}>
        <a className="btn ghost" href={href('texts')}>← {L('Textos', 'Texts')}</a>
      </PageHead>
      <div className="panel">
        <label>{L('Título', 'Title')}<input value={title} onChange={(e) => setTitle(e.target.value)} className="han" /></label>
        <label>{L('Nível aproximado', 'Approximate level')} <select value={level} onChange={(e) => setLevel(Number(e.target.value))}>{[1, 2, 3, 4, 5, 6].map((l) => <option key={l} value={l}>HSK{l}</option>)}</select></label>
        <label>{L('Texto em chinês simplificado', 'Simplified Chinese text')}<textarea rows={10} value={body} onChange={(e) => setBody(e.target.value)} className="han" placeholder="保护环境是每个人的责任。" /></label>
        {chars.length > 0 && (
          <p className="small">{L(`${chars.length} caracteres distintos · ${inLib.length} na biblioteca HSK · ${chars.filter((c) => stageOf(progress.chars[c]) >= 2).length} já em revisão`, `${chars.length} distinct characters · ${inLib.length} in the HSK library · ${chars.filter((c) => stageOf(progress.chars[c]) >= 2).length} already reviewing`)}
            {chars.length > inLib.length && <> · {L('fora da biblioteca', 'outside the library')}: <span className="han">{chars.filter((c) => !lx.byChar.has(c)).join('')}</span></>}</p>
        )}
        {err && <p className="warn">{err}</p>}
        <button className="btn primary" disabled={busy} onClick={save}>{busy ? '…' : L('Criar atividades', 'Create activities')}</button>
        <p className="muted small">{L('O pinyin é gerado com segmentação por dicionário (HSK + CC-CEDICT) e pode errar em caracteres polifônicos.', 'Pinyin is generated by dictionary segmentation (HSK + CC-CEDICT) and may be wrong for polyphonic characters.')}</p>
      </div>
      {progress.userTexts.length > 0 && (
        <section>
          <h3>{L('Seus textos', 'Your texts')}</h3>
          <ul>{progress.userTexts.map((t) => <li key={t.id}><a className="han" href={href('texts/' + t.id)}>{t.title}</a> <button className="btn ghost small" onClick={() => confirm(L('Apagar este texto?', 'Delete this text?')) && update((p) => ({ ...p, userTexts: p.userTexts.filter((x) => x.id !== t.id) }))}>{L('apagar', 'delete')}</button></li>)}</ul>
        </section>
      )}
    </>
  );
}
