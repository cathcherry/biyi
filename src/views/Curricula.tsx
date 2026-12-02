// HSK 2.0 / 3.0 comparison, transition view and data-validation report.

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { CharLink, Empty, PageHead, Tabs, useStartSession } from '../components/ui';
import { HANDWRITING_BANDS, MODES } from '../data/curriculum';
import { loadReport } from '../data/store';
import type { CharEntry, CurriculumId, WordEntry } from '../data/types';
import { recognised, stageOf } from '../pedagogy/srs';
import { buildCustomSession } from '../pedagogy/session';

type Tab = 'overview' | 'words' | 'chars' | 'transition' | 'report';
const CUR_LABEL: Record<CurriculumId, string> = { hsk2: 'HSK 2.0', hsk3: 'HSK 3.0 (2021)', hsk3x: '新HSK (MB)' };
const lvName = (cur: CurriculumId, l?: number) => (l === undefined ? '—' : cur !== 'hsk2' && l === 7 ? '7–9' : String(l));

export default function Curricula() {
  const { L } = useApp();
  const [tab, setTab] = useState<Tab>('overview');
  return (
    <>
      <PageHead zh="课程对比" sub={L('Currículos HSK: comparação, transição 2.0 → 3.0 e validação dos dados', 'HSK curricula: comparison, 2.0 → 3.0 transition and data validation')} />
      <Tabs<Tab> value={tab} onChange={setTab} options={[
        { id: 'overview', label: L('Visão geral', 'Overview') },
        { id: 'words', label: L('Vocabulário', 'Vocabulary') },
        { id: 'chars', label: L('Caracteres', 'Characters') },
        { id: 'transition', label: L('Transição 2.0 → 3.0', 'Transition 2.0 → 3.0') },
        { id: 'report', label: L('Relatório de dados', 'Data report') },
      ]} />
      {tab === 'overview' && <Overview />}
      {tab === 'words' && <WordCompare />}
      {tab === 'chars' && <CharCompare />}
      {tab === 'transition' && <Transition />}
      {tab === 'report' && <Report />}
    </>
  );
}

