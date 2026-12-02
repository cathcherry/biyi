// 快速添加 — fast capture while consuming Chinese content. Single item, batch list, or a whole text.

import { useMemo, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { CUR_LONG, CUR_SHORT } from '../data/curriculum';
import type { CurriculumId } from '../data/types';
import { Modal } from '../components/Modal';
import { isHan, segment, loadCedictLite } from '../data/store';
import type { WordEntry } from '../data/types';
import { charKey, COMPETENCIES, KSTATES, SOURCE_TYPES, uid, wordKey, type Encounter, type PersonalItem } from '../progress/knowledge';
import type { Progress } from '../progress/model';

type Tab = 'one' | 'batch' | 'text';

/** Quick knowledge presets → competency states (one tap instead of six selects). */
const PRESETS: { id: string; zh: string; pt: string; en: string; k: PersonalItem['k'] }[] = [
  { id: 'new', zh: '不认识', pt: 'Não conheço', en: 'Don’t know it', k: { read: 1, meaning: 1 } },
  { id: 'seen', zh: '见过', pt: 'Já vi, sentido vago', en: 'Seen it, vague', k: { read: 3, meaning: 2 } },
  { id: 'understand', zh: '懂，不会用', pt: 'Entendo, não uso', en: 'Understand, don’t use', k: { read: 4, meaning: 4, recall: 2 } },
  { id: 'nowrite', zh: '会用，不会写', pt: 'Uso, mas não escrevo', en: 'Use it, can’t write it', k: { read: 6, meaning: 6, recall: 5, write: 2 } },
  { id: 'known', zh: '掌握', pt: 'Domino', en: 'Know it well', k: { read: 6, meaning: 6, recall: 6, usage: 5 } },
];

export function itemForWord(w: WordEntry, now: number): PersonalItem {
  return { key: wordKey(w.id), kind: [...w.s].length === 1 ? 'word' : /[…，,]/.test(w.s) || [...w.s].length >= 4 ? 'expr' : 'word', form: w.s, py: w.py, gloss: w.en, added: now, updated: now, k: {} };
}

/** Merge into an existing item (never duplicate): keeps the higher state per competency, unions collections. */
export function mergeItem(p: Progress, it: PersonalItem): PersonalItem {
  const old = p.items[it.key];
  if (!old) return it;
  const k = { ...old.k };
  for (const [c, v] of Object.entries(it.k)) if ((v ?? 0) > (k[c as keyof typeof k] ?? 0)) k[c as keyof typeof k] = v;
  return {
    ...old, k, updated: it.updated,
    collections: [...new Set([...(old.collections || []), ...(it.collections || [])])],
    tags: [...new Set([...(old.tags || []), ...(it.tags || [])])],
    encounters: [...new Set([...(old.encounters || []), ...(it.encounters || [])])],
    priority: Math.max(old.priority ?? 1, it.priority ?? 1),
    notes: [old.notes, it.notes].filter(Boolean).join('\n') || undefined,
    uncertainty: it.uncertainty || old.uncertainty,
  };
}

export default function QuickAdd({ open, onClose, initial }: { open: boolean; onClose: () => void; initial?: string }) {
  const { L } = useApp();
  // a shared sentence/post opens the text tab; a single word opens the single-item form
  const [tab, setTab] = useState<Tab>(initial && ([...initial].length > 8 || /[，。！？,.!?\s]/.test(initial.trim())) ? 'text' : 'one');
  return (
    <Modal open={open} onClose={onClose} title={L('快速添加 · Adicionar rápido', '快速添加 · Quick add')} wide>
      <div className="tabs" role="tablist">
        {([['one', L('Uma palavra', 'One item')], ['batch', L('Lista', 'List')], ['text', L('Texto / legenda / post', 'Text / subtitle / post')]] as [Tab, string][]).map(([id, l]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{l}</button>
        ))}
      </div>
      {tab === 'one' && <One initial={initial} onDone={onClose} />}
      {tab === 'batch' && <Batch onDone={onClose} />}
      {tab === 'text' && <TextCapture onDone={onClose} initial={initial} />}
    </Modal>
  );
}

function SourceFields({ src, set }: { src: Partial<Encounter>; set: (s: Partial<Encounter>) => void }) {
  const { L } = useApp();
  return (
    <details className="source-fields">
      <summary>{L('Contexto e fonte (opcional)', 'Context and source (optional)')}</summary>
      <label>{L('Frase original', 'Original sentence')}<textarea rows={2} className="han" value={src.sentence || ''} onChange={(e) => set({ ...src, sentence: e.target.value })} /></label>
      <div className="grid-3">
        <label>{L('Fonte', 'Source')}<select value={src.sourceType || ''} onChange={(e) => set({ ...src, sourceType: e.target.value || undefined })}><option value="">—</option>{SOURCE_TYPES.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>{L('Título', 'Title')}<input value={src.title || ''} onChange={(e) => set({ ...src, title: e.target.value })} /></label>
        <label>{L('Minuto do vídeo', 'Video time')}<input value={src.timestamp || ''} placeholder="12:34" onChange={(e) => set({ ...src, timestamp: e.target.value })} /></label>
      </div>
      <label>URL<input type="url" value={src.url || ''} onChange={(e) => set({ ...src, url: e.target.value })} /></label>
    </details>
  );
}

function One({ initial, onDone }: { initial?: string; onDone: () => void }) {
  const { lx, progress, update, L, lang } = useApp();
  const [text, setText] = useState(initial || '');
  const [pick, setPick] = useState<string>('');
  const [preset, setPreset] = useState('understand');
  const [priority, setPriority] = useState(2);
  const [colls, setColls] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [doubt, setDoubt] = useState('');
  const [src, setSrc] = useState<Partial<Encounter>>({});
  const [provPy, setProvPy] = useState('');
  const [provGloss, setProvGloss] = useState('');
  const [saved, setSaved] = useState('');
  const form = text.trim().replace(/\s+/g, '');
  const entries = lx.wordsByForm.get(form) || [];
  const single = [...form].length === 1 && lx.byChar.has(form);
  const guessPy = useMemo(() => [...form].map((c) => lx.byChar.get(c)?.py[0] || '?').join(' '), [form]);
  const chosen = entries.find((w) => w.id === pick) || (entries.length === 1 ? entries[0] : undefined);

  const save = () => {
    if (!form || ![...form].some(isHan)) return;
    const now = Date.now();
    const k = PRESETS.find((p) => p.id === preset)!.k;
    let it: PersonalItem;
    if (chosen) it = { ...itemForWord(chosen, now), k };
    else if (single && !entries.length) it = { key: charKey(form), kind: 'char', form, py: lx.byChar.get(form)!.py[0], gloss: lx.byChar.get(form)!.en, added: now, updated: now, k };
    else it = { key: 'x:' + uid(), kind: [...form].length >= 4 ? 'expr' : 'word', form, py: provPy || guessPy, gloss: provGloss || undefined, provisional: true, added: now, updated: now, k };
    it.priority = priority; it.collections = colls; it.notes = note || undefined; it.uncertainty = doubt || undefined;
    let enc: Encounter | undefined;
    if (src.sentence || src.url || src.title || src.sourceType) {
      enc = { id: uid(), itemKeys: [it.key], created: now, ...src };
      it.encounters = [enc.id];
    }
    update((p) => {
      // provisional items with the same form are merged too
      const existingProv = Object.values(p.items).find((x) => x.provisional && x.form === it.form);
      if (existingProv && it.provisional) it = { ...it, key: existingProv.key };
      return { ...p, items: { ...p.items, [it.key]: mergeItem(p, it) }, encounters: enc ? { ...p.encounters, [enc.id]: enc } : p.encounters };
    });
    setSaved(form); setText(''); setNote(''); setDoubt(''); setSrc({}); setPick(''); setProvPy(''); setProvGloss('');
  };

  return (
    <div className="qa-one">
      <label>{L('Palavra, expressão ou caractere', 'Word, expression or character')}
        <input autoFocus className="han big-input" value={text} onChange={(e) => { setText(e.target.value); setSaved(''); }} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(); }} placeholder="内卷 · 环境 · 之所以" />
      </label>
      {form && (
        entries.length ? (
          <fieldset className="senses">
            <legend>{entries.length > 1 ? L('Qual leitura/sentido?', 'Which reading/sense?') : L('Encontrado no léxico', 'Found in the lexicon')}</legend>
            {entries.map((w) => (
              <label key={w.id} className="radio-card">
                <input type="radio" name="sense" checked={chosen?.id === w.id} onChange={() => setPick(w.id)} />
                <span><span className="py">{w.py}</span> {Object.entries(w.m).map(([c, l]) => <span key={c} className="lv">{CUR_SHORT[c as CurriculumId]}·{c !== 'hsk2' && l === 7 ? '7–9' : l}</span>)}</span>
                <span className="small">{w.en}</span>
              </label>
            ))}
            {progress.items[wordKey(chosen?.id || '')] && <p className="small warn">{L('Já está no seu 词库 — os dados serão mesclados, sem duplicar.', 'Already in your 词库 — data will be merged, not duplicated.')}</p>}
          </fieldset>
        ) : single ? (
          <p className="small">{L('Caractere da biblioteca: ', 'Library character: ')}<b className="py">{lx.byChar.get(form)!.py.join(', ')}</b> — {lx.byChar.get(form)![lang === 'pt' ? 'pt' : 'en'] || lx.byChar.get(form)!.en}</p>
        ) : [...form].some(isHan) ? (
          <div className="provisional">
            <p className="small">{L('Não está nas listas HSK nem no léxico: será criado como item provisório (não verificado). Corrija o pinyin se necessário.', 'Not in the HSK lists or lexicon: it will be a provisional (unverified) item. Fix the pinyin if needed.')}</p>
            <div className="grid-2">
              <label>Pinyin<input value={provPy} placeholder={guessPy} onChange={(e) => setProvPy(e.target.value)} /></label>
              <label>{L('Sentido (seu)', 'Meaning (yours)')}<input value={provGloss} onChange={(e) => setProvGloss(e.target.value)} /></label>
            </div>
            <CedictHint form={form} onUse={(py, g) => { setProvPy(py); setProvGloss(g); }} />
          </div>
        ) : null
      )}
      <fieldset>
        <legend>{L('O que eu já sei', 'What I already know')}</legend>
        <div className="chips">{PRESETS.map((p) => <button type="button" key={p.id} aria-pressed={preset === p.id} className={`chip ${preset === p.id ? 'on' : ''}`} onClick={() => setPreset(p.id)}><span className="han">{p.zh}</span> {p[lang]}</button>)}</div>
      </fieldset>
      <div className="grid-2">
        <label>{L('Prioridade', 'Priority')}<select value={priority} onChange={(e) => setPriority(Number(e.target.value))}><option value={0}>{L('baixa', 'low')}</option><option value={1}>{L('normal', 'normal')}</option><option value={2}>{L('alta', 'high')}</option><option value={3}>{L('urgente', 'urgent')}</option></select></label>
        <label>{L('Dúvida específica', 'Specific doubt')}<input value={doubt} onChange={(e) => setDoubt(e.target.value)} placeholder={L('ex.: diferença de 经历?', 'e.g. difference from 经历?')} /></label>
      </div>
      <div className="chips" aria-label={L('Coleções', 'Collections')}>{progress.collections.map((c) => <button type="button" key={c} aria-pressed={colls.includes(c)} className={`chip han ${colls.includes(c) ? 'on' : ''}`} onClick={() => setColls(colls.includes(c) ? colls.filter((x) => x !== c) : [...colls, c])}>{c}</button>)}</div>
      <label>{L('Nota', 'Note')}<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <SourceFields src={src} set={setSrc} />
      <div className="row gap-s end">
        {saved && <span role="status" className="ok-text">✓ {saved} {L('salvo', 'saved')}</span>}
        <button className="btn ghost" onClick={onDone}>{L('Fechar', 'Close')}</button>
        <button className="btn primary" disabled={!form || ![...form].some(isHan)} onClick={save}>{L('Salvar', 'Save')} <kbd>⌘↵</kbd></button>
      </div>
    </div>
  );
}

