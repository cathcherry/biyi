import { useEffect, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { loadProductivity } from '../data/store';
import { bandName, CUR_SHORT } from '../data/curriculum';
import type { CurriculumId } from '../data/types';
import { CharLink, Empty, HandwritingTag, href, LevelTag, SpeakButton, StageTag, useStartSession } from '../components/ui';
import { Glyph, RoleLegend } from '../components/Glyph';
import { StrokeAnimation, StrokeFrames } from '../components/StrokeOrder';
import { gloss, sentencesWith, STRUCTURES, textSentencesWith } from '../data/store';
import { Decomp, MODE_LABEL } from './Session';
import { ERROR_BY_ID } from '../pedagogy/errors';
import { buildCustomSession } from '../pedagogy/session';
import { DIAG_LEVELS } from './Diagnostic';
import { recognised, STAGES, stageOf } from '../pedagogy/srs';
import { CharWriting } from './Photos';

export default function CharDetail({ c, tab }: { c: string; tab?: string }) {
  const { lx, progress, L, lang, setDiagnosis } = useApp();
  const start = useStartSession();
  const e = lx.byChar.get(c);
  if (!e) return <Empty>{L('Caractere fora da biblioteca HSK: ', 'Character not in the HSK library: ')}<span className="han">{c}</span>{lx.components[c] && <> · <a href={href('components/' + c)}>{L('ver como componente', 'see as component')}</a></>}</Empty>;
  const p = progress.chars[c];
  const words = e.w.map((i) => lx.words[i]);
  const useful = e.uw.map((i) => lx.words[i]);
  const sents = sentencesWith(lx, c, 5);
  const textHits = textSentencesWith([...lx.texts, ...progress.userTexts], c, 3);
  const st = STRUCTURES.find((s) => s.id === e.struct)!;
  const sameComp = (comp: string) => (lx.components[comp]?.direct || []).filter((x) => x !== c);
  const conf = Object.entries(progress.confusions).filter(([k]) => k.includes(c)).map(([k, n]) => ({ o: [...k].find((x) => x !== c)!, n }));

  return (
    <article className="char-detail">
      <header className="cd-head">
        <div className="cd-glyph"><Glyph c={c} size={240} mode="roles" grid="mi" /></div>
        <div className="cd-info">
          <div className="row gap-s wrap">
            <span className="han cd-char">{c}</span>
            {e.t && <span className="trad han" title={L('tradicional', 'traditional')}>繁 {e.t.join(' ')}</span>}
            <LevelTag lv={e.lv} /><HandwritingTag c={c} /><StageTag c={c} />
          </div>
          <p className="py-big">{e.py.join(' · ')} <SpeakButton text={useful[0]?.s || c} /></p>
          {e.pt && <p className="gloss">{e.pt}</p>}
          <p className={lang === 'pt' ? 'muted' : 'gloss'}>{e.en}</p>
          <dl className="facts">
            <dt>{L('Currículos', 'Curricula')}</dt><dd className="small">{e.cm?.hsk2 && <span className="lv">HSK 2.0 · {e.cm.hsk2.w}</span>} {e.cm?.hsk3 && <span className="lv">HSK 3.0 标准 · {e.cm.hsk3.c !== undefined ? `${L('汉字表', '汉字表')} ${e.cm.hsk3.c === 7 ? '7–9' : e.cm.hsk3.c}` : `${L('via vocabulário', 'via vocabulary')} ${e.cm.hsk3.w === 7 ? '7–9' : e.cm.hsk3.w}`}</span>} {e.cm?.hsk3x && <span className="lv">HSK 3.0 考试 · {e.cm.hsk3x.w === 7 ? '7–9' : e.cm.hsk3x.w}</span>} {!e.cm?.hsk3?.h && e.cm?.hsk3 && <span className="muted">{L('fora da lista de escrita obrigatória', 'not on the required-handwriting list')}</span>}</dd>
            <dt>部首</dt><dd>{e.rad ? <CharLink c={e.rad} /> : '—'}</dd>
            <dt>{L('Traços', 'Strokes')}</dt><dd>{e.sc ?? '—'}</dd>
            <dt>{L('Estrutura', 'Structure')}</dt><dd><span className="han">{st.zh}</span> · {st[lang]}</dd>
            {e.ety?.sem && <><dt>形旁</dt><dd><CharLink c={e.ety.sem} /> <small className="muted">{L('semântico', 'semantic')}</small></dd></>}
            {e.ety?.pho && <><dt>声旁</dt><dd><a className="han" href={href('families/' + e.ety.pho)}>{e.ety.pho}</a> <small className="muted">{L('fonético', 'phonetic')}{lx.byChar.get(e.ety.pho) ? ` · ${lx.byChar.get(e.ety.pho)!.py[0]}` : ''}</small></dd></>}
          </dl>
          <Decomp c={c} />
          <RoleLegend L={L} />
          <div className="row gap-s wrap">
            <button className="btn primary" onClick={() => start(buildCustomSession(lx, progress, [c], 'single', c))}>{L('Treinar agora', 'Train now')}</button>
            {e.sim?.length ? <button className="btn" onClick={() => start(buildCustomSession(lx, progress, [c, ...e.sim!], 'similar', c + ' ' + L('e semelhantes', 'and similar')))}>{L('Treinar com semelhantes', 'Train with similar')}</button> : null}
          </div>
        </div>
      </header>

      <nav className="tabs" aria-label={L('Seções', 'Sections')}>
        <a className={tab !== 'writing' ? 'on' : ''} href={href('char/' + c)}>{L('Caractere', 'Character')}</a>
        <a className={tab === 'writing' ? 'on' : ''} href={href('char/' + c + '/writing')}>书写记录 · {L('Histórico de escrita', 'Writing history')} ({(progress.chars[c]?.log || []).length})</a>
      </nav>
      {tab === 'writing' ? <CharWriting c={c} /> : <>
      {e.ced.length > 0 && (
        <section>
          <h2>{L('Leituras e sentidos (CC-CEDICT)', 'Readings and senses (CC-CEDICT)')}</h2>
          <ul className="readings">{e.ced.map((r, i) => <li key={i}><span className="py">{r.py}</span> — {r.d.join('; ')}</li>)}</ul>
        </section>
      )}

      <section className="grid-2">
        <div>
          <h2>{L('Ordem dos traços', 'Stroke order')}</h2>
          <StrokeAnimation c={c} size={200} />
        </div>
        <div>
          <h2>{L('Passo a passo', 'Step by step')}</h2>
          <StrokeFrames c={c} size={54} />
        </div>
      </section>

      <section>
        <h2>{L('Palavras de dois caracteres úteis', 'Useful two-character words')}</h2>
        <ul className="wordlist">{useful.map((w) => <li key={w.s}><span className="han">{[...w.s].map((ch, i) => <CharLink key={i} c={ch} className={ch === c ? 'accent' : ''} />)}</span> <span className="py">{w.py}</span> <span className="muted">{w.en}</span> <LevelTag lv={w.lv} /></li>)}</ul>
        <details>
          <summary>{L(`Todas as palavras HSK com ${c} (${words.length})`, `All HSK words with ${c} (${words.length})`)}</summary>
          <ul className="wordlist compact">{words.map((w) => <li key={w.s + w.py}><span className="han">{w.s}</span> <span className="py">{w.py}</span> <span className="muted">{w.en}</span> <LevelTag lv={w.lv} /></li>)}</ul>
        </details>
      </section>

      <Productivity c={c} />

      {(sents.length > 0 || textHits.length > 0) && (
        <section>
          <h2>{L('Frases contextualizadas', 'Sentences in context')}</h2>
          <ul className="sentlist">
            {sents.map((s) => <li key={s.id}><p className="han">{s.zh} <SpeakButton text={s.zh} /></p><p className="py small">{s.py}</p><p className="muted small">{s.pt}</p></li>)}
            {textHits.map((h, i) => <li key={'t' + i}><p className="han">{h.sentence}</p><p className="muted small">— <a href={href('texts/' + h.text.id)}>{h.text.title}</a></p></li>)}
          </ul>
        </section>
      )}

      <section className="grid-2">
        <div>
          <h2>{L('Mesmos componentes', 'Same components')}</h2>
          {e.comps.filter((x) => [...x].length === 1 && x !== '？').map((comp) => (
            <div key={comp} className="comp-row">
              <a className="han comp-head" href={href('components/' + comp)}>{comp}</a>
              <div className="charrow small">{sameComp(comp).slice(0, 24).map((x) => <CharLink key={x} c={x} className="cell" />)}{sameComp(comp).length > 24 && <a href={href('components/' + comp)}>+{sameComp(comp).length - 24}</a>}</div>
            </div>
          ))}
          {e.fam?.map((pho) => (
            <p key={pho}><a href={href('families/' + pho)}>{L('Família fonética', 'Phonetic family')} <span className="han">{pho}</span></a>: {lx.familyByPho.get(pho)!.members.map((m) => <CharLink key={m.c} c={m.c} className={m.c === c ? 'accent' : ''} />)}</p>
          ))}
        </div>
        <div>
          <h2>{L('Caracteres semelhantes', 'Similar characters')}</h2>
          {e.sim?.length ? <div className="charrow">{e.sim.map((x) => <CharLink key={x} c={x} className="cell" />)}</div> : <p className="muted">—</p>}
          {conf.length > 0 && <p>{L('Você já confundiu com: ', 'You have confused it with: ')}{conf.map((x) => <span key={x.o}><CharLink c={x.o} /> ×{x.n} </span>)}</p>}
          {e.sim?.length ? <a href={href('similar/' + c)}>{L('Abrir no laboratório de semelhantes', 'Open in the similar-characters lab')} →</a> : null}
        </div>
      </section>

      <section>
        <h2>{L('Seu histórico', 'Your history')}</h2>
        <div className="row gap-s wrap">
          <span>{L('Diagnóstico', 'Diagnosis')}:</span>
          {DIAG_LEVELS.map((d, k) => <button key={k} className={`chip small ${p?.diag === k ? 'on' : ''}`} title={d[lang]} onClick={() => setDiagnosis(c, k)}><span className="han">{d.zh}</span></button>)}
        </div>
        <dl className="facts">
          <dt>{L('Reconhecimento', 'Recognition')}</dt><dd>{recognised(p) ? L('sim', 'yes') : L('não registrado', 'not recorded')}</dd>
          <dt>{L('Escrita', 'Writing')}</dt><dd>{STAGES[stageOf(p)][lang]}</dd>
          <dt>{L('Tentativas', 'Attempts')}</dt><dd>{p?.n || 0} · {L('erros', 'errors')} {p?.fails || 0}</dd>
          <dt>{L('Dias com acerto sem pista', 'Days with unaided success')}</dt><dd>{p?.correctDays?.length || 0}</dd>
          <dt>{L('Próxima revisão', 'Next review')}</dt><dd>{p?.srs ? new Date(p.srs.due).toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) + ` · ${L('intervalo', 'interval')} ${p.srs.ivl}d` : '—'}</dd>
        </dl>
        {p?.log?.length ? (
          <table className="logtable">
            <thead><tr><th>{L('Data', 'Date')}</th><th>{L('Exercício', 'Exercise')}</th><th>{L('Resultado', 'Result')}</th><th>{L('Notas', 'Notes')}</th></tr></thead>
            <tbody>
              {p.log.slice().reverse().slice(0, 25).map((a, i) => (
                <tr key={i}>
                  <td className="small">{new Date(a.t).toLocaleDateString()}</td>
                  <td className="small">{MODE_LABEL[a.mode]?.[lang] || a.mode}</td>
                  <td className={a.g >= 3 ? 'ok' : 'bad'}>{(a.e || []).map((x) => ERROR_BY_ID[x]?.[lang]).join(', ')}</td>
                  <td className="small">{[a.wrote && `${L('escreveu', 'wrote')} ${a.wrote}`, a.conf && `↔ ${a.conf}`, a.note].filter(Boolean).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="muted">{L('Sem tentativas registradas.', 'No attempts yet.')}</p>}
      </section>
      </>}
    </article>
  );
}

/** Character-to-word network: what learning this character lets you write, ordered by approximate frequency. */
function Productivity({ c }: { c: string }) {
  const { lx, progress, L } = useApp();
  const [extra, setExtra] = useState<[string, string, string, number][] | null>(null);
  useEffect(() => { loadProductivity().then((p) => setExtra(p[c] || [])).catch(() => setExtra([])); }, [c]);
  const e = lx.byChar.get(c)!;
  const writable = (ch: string) => stageOf(progress.chars[ch]) >= 2;
  const words = e.w.map((i) => lx.words[i]).filter((w) => [...w.s].length > 1).sort((a, b) => (b.fq || 0) - (a.fq || 0)).slice(0, 16);
  const missing = (form: string) => [...form].filter((ch) => ch !== c && lx.byChar.has(ch) && !writable(ch));
  return (
    <section>
      <h2>{L('Rede de palavras', 'Word network')}</h2>
      <p className="muted small">{L('Ordenadas pela frequência aproximada (dicionário do jieba). Em cinza: outros caracteres que você ainda não escreve.', 'Ordered by approximate frequency (jieba dictionary). Grey: other characters you cannot write yet.')}</p>
      <ul className="net-list">
        {words.map((w) => (
          <li key={w.id}>
            <span className="han">{[...w.s].map((ch, i) => <CharLink key={i} c={ch} className={ch === c ? 'accent' : missing(w.s).includes(ch) ? 'muted' : ''} />)}</span>
            <span className="py small">{w.py}</span>
            <span className="small">{Object.entries(w.m).map(([k, l]) => <span key={k} className="lv">{CUR_SHORT[k as CurriculumId]}·{bandName(k as CurriculumId, l!)}</span>)}</span>
            {progress.items['w:' + w.id] && <span className="lv">词库</span>}
          </li>
        ))}
      </ul>
      {extra && extra.length > 0 && (
        <details>
          <summary>{L(`Fora das listas HSK (${extra.length})`, `Outside the HSK lists (${extra.length})`)}</summary>
          <ul className="net-list">{extra.map(([w, py, en]) => <li key={w}><span className="han">{[...w].map((ch, i) => <CharLink key={i} c={ch} className={ch === c ? 'accent' : ''} />)}</span> <span className="py small">{py}</span> <span className="small muted">{en}</span></li>)}</ul>
        </details>
      )}
    </section>
  );
}