function Overview() {
  const { lx, progress, update, L, lang } = useApp();
  const u = (lx.meta as any).lexicon;
  return (
    <>
      <section>
        <h2>{L('Modo de currículo', 'Curriculum mode')}</h2>
        <div className="mode-choice">
          {MODES.map((m) => (
            <label key={m.id} className={`radio-card ${progress.settings.curriculum === m.id ? 'on' : ''}`}>
              <input type="radio" name="curmode" checked={progress.settings.curriculum === m.id} onChange={() => update((p) => ({ ...p, settings: { ...p.settings, curriculum: m.id } }))} />
              <span className="han">{m.zh}</span><span className="small">{m[lang]}</span>
            </label>
          ))}
        </div>
        <p className="muted small">{L('Trocar o modo muda filtros, níveis e recomendações. O progresso é guardado por caractere e não é duplicado nem apagado.', 'Switching mode changes filters, levels and recommendations. Progress is stored per character and is never duplicated or reset.')}</p>
      </section>
      <section>
        <h2>{L('Fontes e contagens', 'Sources and counts')}</h2>
        <table className="libtable">
          <thead><tr><th>{L('Currículo', 'Curriculum')}</th><th>{L('Edição / fonte', 'Edition / source')}</th><th>{L('Linhas na fonte', 'Source rows')}</th><th>{L('Entradas lexicais', 'Lexical entries')}</th><th>{L('Formas escritas', 'Written forms')}</th><th>{L('Por nível (entradas)', 'Per level (entries)')}</th><th>{L('Caracteres por nível', 'Characters per level')}</th></tr></thead>
          <tbody>{lx.curricula.map((c) => (
            <tr key={c.id}>
              <td><b>{c.name}</b></td>
              <td className="small">{c.edition}<br /><span className="muted">{c.source}</span></td>
              <td>{c.stats.sourceRows}</td><td>{c.stats.lexicalEntries}</td><td>{c.stats.writtenForms}</td>
              <td className="small">{Object.entries(c.stats.entriesPerLevel).map(([k, v]) => `${c.levelNames[+k] || k}: ${v}`).join(' · ')}</td>
              <td className="small">{Object.entries(c.stats.charsPerLevel).map(([k, v]) => `${c.levelNames[+k] || k}: ${v}`).join(' · ')}</td>
            </tr>
          ))}</tbody>
        </table>
        {u && <p className="small">{L(`União de todas as listas: ${u.lexicalEntries} entradas lexicais (${u.writtenForms} formas escritas) e ${u.characters} caracteres. HSK 2.0 ∩ 3.0: ${u.hsk2_and_hsk3} entradas · só 2.0: ${u.hsk2_only} · só 3.0: ${u.hsk3_only}.`, `Union of all lists: ${u.lexicalEntries} lexical entries (${u.writtenForms} written forms) and ${u.characters} characters. HSK 2.0 ∩ 3.0: ${u.hsk2_and_hsk3} entries · 2.0 only: ${u.hsk2_only} · 3.0 only: ${u.hsk3_only}.`)}</p>}
        <div className="note small">
          <p>{L('As listas “New HSK” da MandarinBean (300/200/500/1000/1600/1800/5600) não coincidem com o padrão oficial GF0025-2021 (500/772/973/1000/1071/1140/5636 linhas). Elas ficam como currículo separado até que a edição seja confirmada; nenhuma das duas é tratada como equivalente à outra.', 'The MandarinBean “New HSK” lists (300/200/500/1000/1600/1800/5600) do not match the official GF0025-2021 standard (500/772/973/1000/1071/1140/5636 rows). They are kept as a separate curriculum until their edition is confirmed; neither is treated as equivalent to the other.')}</p>
          <p>{L('Entradas lexicais = forma escrita + leitura. Linhas da fonte com a mesma forma e leitura (ex.: 白（形）/白（副）) viram uma entrada, com a anotação preservada.', 'Lexical entry = written form + reading. Source rows with the same form and reading (e.g. 白（形）/白（副）) become one entry, keeping the annotation.')}</p>
        </div>
      </section>
    </>
  );
}

function WordCompare() {
  const { lx, L } = useApp();
  const [a, setA] = useState<CurriculumId>('hsk2');
  const [b, setB] = useState<CurriculumId>('hsk3');
  const [view, setView] = useState<'onlyA' | 'onlyB' | 'both' | 'moved'>('onlyB');
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState(300);
  const list = useMemo(() => {
    let r: WordEntry[] = lx.words;
    if (view === 'onlyA') r = r.filter((w) => w.m[a] !== undefined && w.m[b] === undefined);
    if (view === 'onlyB') r = r.filter((w) => w.m[b] !== undefined && w.m[a] === undefined);
    if (view === 'both') r = r.filter((w) => w.m[a] !== undefined && w.m[b] !== undefined);
    if (view === 'moved') r = r.filter((w) => w.m[a] !== undefined && w.m[b] !== undefined && w.m[a] !== w.m[b]);
    if (q) r = r.filter((w) => w.s.includes(q) || w.py.includes(q));
    return r.slice().sort((x, y) => (x.m[b] ?? x.m[a] ?? 99) - (y.m[b] ?? y.m[a] ?? 99));
  }, [lx, a, b, view, q]);
  const sel = (v: CurriculumId, set: (x: CurriculumId) => void) => (
    <select value={v} onChange={(e) => set(e.target.value as CurriculumId)}>{(['hsk2', 'hsk3', 'hsk3x'] as CurriculumId[]).map((c) => <option key={c} value={c}>{CUR_LABEL[c]}</option>)}</select>
  );
  return (
    <>
      <div className="toolbar">
        A {sel(a, setA)} B {sel(b, setB)}
        <div className="chips">
          {([['onlyA', L('só em A', 'only in A')], ['onlyB', L('só em B', 'only in B')], ['both', L('em ambos', 'in both')], ['moved', L('nível diferente', 'different level')]] as const).map(([id, lab]) => (
            <button key={id} className={`chip ${view === id ? 'on' : ''}`} onClick={() => setView(id)}>{lab}</button>
          ))}
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('filtrar', 'filter')} />
      </div>
      <p className="muted small">{list.length} {L('entradas', 'entries')}</p>
      <table className="libtable">
        <thead><tr><th>{L('Palavra', 'Word')}</th><th>Pinyin</th><th>{CUR_LABEL[a]}</th><th>{CUR_LABEL[b]}</th><th>{L('Sentido (CC-CEDICT/lista)', 'Sense (CC-CEDICT/list)')}</th></tr></thead>
        <tbody>{list.slice(0, limit).map((w) => (
          <tr key={w.id}>
            <td className="han">{[...w.s].map((ch, i) => <CharLink key={i} c={ch} />)}{w.note && <small className="muted"> {w.note}</small>}</td>
            <td className="py">{w.py || <span className="warn small">{L('sem pinyin', 'no pinyin')}</span>}</td>
            <td>{lvName(a, w.m[a])}</td><td>{lvName(b, w.m[b])}</td>
            <td className="small">{w.en}{w.flags?.some((f) => f.startsWith('py:') || f === 'en:cedict-approx') && <span className="muted"> · {w.flags.join(', ')}</span>}</td>
          </tr>
        ))}</tbody>
      </table>
      {list.length > limit && <button className="btn" onClick={() => setLimit(limit + 500)}>{L('Mostrar mais', 'Show more')}</button>}
      {!list.length && <Empty>{L('Nenhuma entrada.', 'No entries.')}</Empty>}
    </>
  );
}