function CedictHint({ form, onUse }: { form: string; onUse: (py: string, gloss: string) => void }) {
  const { L } = useApp();
  const [hit, setHit] = useState<[string, string] | null | undefined>(undefined);
  return hit === undefined ? (
    <button className="btn ghost small" onClick={() => loadCedictLite().then((c) => setHit(c[form] || null))}>{L('Procurar no CC-CEDICT', 'Look up in CC-CEDICT')}</button>
  ) : hit ? (
    <p className="small">CC-CEDICT: <span className="py">{hit[0]}</span> — {hit[1]} <button className="btn ghost small" onClick={() => onUse(hit[0], hit[1])}>{L('usar', 'use')}</button></p>
  ) : <p className="small muted">{L('Não está no CC-CEDICT.', 'Not in CC-CEDICT.')}</p>;
}

interface Row { form: string; status: 'new' | 'exists' | 'dup' | 'ambiguous' | 'provisional' | 'invalid'; entries: WordEntry[] }

function analyse(forms: string[], p: Progress, lx: ReturnType<typeof useApp>['lx']): Row[] {
  const seen = new Set<string>();
  return forms.map((form) => {
    if (![...form].some(isHan)) return { form, status: 'invalid', entries: [] };
    if (seen.has(form)) return { form, status: 'dup', entries: [] };
    seen.add(form);
    const entries = lx.wordsByForm.get(form) || [];
    if (entries.some((w) => p.items[wordKey(w.id)]) || Object.values(p.items).some((i) => i.provisional && i.form === form)) return { form, status: 'exists', entries };
    if (entries.length > 1) return { form, status: 'ambiguous', entries };
    if (entries.length === 1) return { form, status: 'new', entries };
    return { form, status: 'provisional', entries };
  });
}

