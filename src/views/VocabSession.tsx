// 词汇练习 — vocabulary runner. Each task targets one competency of one personal item.
// Lexical selection errors, meaning errors and handwriting errors are recorded separately;
// in written answers each character's handwriting is graded on its own (环境: 环 ✓, 境 ✗).

import { useEffect, useRef, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { CharLink, Empty, go, PageHead, SpeakButton } from '../components/ui';
import { safeGloss } from './Session';
import { applyVocabAttempt, VOCAB_EXERCISES } from '../pedagogy/vocab';
import { COMPETENCIES, KSTATES, type VocabAttempt } from '../progress/knowledge';
import { isHan } from '../data/store';
import { speak } from '../audio/tts';
import { PhotoCapture } from './Photos';
import { Kbd, useHotkeys, useScrollTop } from '../components/hotkeys';

export default function VocabSession() {
  const { progress, update, L } = useApp();
  const s = progress.vocabSession;
  if (!s) return <><PageHead zh="词汇练习" sub={L('Nenhuma sessão de vocabulário', 'No vocabulary session')} /><Empty><a href="#/vocab">{L('Abrir o 词库', 'Open 词库')}</a></Empty></>;
  if (s.idx >= s.tasks.length) {
    const ok = s.results.filter((g) => g >= 3).length;
    return (
      <div className="summary">
        <PageHead zh="完成" sub={L('Sessão de vocabulário concluída', 'Vocabulary session complete')} />
        <div className="stat-row"><div><b>{s.results.length}</b><span>{L('itens', 'items')}</span></div><div><b>{ok}</b><span>{L('sem erro', 'without error')}</span></div></div>
        <button className="btn primary big" onClick={() => { update((p) => ({ ...p, vocabSession: undefined })); go('vocab'); }}>{L('Voltar ao 词库', 'Back to 词库')}</button>
      </div>
    );
  }
  return <Task key={s.id + s.idx} />;
}

function Task() {
  const { progress, update, L } = useApp();
  const s = progress.vocabSession!;
  const it = progress.items[s.tasks[s.idx].key];
  if (!it) return <Empty>{L('Este item foi removido do 词库.', 'This item was removed from 词库.')} <button className="btn" onClick={() => update((p) => ({ ...p, vocabSession: { ...s, idx: s.idx + 1 } }))}>{L('Pular', 'Skip')}</button></Empty>;
  return <TaskInner />;
}

function TaskInner() {
  const { lx, progress, update, record, L, lang } = useApp();
  const s = progress.vocabSession!;
  const t = s.tasks[s.idx];
  const it = progress.items[t.key];
  const ex = VOCAB_EXERCISES.find((e) => e.id === t.ex) || VOCAB_EXERCISES[0];
  const [shown, setShown] = useState(false);
  const [hints, setHints] = useState<string[]>([]);
  const [outcome, setOutcome] = useState<string>('');
  const [chose, setChose] = useState('');
  const [badChars, setBadChars] = useState<string[]>([]);
  const [photo, setPhoto] = useState<string | undefined>();
  const started = useRef(Date.now());
  const word = it.key.startsWith('w:') ? lx.wordById.get(it.key.slice(2)) : undefined;
  const gloss = it.gloss || word?.en || '';
  const py = it.py || word?.py || '';
  const enc = (it.encounters || []).map((id) => progress.encounters[id]).find((e) => e?.sentence?.includes(it.form));
  const bank = lx.sentences.find((x) => x.target === it.form) || lx.sentences.find((x) => x.zh.includes(it.form));
  const cloze = enc ? { zh: enc.sentence!, tr: enc.title ? `— ${enc.sourceType || ''} ${enc.title}` : '' } : bank ? { zh: bank.zh, tr: bank.pt } : null;
  const paper = ex.paper;
  const chars = [...it.form].filter((c) => isHan(c));

  useEffect(() => { if (ex.prompt === 'audio') setTimeout(() => speak(it.form, { rate: progress.settings.ttsRate, voice: progress.settings.ttsVoice }), 250); }, []);

  const OUTCOMES = paper
    ? [
        { id: 'ok', g: 4, zh: '写对了', pt: 'Escrevi certo', en: 'Correct' },
        { id: 'hard', g: 3, zh: '写对了，但很吃力', pt: 'Certo, com esforço', en: 'Correct, with effort' },
        { id: 'chars', g: 2, zh: '词对了，字写错', pt: 'Palavra certa, caractere errado', en: 'Right word, wrong character(s)' },
        { id: 'lexical', g: 1, zh: '用了别的词', pt: 'Usei outra palavra', en: 'Chose another word' },
        { id: 'forgot', g: 0, zh: '想不起来', pt: 'Não lembrei', en: 'Could not recall' },
      ]
    : [
        { id: 'ok', g: 4, zh: '很熟', pt: 'Sei bem', en: 'Know it well' },
        { id: 'hard', g: 3, zh: '懂了', pt: 'Entendi, com esforço', en: 'Got it, with effort' },
        { id: 'vague', g: 2, zh: '模糊', pt: 'Vago / parcial', en: 'Vague / partial' },
        { id: 'forgot', g: 0, zh: '不懂', pt: 'Não sabia', en: 'Didn’t know' },
      ];

  const submit = () => {
    const o = OUTCOMES.find((x) => x.id === outcome);
    if (!o) return;
    const now = Date.now();
    // 'chars': lexical retrieval succeeded; the error is in handwriting only
    const lexicalOk = outcome === 'ok' || outcome === 'hard' || outcome === 'chars';
    const a: VocabAttempt = {
      t: now, comp: t.comp, ex: ex.id, g: outcome === 'chars' && t.comp !== 'write' ? 3 : o.g, assisted: hints.length > 0,
      err: outcome === 'lexical' ? 'lexical' : outcome === 'chars' ? 'handwriting' : o.g < 3 ? (paper ? undefined : 'meaning') : undefined,
      chose: outcome === 'lexical' ? chose || undefined : undefined,
    };
    update((p) => ({ ...p, items: { ...p.items, [it.key]: applyVocabAttempt(p.items[it.key], a) } }));
    // character-level handwriting evidence for written answers
    if (paper && lexicalOk) {
      for (const c of chars) {
        if (!lx.byChar.has(c)) continue;
        const bad = badChars.includes(c);
        record(c, { mode: ex.prompt === 'audio' ? 'dictation' : 'meaning', word: it.form }, bad ? ['wrongStroke'] : [outcome === 'hard' ? 'hard' : 'easy'], { media: photo ? { id: photo } : undefined, hints: hints.length ? hints : undefined, cued: hints.length > 0 }, Date.now() - started.current);
      }
    }
    update((p) => ({ ...p, vocabSession: p.vocabSession ? { ...p.vocabSession, idx: p.vocabSession.idx + 1, results: [...p.vocabSession.results, a.g] } : undefined }));
  };

  const hint = (h: string) => !hints.includes(h) && setHints([...hints, h]);
  const top = useScrollTop<HTMLDivElement>(s.idx);
  useHotkeys({
    space: () => !shown && setShown(true),
    enter: () => (!shown ? setShown(true) : outcome && !(outcome === 'chars' && !badChars.length) ? submit() : undefined),
    ...Object.fromEntries(OUTCOMES.map((o, k) => [String(k + 1), () => shown && setOutcome(o.id)])),
    h: () => !shown && hint('py'),
    p: () => shown && paper && (document.querySelector('.photo-capture button') as HTMLButtonElement | null)?.click(),
    escape: () => go('vocab'),
  });
  const comp = COMPETENCIES.find((c) => c.id === t.comp)!;

  return (
    <div className="session" ref={top}>
      <div className="session-bar">
        <button className="btn ghost" onClick={() => go('vocab')}>← {L('Pausar', 'Pause')}</button>
        <div className="progressline"><span style={{ width: `${(s.idx / s.tasks.length) * 100}%` }} /></div>
        <span className="muted small">{s.idx + 1} / {s.tasks.length}</span>
      </div>
      <div className="mode-label"><span className="han">{ex.zh}</span> · {ex[lang]} · <span className="muted">{L('competência', 'competency')}: {comp[lang]} ({KSTATES[it.k[t.comp] ?? 0][lang]})</span>{t.why === 'due' && <em> · {L('revisão agendada', 'scheduled review')}</em>}</div>
      {!shown && <section className="prompt-card">
        <div className="prompt">
          {ex.prompt === 'form' && <p className="visual-show han">{it.form}</p>}
          {ex.prompt === 'audio' && <div className="row gap-s"><SpeakButton text={it.form} label={L('Ouvir', 'Listen')} /><SpeakButton text={it.form} label={L('Devagar', 'Slow')} rate={progress.settings.ttsRate * 0.65} /></div>}
          {(ex.prompt === 'meaning' || ex.prompt === 'pinyin') && <p className="gloss-big">{safeGloss(gloss) || L('(sem glosa — use o pinyin)', '(no gloss — use pinyin)')}</p>}
          {ex.prompt === 'pinyin' && <p className="py-big">{py}</p>}
          {ex.prompt === 'cloze' && (cloze
            ? <><p className="sentence han">{cloze.zh.split(it.form).map((part, i, arr) => <span key={i}>{part}{i < arr.length - 1 && <span className="gap">{chars.map((_, k) => <span key={k} className="box inline" />)}</span>}</span>)}</p>{cloze.tr && <p className="tr">{cloze.tr}</p>}</>
            : <p className="gloss-big">{safeGloss(gloss)}</p>)}
          {paper && <div className="boxes han">{[...it.form].map((c, i) => isHan(c) ? <span key={i} className="box">{shown || (hints.includes('first') && i === 0) ? c : ''}</span> : <span key={i} className="punct">{c}</span>)}</div>}
          {!shown && (
            <div className="hint-row">
              <span className="muted small">{L('Pistas (registradas):', 'Hints (recorded):')}</span>
              {ex.prompt !== 'pinyin' && <button className="btn ghost small" onClick={() => hint('py')}>{hints.includes('py') ? py : L('pinyin', 'pinyin')}</button>}
              {ex.prompt !== 'meaning' && ex.prompt !== 'pinyin' && <button className="btn ghost small" onClick={() => hint('meaning')}>{hints.includes('meaning') ? safeGloss(gloss) : L('sentido', 'meaning')}</button>}
              {paper && chars.length > 1 && <button className="btn ghost small" onClick={() => hint('first')}>{L('1º caractere', '1st character')}</button>}
            </div>
          )}
        </div>
      </section>}
      {!shown ? (
        <div className="reveal-row">
          <p className="muted">{paper ? L('Escreva no papel e revele.', 'Write on paper, then reveal.') : L('Responda mentalmente (ou em voz alta) e revele.', 'Answer mentally (or aloud), then reveal.')}</p>
          <button className="btn primary big" onClick={() => setShown(true)}>{L('Revelar', 'Reveal')} <Kbd k={L('espaço', 'space')} /></button>
        </div>
      ) : (
        <section className="answer two-col">
          <div className="answer-main">
            {cloze && ex.prompt === 'cloze' && <p className="han small">{cloze.zh}</p>}
            {(ex.prompt === 'meaning' || ex.prompt === 'pinyin') && <p className="small muted">{L('Pergunta', 'Prompt')}: {safeGloss(gloss)}</p>}
            <div className="answer-word han">{[...it.form].map((c, i) => <CharLink key={i} c={c} />)}</div>
            <p className="py">{py} <SpeakButton text={it.form} /></p>
            <p className="tr">{gloss}</p>
            {it.notes && <p className="small">{it.notes}</p>}
          </div>
          <div className="grade">
            <h3>{L('Resultado', 'Result')}</h3>
            <div className="err-grid compact">{OUTCOMES.map((o, k) => (
              <button key={o.id} className={`err ${outcome === o.id ? 'on' : ''} ${o.g >= 3 ? 'ok' : ''}`} aria-pressed={outcome === o.id} onClick={() => setOutcome(o.id)}><Kbd k={String(k + 1)} /><span className="err-txt"><span className="han">{o.zh}</span><span>{o[lang]}</span></span></button>
            ))}</div>
            {outcome === 'lexical' && <label>{L('Qual palavra você usou?', 'Which word did you use?')}<input className="han" value={chose} onChange={(e) => setChose(e.target.value)} /></label>}
            {outcome === 'chars' && (
              <div className="others">
                <span className="small">{L('Quais caracteres saíram errados? (cada um entra na revisão de escrita)', 'Which characters were wrong? (each goes to handwriting review)')}</span>
                <div className="chips">{chars.map((c, i) => <button key={i} aria-pressed={badChars.includes(c)} className={`chip han ${badChars.includes(c) ? 'on bad' : ''}`} onClick={() => setBadChars(badChars.includes(c) ? badChars.filter((x) => x !== c) : [...badChars, c])}>{c}</button>)}</div>
              </div>
            )}
            {paper && <PhotoCapture onSaved={setPhoto} label={L('拍照记录 · fotografar a resposta', '拍照记录 · photograph the answer')} chars={chars} />}
            <div className="submit-bar"><span className="small muted hk-help">1–{OUTCOMES.length} {L('resultado', 'result')} · P {L('foto', 'photo')} · ↵ {L('registrar', 'save')}</span><button className="btn primary big" disabled={!outcome || (outcome === 'chars' && !badChars.length)} onClick={submit}>{L('Registrar e continuar', 'Save and continue')} <Kbd k="↵" /></button></div>
          </div>
        </section>
      )}
    </div>
  );
}