function CharCompare() {
  const { lx, progress, L } = useApp();
  const start = useStartSession();
  const [view, setView] = useState<'only2' | 'only3' | 'both' | 'hw' | 'hwNot2'>('only3');
  const [stage, setStage] = useState<'any' | 'notWritten' | 'written'>('any');
  const list = useMemo(() => {
    let r: CharEntry[] = lx.chars;
    const in2 = (e: CharEntry) => !!e.cm?.hsk2;
    const in3 = (e: CharEntry) => !!e.cm?.hsk3;
    if (view === 'only2') r = r.filter((e) => in2(e) && !in3(e));
    if (view === 'only3') r = r.filter((e) => in3(e) && !in2(e));
    if (view === 'both') r = r.filter((e) => in2(e) && in3(e));
    if (view === 'hw') r = r.filter((e) => e.cm?.hsk3?.h);
    if (view === 'hwNot2') r = r.filter((e) => e.cm?.hsk3?.h && !in2(e));
    if (stage === 'notWritten') r = r.filter((e) => stageOf(progress.chars[e.c]) < 2);
    if (stage === 'written') r = r.filter((e) => stageOf(progress.chars[e.c]) >= 2);
    return r;
  }, [lx, view, stage, progress]);
  return (
    <>
      <div className="toolbar">
        <div className="chips">
          {([['only2', L('só HSK 2.0', 'HSK 2.0 only')], ['only3', L('só HSK 3.0', 'HSK 3.0 only')], ['both', L('em ambos', 'in both')], ['hw', L('escrita exigida (3.0)', 'handwriting required (3.0)')], ['hwNot2', L('escrita exigida, ausentes do 2.0', 'handwriting required, not in 2.0')]] as const).map(([id, lab]) => (
            <button key={id} className={`chip ${view === id ? 'on' : ''}`} onClick={() => setView(id)}>{lab}</button>
          ))}
        </div>
        <select value={stage} onChange={(e) => setStage(e.target.value as any)}>
          <option value="any">{L('qualquer estágio', 'any stage')}</option>
          <option value="notWritten">{L('ainda não escrevo', 'not yet writing')}</option>
          <option value="written">{L('já em revisão de escrita', 'already reviewing')}</option>
        </select>
        {list.length > 0 && <button className="btn" onClick={() => start(buildCustomSession(lx, progress, list.slice(0, 30).map((e) => e.c), 'curriculum', L('Comparação de currículos', 'Curriculum comparison')))}>{L('Treinar os 30 primeiros', 'Train first 30')}</button>}
      </div>
      <p className="muted small">{list.length} {L('caracteres', 'characters')}</p>
      <div className="libgrid">
        {list.slice(0, 600).map((e) => (
          <CharLink key={e.c} c={e.c} className={`libcell st${stageOf(progress.chars[e.c])}`}>
            <span className="han">{e.c}</span>
            <small>{e.cm?.hsk2 ? '2.0:' + (e.cm.hsk2.w ?? '') : ''} {e.cm?.hsk3 ? '3.0:' + lvName('hsk3', e.cm.hsk3.c ?? e.cm.hsk3.w) : ''}</small>
          </CharLink>
        ))}
      </div>
    </>
  );
}