function commitRows(rows: Row[], presetK: PersonalItem['k'], coll: string, enc: Partial<Encounter> | null, sentenceOf?: (form: string) => string | undefined) {
  return (p: Progress): Progress => {
    const now = Date.now();
    const items = { ...p.items };
    const encounters = { ...p.encounters };
    for (const r of rows) {
      if (r.status === 'invalid' || r.status === 'dup') continue;
      let it: PersonalItem = r.entries.length
        ? { ...itemForWord(r.entries[0], now), k: presetK }
        : { key: 'x:' + uid(), kind: 'word', form: r.form, provisional: true, added: now, updated: now, k: presetK };
      if (coll) it.collections = [coll];
      const sentence = sentenceOf?.(r.form);
      if (enc || sentence) {
        const e: Encounter = { id: uid(), itemKeys: [it.key], created: now, ...(enc || {}), sentence: sentence || enc?.sentence };
        encounters[e.id] = e;
        it.encounters = [e.id];
      }
      const prov = Object.values(items).find((x) => x.provisional && x.form === it.form);
      if (prov && it.provisional) it = { ...it, key: prov.key };
      items[it.key] = mergeItem({ ...p, items }, it);
    }
    return { ...p, items, encounters };
  };
}

const STATUS_LABEL = (L: (a: string, b: string) => string): Record<Row['status'], string> => ({
  new: L('novo no 词库', 'new to 词库'), exists: L('já está — será mesclado', 'exists — will merge'), dup: L('repetido na lista', 'repeated in list'),
  ambiguous: L('várias leituras — usa a 1ª; ajuste depois', 'several readings — uses the 1st; adjust later'), provisional: L('fora do léxico — provisório', 'not in lexicon — provisional'), invalid: L('sem caracteres chineses', 'no Chinese characters'),
});

