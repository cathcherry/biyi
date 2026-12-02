import { useMemo, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { CharLink, Empty, LevelPicker, PageHead, useStartSession } from '../components/ui';
import { gloss, searchChars, STRUCTURES, type SearchFilters } from '../data/store';
import { stageOf, STAGES } from '../pedagogy/srs';
import { buildCustomSession } from '../pedagogy/session';

const FIELDS: { id: SearchFilters['field']; pt: string; en: string }[] = [
  { id: 'all', pt: 'Tudo', en: 'All' },
  { id: 'char', pt: 'Caractere', en: 'Character' },
  { id: 'pinyin', pt: 'Pinyin', en: 'Pinyin' },
  { id: 'meaning', pt: 'Significado', en: 'Meaning' },
  { id: 'word', pt: 'Palavra', en: 'Word' },
  { id: 'radical', pt: 'Radical', en: 'Radical' },
  { id: 'component', pt: 'Componente', en: 'Component' },
  { id: 'family', pt: 'Família fonética', en: 'Phonetic family' },
];

export default function Library() {
  const { lx, progress, L, lang } = useApp();
  const start = useStartSession();
  const [q, setQ] = useState('');
  const [field, setField] = useState<SearchFilters['field']>('all');
  const [levels, setLevels] = useState<number[]>(useApp().progress.settings.levels);
  const [structure, setStructure] = useState('');
  const [stage, setStage] = useState<number | ''>('');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [limit, setLimit] = useState(400);

  const results = useMemo(() => {
    let r = searchChars(lx, { q, field, levels, structure: structure || undefined });
    if (stage !== '') r = r.filter((e) => stageOf(progress.chars[e.c]) === stage);
    return r;
  }, [lx, q, field, levels, structure, stage, progress]);

  const counts = lx.meta.counts;
  return (
    <>
      <PageHead zh="汉字库" sub={L(`Biblioteca de caracteres · ${counts.chars} caracteres (HSK 2.0 ∪ HSK 3.0) · ${lx.chars.filter((e) => e.lv < 99).length} no currículo ativo`, `Character library · ${counts.chars} characters (HSK 2.0 ∪ HSK 3.0) · ${lx.chars.filter((e) => e.lv < 99).length} in the active curriculum`)} />
      <div className="search">
        <input className="search-input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('字、拼音 (qing / qīng / qing1)、significado, palavra, 氵…', '字, pinyin (qing / qīng / qing1), meaning, word, 氵…')} />
        <div className="chips">
          {FIELDS.map((f) => <button key={f.id} className={`chip ${field === f.id ? 'on' : ''}`} onClick={() => setField(f.id)}>{f[lang]}</button>)}
        </div>
      </div>
      <div className="toolbar">
        <LevelPicker value={levels} onChange={setLevels} />
        <select value={structure} onChange={(e) => setStructure(e.target.value)}>
          <option value="">{L('Todas as estruturas', 'All structures')}</option>
          {STRUCTURES.map((s) => <option key={s.id} value={s.id}>{s.zh} · {s[lang]}</option>)}
        </select>
        <select value={stage} onChange={(e) => setStage(e.target.value === '' ? '' : Number(e.target.value))}>
          <option value="">{L('Todos os estágios', 'All stages')}</option>
          {STAGES.map((s, i) => <option key={i} value={i}>{s.zh} · {s[lang]}</option>)}
        </select>
        <div className="chips">
          <button className={`chip ${view === 'grid' ? 'on' : ''}`} onClick={() => setView('grid')}>{L('Grade', 'Grid')}</button>
          <button className={`chip ${view === 'list' ? 'on' : ''}`} onClick={() => setView('list')}>{L('Lista', 'List')}</button>
        </div>
      </div>
      <div className="section-head">
        <span className="muted">{results.length} {L('caracteres', 'characters')}</span>
        {results.length > 0 && results.length <= 60 && (
          <button className="btn" onClick={() => start(buildCustomSession(lx, progress, results.map((e) => e.c), 'library', L('Seleção da biblioteca', 'Library selection')))}>{L('Treinar estes', 'Train these')}</button>
        )}
      </div>
      {!results.length && <Empty>{L('Nenhum caractere encontrado. Tente outro campo de busca ou níveis.', 'No characters found. Try another field or levels.')}</Empty>}
      {view === 'grid' ? (
        <div className="libgrid">
          {results.slice(0, limit).map((e) => (
            <CharLink key={e.c} c={e.c} className={`libcell st${stageOf(progress.chars[e.c])}`}>
              <span className="han">{e.c}</span>
              <small>{e.py[0]}</small>
            </CharLink>
          ))}
        </div>
      ) : (
        <table className="libtable">
          <thead><tr><th>字</th><th>{L('Pinyin', 'Pinyin')}</th><th>{L('Significado', 'Meaning')}</th><th>部首</th><th>{L('Traços', 'Strokes')}</th><th>HSK</th><th>{L('Estágio', 'Stage')}</th></tr></thead>
          <tbody>
            {results.slice(0, limit).map((e) => (
              <tr key={e.c}>
                <td><CharLink c={e.c} className="big-link" /></td>
                <td className="py">{e.py.join(', ')}</td>
                <td>{gloss(e, lang)}</td>
                <td className="han">{e.rad}</td>
                <td>{e.sc}</td>
                <td>{e.lv}</td>
                <td className="small">{STAGES[stageOf(progress.chars[e.c])][lang]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {results.length > limit && <button className="btn" onClick={() => setLimit(limit + 400)}>{L('Mostrar mais', 'Show more')} ({results.length - limit})</button>}
    </>
  );
}