function Transition() {
  const { lx, progress, L } = useApp();
  const start = useStartSession();
  const known = (c: string) => recognised(progress.chars[c]) || stageOf(progress.chars[c]) >= 2;
  const groups = useMemo(() => {
    const new3 = lx.chars.filter((e) => e.cm?.hsk3 && !e.cm?.hsk2);
    const unfamiliarChars = new3.filter((e) => !known(e.c));
    const newHandwriting = lx.chars.filter((e) => e.cm?.hsk3?.h && stageOf(progress.chars[e.c]) < 2 && (!e.cm?.hsk2 || (e.cm.hsk2.w ?? 9) > (e.cm.hsk3!.h ?? 0)));
    const recogNotWrite = lx.chars.filter((e) => e.cm?.hsk3 && [1, 2].includes(progress.chars[e.c]?.diag ?? -1) && stageOf(progress.chars[e.c]) < 2);
    const wordsFamiliarChars = lx.words.filter((w) => w.m.hsk3 !== undefined && w.m.hsk2 === undefined && [...w.s].length > 1 && [...w.s].every((c) => !lx.byChar.has(c) || known(c)));
    return { unfamiliarChars, newHandwriting, recogNotWrite, wordsFamiliarChars };
  }, [lx, progress]);
  const assessed = Object.values(progress.chars).filter((p) => p.diag !== undefined || p.n).length;
  const Block = ({ title, note, chars }: { title: string; note: string; chars: string[] }) => (
    <section>
      <div className="section-head"><h3>{title} <span className="count">{chars.length}</span></h3>
        {chars.length > 0 && <button className="btn small" onClick={() => start(buildCustomSession(lx, progress, chars.slice(0, 30), 'transition', title))}>{L('Treinar 30', 'Train 30')}</button>}</div>
      <p className="muted small">{note}</p>
      <div className="charrow small">{chars.slice(0, 160).map((c) => <CharLink key={c} c={c} className="cell" />)}{chars.length > 160 && <span className="muted">+{chars.length - 160}</span>}</div>
    </section>
  );
  return (
    <>
      <p className="lede">{L(`Esta visão depende do que já foi avaliado (${assessed} caracteres com diagnóstico ou tentativas). Itens não avaliados aparecem como “não avaliados”, não como desconhecidos.`, `This view depends on what has been assessed (${assessed} characters diagnosed or practised). Unassessed items are “unassessed”, not unknown.`)}</p>
      <Block title={L('Caracteres novos do HSK 3.0 sem evidência de reconhecimento', 'HSK 3.0-only characters with no recognition evidence')} note={L('Ausentes do HSK 2.0; diagnóstico “nunca aprendi” ou ainda não avaliados.', 'Not in HSK 2.0; diagnosed “never learned” or not yet assessed.')} chars={groups.unfamiliarChars.map((e) => e.c)} />
      <Block title={L('Escrita exigida pelo HSK 3.0 e ainda não em revisão', 'Required for handwriting in HSK 3.0, not yet reviewing')} note={L(`Lista oficial 手写字表 (${Object.values(HANDWRITING_BANDS).map((b) => b.zh).join(' / ')}).`, 'Official 手写字表 list.')} chars={groups.newHandwriting.map((e) => e.c)} />
      <Block title={L('Reconheço, mas não escrevo (segundo o diagnóstico)', 'Recognised but not written (per diagnosis)')} note={L('Caracteres do HSK 3.0 marcados como “reconheço” ou “lembro parcialmente”.', 'HSK 3.0 characters marked “recognise” or “partially remember”.')} chars={groups.recogNotWrite.map((e) => e.c)} />
      <section>
        <h3>{L('Palavras novas do 3.0 formadas só por caracteres que você já conhece', 'HSK 3.0-only words made only of characters you already know')} <span className="count">{groups.wordsFamiliarChars.length}</span></h3>
        <p className="muted small">{L('Vocabulário desconhecido com caracteres familiares — foco em sentido e uso, não em escrita.', 'Unfamiliar vocabulary with familiar characters — focus on meaning and usage, not writing.')}</p>
        <p className="han">{groups.wordsFamiliarChars.slice(0, 200).map((w) => w.s).join('　')}</p>
      </section>
    </>
  );
}