function Batch({ onDone }: { onDone: () => void }) {
  const { lx, progress, update, L, lang } = useApp();
  const [raw, setRaw] = useState('');
  const [preset, setPreset] = useState('understand');
  const [coll, setColl] = useState('');
  const [done, setDone] = useState('');
  const forms = raw.split(/[\n,，、;；\t]+/).map((x) => x.trim().split(/\s+/)[0]).filter(Boolean);
  const rows = useMemo(() => analyse(forms, progress, lx), [raw, progress]);
  const loadFile = async (f: File) => {
    const t = await f.text();
    if (f.name.endsWith('.json')) {
      try { const j = JSON.parse(t); setRaw((Array.isArray(j) ? j : j.words || []).map((x: any) => (typeof x === 'string' ? x : x.word || x.s || x.simplified)).join('\n')); return; } catch { /* fall through */ }
    }
    setRaw(t);
  };
  return (
    <div>
      <label>{L('Uma palavra por linha (ou separadas por vírgula). Também aceita TXT, CSV (1ª coluna) e JSON.', 'One word per line (or comma-separated). TXT, CSV (1st column) and JSON accepted.')}<textarea rows={6} className="han" value={raw} onChange={(e) => { setRaw(e.target.value); setDone(''); }} /></label>
      <input type="file" accept=".txt,.csv,.tsv,.json" onChange={(e) => e.target.files?.[0] && loadFile(e.target.files[0])} />
      <div className="chips">{PRESETS.map((p) => <button key={p.id} className={`chip ${preset === p.id ? 'on' : ''}`} onClick={() => setPreset(p.id)}>{p[lang]}</button>)}</div>
      <label>{L('Coleção', 'Collection')}<select value={coll} onChange={(e) => setColl(e.target.value)}><option value="">—</option>{progress.collections.map((c) => <option key={c}>{c}</option>)}</select></label>
      {rows.length > 0 && (
        <>
          <h3>{L('Pré-visualização', 'Preview')}</h3>
          <p className="small">{Object.entries(STATUS_LABEL(L)).map(([k, v]) => { const n = rows.filter((r) => r.status === k).length; return n ? <span key={k} className={`pill st-${k}`}>{v}: {n} </span> : null; })}</p>
          <table className="mini"><tbody>{rows.slice(0, 200).map((r, i) => <tr key={i}><td className="han">{r.form}</td><td className="py small">{r.entries.map((e) => e.py).join(' / ')}</td><td className={`small st-${r.status}`}>{STATUS_LABEL(L)[r.status]}</td></tr>)}</tbody></table>
        </>
      )}
      <div className="row gap-s end">
        {done && <span role="status" className="ok-text">{done}</span>}
        <button className="btn primary" disabled={!rows.some((r) => r.status !== 'invalid' && r.status !== 'dup')} onClick={() => {
          const n = rows.filter((r) => r.status !== 'invalid' && r.status !== 'dup').length;
          update(commitRows(rows, PRESETS.find((p) => p.id === preset)!.k, coll, null));
          setDone(L(`${n} itens gravados.`, `${n} items saved.`)); setRaw('');
        }}>{L('Confirmar importação', 'Confirm import')}</button>
        <button className="btn ghost" onClick={onDone}>{L('Fechar', 'Close')}</button>
      </div>
    </div>
  );
}

