// 我的词库 — personal vocabulary: items referencing canonical records, multi-competency states,
// collections, encounters, and entry points to differentiated learning paths.

import { useMemo, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { CUR_LONG, CUR_SHORT } from '../data/curriculum';
import type { CurriculumId } from '../data/types';
import { CharLink, Empty, go, href, PageHead, SpeakButton } from '../components/ui';
import { COMPETENCIES, KSTATES, SOURCE_TYPES, overallState, type Competency, type PersonalItem } from '../progress/knowledge';
import { buildVocabSession, dueVocab, PATHS, type LearningPath } from '../pedagogy/vocab';
import { Modal } from '../components/Modal';
import { uid } from '../progress/knowledge';

export default function MyVocab() {
  const { lx, progress, update, L, lang } = useApp();
  const [q, setQ] = useState('');
  const [coll, setColl] = useState('');
  const [comp, setComp] = useState<Competency | ''>('');
  const [maxState, setMaxState] = useState(7);
  const [source, setSource] = useState('');
  const [onlyProv, setOnlyProv] = useState(false);
  const [sel, setSel] = useState<PersonalItem | null>(null);
  const [path, setPath] = useState<LearningPath>('mixed');
  const [n, setN] = useState(20);
  const [newColl, setNewColl] = useState('');
  const items = Object.values(progress.items).filter((i) => i.kind !== 'char');
  const due = dueVocab(progress);

  const list = useMemo(() => items.filter((it) => {
    if (q && !it.form.includes(q) && !(it.py || '').includes(q) && !(it.gloss || '').toLowerCase().includes(q.toLowerCase())) return false;
    if (coll && !it.collections?.includes(coll)) return false;
    if (comp && (it.k[comp] ?? 0) > maxState) return false;
    if (onlyProv && !it.provisional) return false;
    if (source && !(it.encounters || []).some((e) => progress.encounters[e]?.sourceType === source)) return false;
    return true;
  }).sort((a, b) => b.updated - a.updated), [items, q, coll, comp, maxState, source, onlyProv, progress.encounters]);

  const start = (keys?: string[]) => {
    const tasks = buildVocabSession(lx, progress, path, n, keys);
    if (!tasks.length) { alert(L('Nada para praticar com estes critérios.', 'Nothing to practise with these criteria.')); return; }
    update((p) => ({ ...p, vocabSession: { id: uid(), title: PATHS.find((x) => x.id === path)!.zh, tasks, idx: 0, started: Date.now(), results: [] } }));
    go('vocab-session');
  };

  return (
    <>
      <PageHead zh="我的词库" sub={L(`Seu vocabulário pessoal · ${items.length} itens · ${due.length} revisões pendentes`, `Your personal vocabulary · ${items.length} items · ${due.length} reviews due`)}>
        {progress.vocabSession && progress.vocabSession.idx < progress.vocabSession.tasks.length && <a className="btn" href={href('vocab-session')}>{L('Continuar sessão', 'Resume session')}</a>}
      </PageHead>
      <section className="panel">
        <h3>{L('Praticar', 'Practise')}</h3>
        <div className="mode-choice">
          {PATHS.map((p) => (
            <label key={p.id} className={`radio-card ${path === p.id ? 'on' : ''}`}><input type="radio" name="path" checked={path === p.id} onChange={() => setPath(p.id)} /><span className="han">{p.zh}</span><span className="small">{p[lang]}</span></label>
          ))}
        </div>
        <div className="row gap-s wrap">
          <label className="inline">{L('itens', 'items')} <select value={n} onChange={(e) => setN(+e.target.value)}>{[10, 20, 30, 50].map((x) => <option key={x}>{x}</option>)}</select></label>
          <button className="btn primary" disabled={!items.length} onClick={() => start()}>{L('Começar', 'Start')}</button>
          {list.length > 0 && list.length < items.length && <button className="btn" onClick={() => start(list.map((i) => i.key).slice(0, n))}>{L(`Só os ${Math.min(n, list.length)} filtrados`, `Only the ${Math.min(n, list.length)} filtered`)}</button>}
        </div>
        <p className="muted small">{L('“Entendo, mas não escrevo” pula explicações e vai direto à escrita; “aprender palavras novas” começa por sentido e reconhecimento.', '“Understand but can’t write” skips explanations and goes straight to writing; “acquire” starts with meaning and recognition.')}</p>
      </section>

      <div className="toolbar">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('buscar', 'search')} aria-label={L('buscar', 'search')} />
        <select value={coll} onChange={(e) => setColl(e.target.value)} aria-label={L('coleção', 'collection')}><option value="">{L('todas as coleções', 'all collections')}</option>{progress.collections.map((c) => <option key={c}>{c}</option>)}</select>
        <select value={comp} onChange={(e) => setComp(e.target.value as any)} aria-label={L('competência', 'competency')}><option value="">{L('qualquer competência', 'any competency')}</option>{COMPETENCIES.map((c) => <option key={c.id} value={c.id}>{c[lang]}</option>)}</select>
        {comp && <select value={maxState} onChange={(e) => setMaxState(+e.target.value)} aria-label={L('estado máximo', 'maximum state')}>{KSTATES.map((s, i) => <option key={i} value={i}>≤ {s[lang]}</option>)}</select>}
        <select value={source} onChange={(e) => setSource(e.target.value)} aria-label={L('fonte', 'source')}><option value="">{L('qualquer fonte', 'any source')}</option>{SOURCE_TYPES.map((s) => <option key={s}>{s}</option>)}</select>
        <label className="inline"><input type="checkbox" checked={onlyProv} onChange={(e) => setOnlyProv(e.target.checked)} /> {L('só provisórios', 'provisional only')}</label>
      </div>
      {!items.length ? (
        <Empty>{L('Seu 词库 está vazio. Use “快速添加” (botão + no topo) para guardar palavras que encontrar em vídeos, posts e conversas.', 'Your 词库 is empty. Use “快速添加” (the + button) to save words you meet in videos, posts and conversations.')}</Empty>
      ) : (
        <table className="libtable vocab-table">
          <thead><tr><th>{L('Item', 'Item')}</th><th>{L('Sentido', 'Meaning')}</th>{COMPETENCIES.map((c) => <th key={c.id} title={c[lang]} className="han">{c.zh}</th>)}<th>{L('Coleções', 'Collections')}</th></tr></thead>
          <tbody>{list.slice(0, 300).map((it) => (
            <tr key={it.key} onClick={() => setSel(it)} className="clickable" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSel(it)}>
              <td><span className="han big-link">{it.form}</span> <span className="py small">{it.py}</span>{it.provisional && <span className="lv warn" title={L('não verificado', 'unverified')}>{L('provisório', 'provisional')}</span>}</td>
              <td className="small">{(it.gloss || '').slice(0, 60)}</td>
              {COMPETENCIES.map((c) => <td key={c.id}><span className={`ks ks${it.k[c.id] ?? 0}`} title={KSTATES[it.k[c.id] ?? 0][lang]}>{it.k[c.id] ? KSTATES[it.k[c.id]!].zh.slice(0, 2) : '·'}</span></td>)}
              <td className="small han">{(it.collections || []).join(' ')}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <details className="small">
        <summary>{L('Gerenciar coleções', 'Manage collections')}</summary>
        <div className="row gap-s wrap">{progress.collections.map((c) => <span key={c} className="chip han">{c} <button className="btn ghost small" aria-label={L('remover coleção', 'remove collection')} onClick={() => confirm(L(`Remover a coleção ${c}? Os itens continuam no 词库.`, `Remove collection ${c}? Items stay in 词库.`)) && update((p) => ({ ...p, collections: p.collections.filter((x) => x !== c) }))}>×</button></span>)}</div>
        <div className="row gap-s"><input value={newColl} onChange={(e) => setNewColl(e.target.value)} placeholder={L('nova coleção', 'new collection')} /><button className="btn small" disabled={!newColl.trim()} onClick={() => { update((p) => ({ ...p, collections: [...new Set([...p.collections, newColl.trim()])] })); setNewColl(''); }}>{L('criar', 'create')}</button></div>
      </details>
      {sel && <ItemEditor key={sel.key} itemKey={sel.key} onClose={() => setSel(null)} onPractise={(k) => { setSel(null); start([k]); }} />}
    </>
  );
}

function ItemEditor({ itemKey, onClose, onPractise }: { itemKey: string; onClose: () => void; onPractise: (k: string) => void }) {
  const { lx, progress, update, L, lang } = useApp();
  const it = progress.items[itemKey];
  if (!it) return null;
  const set = (patch: Partial<PersonalItem>) => update((p) => ({ ...p, items: { ...p.items, [itemKey]: { ...p.items[itemKey], ...patch, updated: Date.now() } } }));
  const word = it.key.startsWith('w:') ? lx.wordById.get(it.key.slice(2)) : undefined;
  const encs = (it.encounters || []).map((e) => progress.encounters[e]).filter(Boolean);
  const questions = Object.values(progress.questions).filter((q) => q.links.includes(itemKey));
  return (
    <Modal open onClose={onClose} title={it.form} wide>
      <div className="row gap-s wrap"><span className="han big-word">{it.form}</span><span className="py-big">{it.py}</span><SpeakButton text={it.form} />{it.provisional && <span className="lv warn">{L('provisório — não verificado', 'provisional — unverified')}</span>}</div>
      {word && <p className="small">{word.en} {Object.entries(word.m).map(([c, l]) => <span key={c} className="lv">{CUR_LONG[c as CurriculumId]}·{c !== 'hsk2' && l === 7 ? '7–9' : l}</span>)} <a href={href('dictionary/' + it.form)}>{L('dicionário', 'dictionary')}</a></p>}
      {it.provisional && (
        <div className="grid-2">
          <label>Pinyin<input defaultValue={it.py} onBlur={(e) => set({ py: e.target.value })} /></label>
          <label>{L('Sentido', 'Meaning')}<input defaultValue={it.gloss} onBlur={(e) => set({ gloss: e.target.value })} /></label>
        </div>
      )}
      <h3>{L('O que eu sei (por competência)', 'What I know (per competency)')}</h3>
      <div className="comp-grid">
        {COMPETENCIES.map((c) => (
          <label key={c.id}><span><span className="han">{c.zh}</span> {c[lang]}</span>
            <select value={it.k[c.id] ?? 0} onChange={(e) => set({ k: { ...it.k, [c.id]: +e.target.value } })}>{KSTATES.map((s, i) => <option key={i} value={i}>{s.zh} · {s[lang]}</option>)}</select>
            {it.srs?.[c.id] && <small className="muted">{L('próxima revisão', 'next review')}: {new Date(it.srs[c.id]!.due).toLocaleDateString()}</small>}
          </label>
        ))}
      </div>
      <p className="muted small">{L('Os estados mudam com os exercícios; aqui você pode corrigi-los. “Não avaliado” não significa desconhecido.', 'States change with exercises; you can correct them here. “Unassessed” does not mean unknown.')}</p>
      <div className="grid-2">
        <label>{L('Sentido que estou estudando', 'Sense I am studying')}<input defaultValue={it.gloss} onBlur={(e) => set({ gloss: e.target.value })} /></label>
        <label>{L('Dúvida específica', 'Specific doubt')}<input defaultValue={it.uncertainty} onBlur={(e) => set({ uncertainty: e.target.value || undefined })} /></label>
      </div>
      <label>{L('Notas', 'Notes')}<textarea rows={2} defaultValue={it.notes} onBlur={(e) => set({ notes: e.target.value || undefined })} /></label>
      <div className="chips">{progress.collections.map((c) => <button key={c} aria-pressed={!!it.collections?.includes(c)} className={`chip han ${it.collections?.includes(c) ? 'on' : ''}`} onClick={() => set({ collections: it.collections?.includes(c) ? it.collections.filter((x) => x !== c) : [...(it.collections || []), c] })}>{c}</button>)}</div>
      <h3>{L('Caracteres', 'Characters')}</h3>
      <div className="charrow">{[...it.form].filter((c) => lx.byChar.has(c)).map((c, i) => <CharLink key={i} c={c} className="cell" />)}</div>
      {encs.length > 0 && <><h3>{L('Onde encontrei', 'Where I met it')}</h3><ul className="sentlist">{encs.map((e) => <li key={e.id}>{e.sentence && <p className="han">{e.sentence}</p>}<p className="small muted">{[e.sourceType, e.title, e.timestamp].filter(Boolean).join(' · ')} {e.url && <a href={e.url} target="_blank" rel="noreferrer noopener">link</a>} · {new Date(e.created).toLocaleDateString()}</p></li>)}</ul></>}
      {questions.length > 0 && <p className="small">{L('Dúvidas ligadas: ', 'Linked questions: ')}{questions.map((q) => <a key={q.id} href={href('questions/' + q.id)}>{q.title} </a>)}</p>}
      {(it.log?.length || 0) > 0 && <details><summary>{L('Histórico', 'History')} ({it.log!.length})</summary><ul className="small">{it.log!.slice().reverse().slice(0, 30).map((a, i) => <li key={i}>{new Date(a.t).toLocaleDateString()} · {COMPETENCIES.find((c) => c.id === a.comp)?.[lang]} · {a.g >= 3 ? '✓' : '✗'} {a.err && `(${a.err}${a.chose ? ': ' + a.chose : ''})`} {a.assisted && L('com pista', 'assisted')}</li>)}</ul></details>}
      <div className="row gap-s end">
        <button className="btn danger" onClick={() => { if (confirm(L('Remover do 词库? O histórico deste item será apagado (os registros de escrita dos caracteres continuam).', 'Remove from 词库? This item’s history is deleted (character writing records remain).'))) { update((p) => { const { [itemKey]: _, ...rest } = p.items; return { ...p, items: rest }; }); onClose(); } }}>{L('Remover', 'Remove')}</button>
        <a className="btn" href={href('questions/new/' + encodeURIComponent(itemKey))}>{L('Registrar dúvida', 'Record a question')}</a>
        <button className="btn primary" onClick={() => onPractise(itemKey)}>{L('Praticar agora', 'Practise now')}</button>
      </div>
      {void overallState}
    </Modal>
  );
}