function Report() {
  const { L } = useApp();
  const [r, setR] = useState<any>(null);
  const [err, setErr] = useState('');
  useEffect(() => { loadReport().then(setR).catch((e) => setErr(String(e))); }, []);
  if (err) return <Empty>{err}</Empty>;
  if (!r) return <p className="muted">…</p>;
  const Row = ({ k, v }: { k: string; v: any }) => <tr><td>{k}</td><td>{Array.isArray(v) ? <><b>{v.length}</b> <span className="han small muted">{v.slice(0, 60).join(' ')}{v.length > 60 ? ' …' : ''}</span></> : typeof v === 'object' ? JSON.stringify(v) : String(v)}</td></tr>;
  return (
    <div className="report">
      <p className="muted small">{L('Gerado por scripts/build-data.mjs em ', 'Generated by scripts/build-data.mjs on ')}{new Date(r.built).toLocaleString()}. {L('Também salvo em reports/data-validation.json.', 'Also saved to reports/data-validation.json.')}</p>
      <table className="mini"><tbody>
        <Row k={L('Linhas por fonte', 'Rows per source')} v={r.sourceRows} />
        <Row k={L('União', 'Union')} v={r.union} />
        <Row k={L('Linhas fundidas em entradas existentes', 'Rows merged into existing entries')} v={r.mergedDuplicateRows} />
        <Row k={L('HSK 3.0: caracteres oficiais / escrita exigida', 'HSK 3.0: official / handwriting characters')} v={`${r.hsk3.officialCharacters} / ${r.hsk3.handwritingCharacters} (${r.hsk3.handwritingByBand.join(' + ')})`} />
        <Row k={L('Caracteres oficiais sem palavra no vocabulário 3.0', 'Official characters with no 3.0 vocabulary word')} v={r.hsk3.officialCharsNotInVocabulary} />
        <Row k={L('Leituras ambíguas (revisar)', 'Ambiguous readings (review)')} v={r.ambiguousReadings} />
        <Row k={L('Pinyin tirado do CC-CEDICT (lista 2021 não traz pinyin)', 'Pinyin taken from CC-CEDICT (2021 list has no pinyin)')} v={r.pinyinFromCedict} />
        <Row k={L('Palavras sem pinyin confiável', 'Words without reliable pinyin')} v={r.wordsWithoutPinyin} />
        <Row k={L('Palavras sem definição', 'Words without a definition')} v={r.wordsWithoutEnglish} />
        <Row k={L('Variantes (｜)', 'Variants (｜)')} v={r.variants} />
        <Row k={L('Caracteres sem dados de traços', 'Characters without stroke data')} v={r.characters.withoutStrokeData} />
        <Row k={L('Caracteres sem decomposição', 'Characters without decomposition')} v={r.characters.withoutDecomposition} />
        <Row k={L('Caracteres sem glosa em português', 'Characters without Portuguese gloss')} v={r.characters.withoutPortuguese} />
        <Row k={L('Caracteres sem nenhuma palavra', 'Characters without any word')} v={r.characters.withoutAnyWord} />
        <Row k={L('Coloração por componente disponível', 'Component colouring available')} v={r.characters.withComponentColouring} />
        <Row k={L('Frases: total / caracteres cobertos', 'Sentences: total / characters covered')} v={`${r.sentences.total} / ${r.sentences.charsCovered}`} />
      </tbody></table>
    </div>
  );
}