function TextCapture({ onDone, initial }: { onDone: () => void; initial?: string }) {
  const { lx, progress, update, L, lang } = useApp();
  const [raw, setRaw] = useState(initial || '');
  const [tokens, setTokens] = useState<string[] | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [src, setSrc] = useState<Partial<Encounter>>({});
  const [done, setDone] = useState('');
  const analyseText = async () => {
    const ced = await loadCedictLite();
    setTokens(segment(raw, lx, ced));
  };
  const words = useMemo(() => [...new Set((tokens || []).filter((t) => [...t].some(isHan)))], [tokens]);
  const sentences = useMemo(() => raw.split(/(?<=[。！？!?\n])/).map((s) => s.trim()).filter(Boolean), [raw]);
  const stateOf = (w: string) => {
    const e = lx.wordsByForm.get(w)?.[0];
    const it = e ? progress.items[wordKey(e.id)] : Object.values(progress.items).find((i) => i.form === w);
    if (it) return { label: KSTATES[Math.max(0, ...Object.values(it.k).map((x) => x ?? 0))][lang], cls: 'known' };
    if (!e) return { label: L('fora das listas', 'not in lists'), cls: 'extra' };
    return { label: L('não avaliado', 'unassessed'), cls: 'unassessed' };
  };
  return (
    <div>
      {!tokens ? (
        <>
          <label>{L('Cole um post, comentário, legenda ou conversa', 'Paste a post, comment, subtitle or conversation')}<textarea rows={8} className="han" value={raw} onChange={(e) => setRaw(e.target.value)} /></label>
          <SourceFields src={src} set={setSrc} />
          <button className="btn primary" disabled={![...raw].some(isHan)} onClick={analyseText}>{L('Analisar', 'Analyse')}</button>
        </>
      ) : (
        <>
          <p className="small muted">{L('Toque nas palavras que quer guardar. “Não avaliado” não significa desconhecido. A segmentação é automática e pode errar.', 'Tap the words you want to keep. “Unassessed” does not mean unknown. Segmentation is automatic and may err.')}</p>
          <div className="capture-text han">
            {tokens.map((t, i) => [...t].some(isHan)
              ? <button key={i} className={`cap-tok ${stateOf(t).cls} ${sel.has(t) ? 'on' : ''}`} title={stateOf(t).label} onClick={() => setSel((s) => { const n = new Set(s); n.has(t) ? n.delete(t) : n.add(t); return n; })}>{t}</button>
              : <span key={i}>{t}</span>)}
          </div>
          <p className="small"><span className="legend-cap known">{L('no seu 词库', 'in your 词库')}</span> <span className="legend-cap unassessed">{L('HSK, não avaliado', 'HSK, unassessed')}</span> <span className="legend-cap extra">{L('fora das listas', 'not in lists')}</span></p>
          {sel.size > 0 && <p className="han">{L('Selecionadas: ', 'Selected: ')}{[...sel].join('、')}</p>}
          <div className="row gap-s end">
            {done && <span role="status" className="ok-text">{done}</span>}
            <button className="btn ghost" onClick={() => setTokens(null)}>{L('Editar texto', 'Edit text')}</button>
            <button className="btn primary" disabled={!sel.size} onClick={() => {
              const rows = analyse([...sel], progress, lx);
              update(commitRows(rows, PRESETS[1].k, '原生内容', { ...src }, (f) => sentences.find((s) => s.includes(f))));
              setDone(L(`${sel.size} palavras salvas com a frase original.`, `${sel.size} words saved with their original sentence.`)); setSel(new Set());
            }}>{L('Salvar selecionadas', 'Save selected')}</button>
            <button className="btn ghost" onClick={onDone}>{L('Fechar', 'Close')}</button>
          </div>
          {void words}
        </>
      )}
    </div>
  );
}

export { PRESETS, COMPETENCIES };
