// 词典 — unified dictionary over the deduplicated lexicon (all curricula) + optional private packages.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { CharLink, Empty, href, PageHead, SpeakButton, Tabs } from '../components/ui';
import { compactPy, queryToMarked, stripTones } from '../data/pinyin';
import { isHan } from '../data/store';
import { CUR_LONG, CUR_SHORT } from '../data/curriculum';
import type { CurriculumId, WordEntry } from '../data/types';
import { loadRestricted, saveRestricted, deleteRestricted, type RestrictedPackage } from '../progress/db';

const CUR = CUR_SHORT;
const lvl = (c: CurriculumId, l: number) => (c !== 'hsk2' && l === 7 ? '7–9' : String(l));

type Match = 'contains' | 'prefix' | 'suffix' | 'exact';
type Dir = 'zh' | 'pt';

let restrictedCache: RestrictedPackage | null | undefined;

export default function Dictionary({ q: initial }: { q?: string }) {
  const { lx, L } = useApp();
  const [q, setQ] = useState(initial || '');
  const [match, setMatch] = useState<Match>('contains');
  const [dir, setDir] = useState<Dir>('zh');
  const [pkg, setPkg] = useState<RestrictedPackage | null | undefined>(restrictedCache);
  const [sel, setSel] = useState<WordEntry | null>(null);
  const [msg, setMsg] = useState('');
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (restrictedCache !== undefined) return;
    loadRestricted().then((p) => { restrictedCache = p || null; setPkg(restrictedCache); });
  }, []);

  const results = useMemo(() => searchWords(lx.words, q, match), [lx, q, match]);
  const ptHits = useMemo(() => {
    if (!pkg || q.trim().length < 2) return [];
    const nq = norm(q);
    return pkg.entries.filter((e) => e.dir === 'pt-zh' && (match === 'exact' ? norm(e.pt) === nq : match === 'prefix' ? norm(e.pt).startsWith(nq) : norm(e.pt).includes(nq))).slice(0, 60);
  }, [pkg, q, match]);

  const importPkg = async (f: File) => {
    try {
      const p = JSON.parse(await f.text()) as RestrictedPackage;
      if (!['biyi-restricted-dictionary', 'zijian-restricted-dictionary'].includes(p.package) || !Array.isArray(p.entries)) throw new Error(L('arquivo não é um pacote de dicionário do Bǐyì', 'not a Bǐyì dictionary package'));
      await saveRestricted(p);
      restrictedCache = (await loadRestricted()) || null; setPkg(restrictedCache);
      setMsg(L(`Pacote importado: ${p.entries.length} verbetes (${p.source.title}). Fica só neste navegador.`, `Package imported: ${p.entries.length} entries (${p.source.title}). Stored only in this browser.`));
    } catch (e: any) { setMsg(L('Erro: ', 'Error: ') + (e?.message || e)); }
  };

  return (
    <>
      <PageHead zh="词典" sub={L(`Dicionário unificado · ${lx.words.length} entradas lexicais (HSK 2.0 ∪ HSK 3.0 标准 ∪ 考试), definições CC-CEDICT${pkg ? ' + dicionários privados' : ''}`, `Unified dictionary · ${lx.words.length} lexical entries (HSK 2.0 ∪ HSK 3.0 standard ∪ exam), CC-CEDICT definitions${pkg ? ' + private dictionaries' : ''}`)} />
      <div className="search">
        <input className="search-input" value={q} onChange={(e) => { setQ(e.target.value); setSel(null); }} placeholder={dir === 'zh' ? L('环境 · huanjing · huán jìng · environment', '环境 · huanjing · huán jìng · environment') : L('desenvolvimento, banco, baixar…', 'desenvolvimento, banco, baixar…')} aria-label={L('Buscar', 'Search')} />
        <div className="toolbar">
          <div className="chips" role="group" aria-label={L('Direção', 'Direction')}>
            <button className={`chip ${dir === 'zh' ? 'on' : ''}`} aria-pressed={dir === 'zh'} onClick={() => setDir('zh')}>{L('Chinês / pinyin / inglês', 'Chinese / pinyin / English')}</button>
            <button className={`chip ${dir === 'pt' ? 'on' : ''}`} aria-pressed={dir === 'pt'} onClick={() => setDir('pt')}>{L('Português → chinês', 'Portuguese → Chinese')}</button>
          </div>
          <div className="chips" role="group" aria-label={L('Correspondência', 'Match')}>
            {(['contains', 'prefix', 'suffix', 'exact'] as Match[]).map((m) => (
              <button key={m} className={`chip ${match === m ? 'on' : ''}`} aria-pressed={match === m} onClick={() => setMatch(m)}>{{ contains: L('contém', 'contains'), prefix: L('começa com', 'starts with'), suffix: L('termina com', 'ends with'), exact: L('exato', 'exact') }[m]}</button>
            ))}
          </div>
        </div>
      </div>

      <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { if (e.target.files?.[0]) importPkg(e.target.files[0]); e.target.value = ''; }} />
      {msg && dir === 'zh' && <p role="status" className="small">{msg}</p>}
      {dir === 'pt' ? (
        !pkg || !pkg.entries.some((e) => e.dir === 'pt-zh') ? (
          <div className="panel">
            <h3>{L('Dicionário português–chinês privado', 'Private Portuguese–Chinese dictionary')}</h3>
            <p>{L('O dicionário Whitlam & Davies tem direitos reservados, por isso não faz parte do app nem do repositório. Gere o pacote no seu computador com o script de extração e importe-o aqui; ele fica guardado só neste navegador.', 'The Whitlam & Davies dictionary is copyrighted, so it is not part of the app or the repository. Generate the package locally with the extraction script and import it here; it stays in this browser only.')}</p>
            <pre className="small">python3 -I scripts/ingest/extract_ptdict.py dicionario.pdf restricted/</pre>
            <button className="btn primary" onClick={() => file.current?.click()}>{L('Importar pacote privado (.json de restricted/)', 'Import private package (.json from restricted/)')}</button>
            {msg && <p role="status">{msg}</p>}
          </div>
        ) : (
          <>
            <p className="muted small">{pkg.source.title} — {pkg.source.authors}, {pkg.source.publisher}. {L('Extração automática, não verificada: confira a página indicada.', 'Automatic extraction, unverified: check the cited page.')}</p>
            {!ptHits.length && q.trim().length >= 2 && <Empty>{L('Nenhum verbete português encontrado.', 'No Portuguese headword found.')}</Empty>}
            <div className="ptdict">
              {ptHits.map((e) => (
                <article key={e.id} className="pt-entry">
                  <h3><span>{e.pt}</span>{e.fem && <small> {e.fem}</small>} <i className="muted small">{e.pos}</i> <span className="muted small">p. {e.page}</span></h3>
                  <ol>
                    {e.senses.map((s: any, i: number) => {
                      const w = lx.wordsByForm.get(s.zh)?.[0];
                      return (
                        <li key={i}>
                          {s.phrase && <b>{s.phrase} </b>}{s.label && <i className="muted">{s.label} </i>}
                          <a className="han" href="#/dictionary" onClick={(ev) => { ev.preventDefault(); setDir('zh'); setQ(s.zh); setMatch('exact'); }}>{s.zh}</a> <span className="py">{s.py}</span>
                          {w && <span className="small"> {Object.entries(w.m).map(([c, l]) => <span key={c} className="lv">{CUR[c as CurriculumId]}·{lvl(c as CurriculumId, l!)}</span>)}</span>}
                        </li>
                      );
                    })}
                  </ol>
                </article>
              ))}
            </div>
            <details className="small"><summary>{L('Gerenciar pacote', 'Manage package')}</summary>
              <p>{pkg.entries.length} {L('verbetes', 'entries')} · {pkg.source.rights}</p>
              <button className="btn small" onClick={() => file.current?.click()}>{L('Importar outro pacote (ex.: Oxford)', 'Import another package (e.g. Oxford)')}</button>
              <button className="btn danger small" onClick={async () => { if (confirm(L('Remover todos os pacotes privados deste navegador?', 'Remove all private packages from this browser?'))) { await deleteRestricted(); restrictedCache = null; setPkg(null); } }}>{L('Remover pacotes', 'Remove packages')}</button>
            </details>
          </>
        )
      ) : (
        <div className="dict-layout">
          <div>
            <p className="muted small">{results.length} {L('resultados', 'results')}</p>
            <ul className="dict-results">
              {results.slice(0, 150).map((w) => (
                <li key={w.id}>
                  <button className={`dict-row ${sel?.id === w.id ? 'on' : ''}`} onClick={() => setSel(w)}>
                    <span className="han">{w.s}</span> <span className="py">{w.py}</span>
                    <span className="small muted ell">{w.en}</span>
                  </button>
                </li>
              ))}
            </ul>
            {!results.length && q && <Empty>{L('Nada encontrado.', 'Nothing found.')}</Empty>}
          </div>
          <div>{sel ? <WordPanel w={sel} pkg={pkg} /> : q ? null : <p className="muted">{L('Busque por caracteres (busca por parte da palavra), pinyin com ou sem tons, ou inglês.', 'Search by characters (substring), pinyin with or without tones, or English.')}</p>}</div>
        </div>
      )}
    </>
  );
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

export function searchWords(words: WordEntry[], q: string, match: Match): WordEntry[] {
  const s = q.trim();
  if (!s) return [];
  const han = [...s].some(isHan);
  const test = (v: string, needle: string) => (match === 'exact' ? v === needle : match === 'prefix' ? v.startsWith(needle) : match === 'suffix' ? v.endsWith(needle) : v.includes(needle));
  let out: { w: WordEntry; r: number }[] = [];
  if (han) {
    for (const w of words) if (test(w.s, s) || (w.t && test(w.t, s))) out.push({ w, r: w.s === s ? 0 : w.s.length });
  } else {
    const marked = queryToMarked(s);
    const plain = stripTones(s).replace(/[1-5\s']/g, '');
    const en = s.length >= 3 ? new RegExp(`\\b${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i') : null;
    for (const w of words) {
      const cp = compactPy(w.py);
      if (marked && test(cp, marked)) out.push({ w, r: 1 });
      else if (!marked && plain && /^[a-zv]+$/.test(plain) && test(stripTones(cp), plain)) out.push({ w, r: 2 });
      else if (en && en.test(w.en)) out.push({ w, r: 3 });
    }
  }
  out.sort((a, b) => a.r - b.r || Math.min(...Object.values(a.w.m) as number[], 99) - Math.min(...Object.values(b.w.m) as number[], 99) || a.w.s.length - b.w.s.length);
  return out.map((x) => x.w);
}

function WordPanel({ w, pkg }: { w: WordEntry; pkg: RestrictedPackage | null | undefined }) {
  const { lx, L, lang } = useApp();
  const pt = pkg ? pkg.entries.filter((e) => e.dir === 'zh-pt' && e.zh === w.s) : [];
  const ox = pkg ? pkg.entries.filter((e) => e.dir === 'zh-en' && e.zh === w.s) : [];
  const ptRev = pkg ? pkg.entries.filter((e) => e.dir === 'pt-zh' && e.senses.some((s: any) => s.zh === w.s)).slice(0, 8) : [];
  const sentences = lx.sentences.filter((s) => s.zh.includes(w.s)).slice(0, 4);
  const homographs = (lx.wordsByForm.get(w.s) || []).filter((x) => x.id !== w.id);
  const containing = lx.words.filter((x) => x.s !== w.s && x.s.includes(w.s)).slice(0, 24);
  return (
    <article className="word-panel">
      <header>
        <span className="han big-word">{w.s}</span>{w.t && w.t !== w.s && <span className="trad han"> 繁 {w.t}</span>}
        <p className="py-big">{w.py || <span className="warn small">{L('pinyin indisponível', 'pinyin unavailable')}</span>} <SpeakButton text={w.s} /></p>
      </header>
      <dl className="facts">
        <dt>{L('Currículos', 'Curricula')}</dt>
        <dd>{Object.keys(w.m).length ? Object.entries(w.m).map(([c, l]) => <span key={c} className="lv">{CUR_LONG[c as CurriculumId]} · {lvl(c as CurriculumId, l!)}</span>) : L('fora das listas HSK', 'not in HSK lists')}</dd>
        {w.pos && <><dt>{L('Classe (lista MB)', 'Part of speech (MB list)')}</dt><dd className="han">{w.pos}</dd></>}
        {w.note && <><dt>{L('Anotação da fonte', 'Source annotation')}</dt><dd className="han">{w.note}</dd></>}
        <dt>{L('Inglês', 'English')}</dt><dd>{w.en || '—'} {w.flags?.includes('en:cedict') && <small className="muted">(CC-CEDICT)</small>}{w.flags?.includes('en:cedict-approx') && <small className="warn"> ({L('leitura não confirmada', 'reading not confirmed')})</small>}</dd>
        {w.flags?.some((f) => f.startsWith('py:')) && <><dt>{L('Proveniência do pinyin', 'Pinyin provenance')}</dt><dd className="small">{w.flags.filter((f) => f.startsWith('py:')).map((f) => ({ 'py:cedict': L('CC-CEDICT (a lista 2021 não traz pinyin)', 'CC-CEDICT (2021 list has no pinyin)'), 'py:composed': L('composto das leituras dos caracteres — verificar', 'composed from character readings — verify'), 'py:missing': L('não encontrado', 'not found') } as any)[f]).join('; ')}</dd></>}
      </dl>
      {homographs.length > 0 && <p className="small">{L('Mesma forma, outra leitura: ', 'Same form, other reading: ')}{homographs.map((h) => <span key={h.id} className="py">{h.py} ({h.en.slice(0, 40)}) </span>)}</p>}
      <h3>{L('Caracteres', 'Characters')}</h3>
      <div className="row gap-s wrap">{[...w.s].filter(isHan).map((c, i) => (
        <a key={i} className="char-mini" href={href('char/' + c)}><span className="han">{c}</span><small>{lx.byChar.get(c)?.py[0]}</small><small className="muted">{(lx.byChar.get(c)?.[lang === 'pt' ? 'pt' : 'en'] || lx.byChar.get(c)?.en || '').slice(0, 24)}</small></a>
      ))}</div>
      {pt.length > 0 && (
        <>
          <h3>{L('Português (Whitlam & Davies)', 'Portuguese (Whitlam & Davies)')}</h3>
          <ul className="small">{pt.map((e) => <li key={e.id}><span className="py">{e.py}</span> {e.pt} <span className="muted">· p. {e.page}</span></li>)}</ul>
        </>
      )}
      {ox.length > 0 && (
        <>
          <h3>Oxford Chinese Dictionary</h3>
          {ox.map((e) => <p key={e.id} className="small ocr-text">{e.pos && <span className="lv han">{e.pos}</span>} <span className="han">{e.en}</span> <span className="muted">· p. {e.page} · {L('OCR não verificado', 'unverified OCR')}</span></p>)}
        </>
      )}
      {ptRev.length > 0 && <p className="small muted">{L('Aparece como tradução de: ', 'Given as translation of: ')}{ptRev.map((e) => e.pt).join(', ')}</p>}
      {sentences.length > 0 && (
        <>
          <h3>{L('Exemplos', 'Examples')}</h3>
          <ul className="sentlist">{sentences.map((s) => <li key={s.id}><p className="han">{s.zh}</p><p className="muted small">{s.pt}</p></li>)}</ul>
        </>
      )}
      {containing.length > 0 && <><h3>{L('Palavras que contêm', 'Words containing it')}</h3><p className="han">{containing.map((x) => x.s).join('　')}</p></>}
    </article>
  );
}
