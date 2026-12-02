// Laboratories built on the personal knowledge layer:
//   词语辨析 (usage comparison), 中文疑问本 (question notebook), 语法 (grammar KB), 例句库 (sentence bank).
// Source-derived evidence (dictionaries, attested sentences) is shown apart from the learner's own explanations.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { ChoiceHotkeys } from '../components/hotkeys';
import { CUR_LONG, CUR_SHORT } from '../data/curriculum';
import type { CurriculumId } from '../data/types';
import { CharLink, Empty, go, href, PageHead, SpeakButton, Tabs } from '../components/ui';
import { isHan } from '../data/store';
import { QUESTION_STATUS, QUESTION_TYPES, uid, wordKey, type Comparison, type GrammarPoint, type PersonalItem, type Question, type QuestionStatus } from '../progress/knowledge';
import { applyVocabAttempt } from '../pedagogy/vocab';
import { itemForWord, mergeItem } from './QuickAdd';
import { PhotoCapture, AnnotatedImage } from './Photos';
import { loadRestricted, type RestrictedPackage } from '../progress/db';
import type { Progress } from '../progress/model';

// Word groups suggested by the learner's brief. Only the grouping is suggested: no explanation is
// pre-written — evidence comes from dictionaries and attested sentences, explanations from the learner.
export const SUGGESTED_GROUPS = [
  '了解 理解 明白 知道 认识', '经验 经历 体验 见识', '适应 适合 合适', '影响 作用 效果 后果', '表示 表达 表现 体现',
  '关注 注意 重视 在意', '毕竟 究竟 到底 终究', '难免 不免 未免', '反而 相反 反倒', '发展 开发 发育', '以免 免得 省得', '必须 必需 必要',
];

// ---------- attested contexts ----------
export interface Ctx { zh: string; tr?: string; src: string }
export function attestedContexts(lx: ReturnType<typeof useApp>['lx'], p: Progress, w: string): Ctx[] {
  const out: Ctx[] = [];
  for (const s of lx.sentences) if (s.zh.includes(w)) out.push({ zh: s.zh, tr: s.pt, src: 'Bǐyì 例句' });
  for (const t of [...lx.texts, ...p.userTexts]) for (const s of t.sentences) if (s.zh.includes(w)) out.push({ zh: s.zh, tr: s.pt, src: t.title });
  for (const e of Object.values(p.encounters)) if (e.sentence?.includes(w)) out.push({ zh: e.sentence, src: [e.sourceType, e.title].filter(Boolean).join(' · ') || 'encontro' });
  for (const s of Object.values(p.sentences)) if (s.zh.includes(w)) out.push({ zh: s.zh, tr: s.tr, src: s.source || 'meu 例句' });
  return out;
}

/** Key-word-in-context neighbours: what immediately precedes/follows the word in attested sentences. */
function neighbours(ctxs: Ctx[], w: string) {
  const before = new Map<string, number>(), after = new Map<string, number>();
  for (const c of ctxs) {
    let i = c.zh.indexOf(w);
    while (i >= 0) {
      const b = c.zh.slice(Math.max(0, i - 2), i).replace(/[^\p{Script=Han}]/gu, '');
      const a = c.zh.slice(i + w.length, i + w.length + 2).replace(/[^\p{Script=Han}]/gu, '');
      if (b) before.set(b, (before.get(b) || 0) + 1);
      if (a) after.set(a, (after.get(a) || 0) + 1);
      i = c.zh.indexOf(w, i + 1);
    }
  }
  const top = (m: Map<string, number>) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, 6);
  return { before: top(before), after: top(after) };
}

export default function Labs({ section, id, extra }: { section: string; id?: string; extra?: string }) {
  if (section === 'questions') return <Questions id={id} newFor={id === 'new' ? extra : undefined} />;
  if (section === 'grammar') return <Grammar />;
  if (section === 'sentences') return <SentenceBank />;
  return <Compare id={id} />;
}

// ================= 词语辨析 =================

function Compare({ id }: { id?: string }) {
  const { progress, update, L } = useApp();
  const [words, setWords] = useState('');
  const groups = Object.values(progress.comparisons).sort((a, b) => b.updated - a.updated);
  const create = (ws: string[]) => {
    const forms = [...new Set(ws.map((w) => w.trim()).filter((w) => [...w].some(isHan)))];
    if (forms.length < 2) return;
    const existing = groups.find((g) => g.words.join() === forms.join());
    if (existing) { go('labs/compare/' + existing.id); return; }
    const c: Comparison = { id: uid(), words: forms, created: Date.now(), updated: Date.now() };
    update((p) => ({ ...p, comparisons: { ...p.comparisons, [c.id]: c } }));
    go('labs/compare/' + c.id);
  };
  if (id && progress.comparisons[id]) return <CompareView c={progress.comparisons[id]} />;
  return (
    <>
      <PageHead zh="词语辨析" sub={L('Laboratório de uso e diferenças entre palavras próximas', 'Usage and near-synonym laboratory')} />
      <div className="panel">
        <label>{L('Palavras para comparar (separe por espaço ou vírgula)', 'Words to compare (space or comma separated)')}
          <input className="han big-input" value={words} onChange={(e) => setWords(e.target.value)} placeholder="经验 经历 体验" onKeyDown={(e) => e.key === 'Enter' && create(words.split(/[\s,，、]+/))} />
        </label>
        <button className="btn primary" onClick={() => create(words.split(/[\s,，、]+/))}>{L('Criar comparação', 'Create comparison')}</button>
        <p className="small muted">{L('Sugestões:', 'Suggestions:')} {SUGGESTED_GROUPS.map((g) => <button key={g} className="chip han" onClick={() => create(g.split(' '))}>{g.replace(/ /g, '/')}</button>)}</p>
      </div>
      <h2>{L('Suas comparações', 'Your comparisons')}</h2>
      {!groups.length ? <Empty>{L('Nenhuma ainda.', 'None yet.')}</Empty> : (
        <ul className="plain-list">{groups.map((g) => <li key={g.id}><a className="han big-link" href={href('labs/compare/' + g.id)}>{g.words.join(' / ')}</a> <span className="small muted">{g.distinctions ? L('com explicação', 'with explanation') : L('sem explicação ainda', 'no explanation yet')} · {(g.examples || []).length} {L('exemplos', 'examples')}</span></li>)}</ul>
      )}
    </>
  );
}

let pkgCache: RestrictedPackage | null | undefined;

function CompareView({ c }: { c: Comparison }) {
  const { lx, progress, update, L, lang } = useApp();
  const [tab, setTab] = useState<'evidence' | 'notes' | 'practice'>('evidence');
  const [pkg, setPkg] = useState(pkgCache);
  if (pkg === undefined) loadRestricted().then((p) => { pkgCache = p || null; setPkg(pkgCache); });
  const set = (patch: Partial<Comparison>) => update((p) => ({ ...p, comparisons: { ...p.comparisons, [c.id]: { ...p.comparisons[c.id], ...patch, updated: Date.now() } } }));
  const shared = [...new Set(c.words.flatMap((w) => [...w]))].filter((ch) => c.words.every((w) => w.includes(ch)));
  const addAll = (collection: string, comp: 'usage' | 'write') => update((p) => {
    const items = { ...p.items };
    const now = Date.now();
    for (const w of c.words) {
      const e = lx.wordsByForm.get(w)?.[0];
      const it: PersonalItem = e ? { ...itemForWord(e, now), collections: [collection], priority: 2 } : { key: 'x:' + uid(), kind: 'word', form: w, provisional: true, added: now, updated: now, k: {}, collections: [collection], priority: 2 };
      const merged = mergeItem({ ...p, items }, it);
      // schedule the requested competency for today
      merged.srs = { ...(merged.srs || {}), [comp]: merged.srs?.[comp] || { due: now, ivl: 0, ease: 2.5, reps: 0, lapses: 0, last: 0 } };
      items[merged.key] = merged;
    }
    return { ...p, items };
  });
  return (
    <>
      <PageHead zh={c.words.join(' / ')} sub={L('词语辨析', 'Word comparison')}>
        <a className="btn ghost" href={href('labs/compare')}>← {L('Comparações', 'Comparisons')}</a>
      </PageHead>
      <Tabs value={tab} onChange={setTab} options={[{ id: 'evidence', label: L('Evidências', 'Evidence') }, { id: 'notes', label: L('Minha explicação', 'My explanation') }, { id: 'practice', label: L('Praticar', 'Practise') }]} />
      {tab === 'evidence' && (
        <>
          {shared.length > 0 && <p className="small">{L('Caracteres em comum: ', 'Shared characters: ')}{shared.map((ch) => <CharLink key={ch} c={ch} />)}</p>}
          <div className="cmp-cols" style={{ gridTemplateColumns: `repeat(${Math.min(c.words.length, 4)}, minmax(0, 1fr))` }}>
            {c.words.map((w) => {
              const entries = lx.wordsByForm.get(w) || [];
              const ctx = attestedContexts(lx, progress, w);
              const nb = neighbours(ctx, w);
              const pt = pkg ? pkg.entries.filter((e) => e.dir === 'zh-pt' && e.zh === w) : [];
              const ox = pkg ? pkg.entries.filter((e) => e.dir === 'zh-en' && e.zh === w) : [];
              const it = entries[0] ? progress.items[wordKey(entries[0].id)] : undefined;
              return (
                <article key={w} className="cmp-col">
                  <h3 className="han">{[...w].map((ch, i) => <CharLink key={i} c={ch} className={shared.includes(ch) ? 'muted' : 'accent'} />)} <SpeakButton text={w} /></h3>
                  {entries.map((e) => <p key={e.id} className="small"><span className="py">{e.py}</span> {e.pos && <span className="lv">{e.pos}</span>} {Object.entries(e.m).map(([k, l]) => <span key={k} className="lv">{CUR_SHORT[k as CurriculumId]}·{k !== 'hsk2' && l === 7 ? '7–9' : l}</span>)}</p>)}
                  {entries.map((e) => <p key={'en' + e.id} className="small"><b>CC-CEDICT:</b> {e.en}</p>)}
                  {pt.map((e) => <p key={e.id} className="small"><b>W&D p.{e.page}:</b> {e.pt}</p>)}
                  {ox.map((e) => <details key={e.id} className="small"><summary><b>Oxford p.{e.page}</b> ({L('OCR, colocações e exemplos', 'OCR, collocations and examples')})</summary><p className="han ocr-text">{e.en}</p></details>)}
                  {!entries.length && <p className="small warn">{L('Fora do léxico', 'Not in the lexicon')}</p>}
                  {it && <p className="small muted">{L('No seu 词库', 'In your 词库')}</p>}
                  <h4>{L('Vizinhos nos exemplos', 'Neighbours in examples')}</h4>
                  <p className="small han">{nb.before.map(([x, n]) => `${x}＿(${n})`).join(' ')} {nb.after.length > 0 && '· '}{nb.after.map(([x, n]) => `＿${x}(${n})`).join(' ')}{!nb.before.length && !nb.after.length && <span className="muted">—</span>}</p>
                  <h4>{L('Contextos atestados', 'Attested contexts')} ({ctx.length})</h4>
                  <ul className="kwic">{ctx.slice(0, 6).map((x, i) => {
                    const k = x.zh.indexOf(w);
                    return <li key={i} className="han"><span>{x.zh.slice(Math.max(0, k - 12), k)}</span><b>{w}</b><span>{x.zh.slice(k + w.length, k + w.length + 12)}</span><small className="muted"> — {x.src}</small></li>;
                  })}</ul>
                  {!ctx.length && <p className="small muted">{L('Nenhum exemplo nas fontes. Adicione exemplos reais em “Minha explicação”.', 'No examples in the sources. Add real examples under “My explanation”.')}</p>}
                </article>
              );
            })}
          </div>
          <p className="muted small">{L('“Vizinhos” mostram só o que aparece nos exemplos disponíveis (amostra pequena), não frequência em corpus.', '“Neighbours” only reflect the available examples (small sample), not corpus frequency.')}</p>
        </>
      )}
      {tab === 'notes' && <CompareNotes c={c} set={set} />}
      {tab === 'practice' && (
        <>
          <ContextChoice c={c} />
          <div className="panel">
            <h3>{L('Levar para a revisão', 'Send to review')}</h3>
            <div className="row gap-s wrap">
              <button className="btn" onClick={() => { addAll('易混淆', 'usage'); alert(L('Palavras no 词库 com revisão de uso agendada para hoje.', 'Words added to 词库 with a usage review due today.')); }}>{L('Agendar uso em contexto', 'Schedule usage in context')}</button>
              <button className="btn" onClick={() => { addAll('还不会写', 'write'); alert(L('Palavras no 词库 com revisão de escrita à mão agendada para hoje.', 'Words added to 词库 with a handwriting review due today.')); }}>{L('Agendar escrita à mão', 'Schedule handwriting')}</button>
            </div>
          </div>
        </>
      )}
      {void lang}
    </>
  );
}

function CompareNotes({ c, set }: { c: Comparison; set: (p: Partial<Comparison>) => void }) {
  const { L } = useApp();
  const [ex, setEx] = useState({ zh: '', word: c.words[0], ok: [] as string[], note: '' });
  return (
    <div className="panel">
      <p className="small muted">{L('Escreva com suas palavras ou cole uma explicação de fonte confiável (indique a fonte). Sobreposições de uso são normais — registre-as em vez de forçar regras rígidas.', 'Write in your own words or paste an explanation from a reliable source (cite it). Overlapping usage is normal — record it instead of forcing rigid rules.')}</p>
      <label>{L('Sentido em comum', 'Shared meaning')}<textarea rows={2} defaultValue={c.shared} onBlur={(e) => set({ shared: e.target.value })} /></label>
      <label>{L('Diferenças centrais (gramática, registro, nuance, colocações)', 'Core differences (grammar, register, nuance, collocations)')}<textarea rows={5} defaultValue={c.distinctions} onBlur={(e) => set({ distinctions: e.target.value })} /></label>
      <label>{L('Fonte da explicação', 'Source of the explanation')}<input defaultValue={c.source} placeholder={L('ex.: professor, 近义词辨析词典 p. 123, minha conclusão', 'e.g. teacher, dictionary p. 123, my own conclusion')} onBlur={(e) => set({ source: e.target.value })} /></label>
      <label>{L('Notas', 'Notes')}<textarea rows={2} defaultValue={c.notes} onBlur={(e) => set({ notes: e.target.value })} /></label>
      <h3>{L('Exemplos contrastivos', 'Contrastive examples')}</h3>
      <ul className="sentlist">{(c.examples || []).map((x, i) => <li key={i}><p className="han">{x.zh}</p><p className="small">→ <b className="han">{x.word}</b>{x.ok?.length ? <> · {L('também possível', 'also possible')}: <span className="han">{x.ok.join('、')}</span></> : ''} {x.note && `· ${x.note}`} <button className="btn ghost small" onClick={() => set({ examples: (c.examples || []).filter((_, j) => j !== i) })}>{L('apagar', 'delete')}</button></p></li>)}</ul>
      <div className="grid-2">
        <label>{L('Frase (contendo a palavra)', 'Sentence (containing the word)')}<input className="han" value={ex.zh} onChange={(e) => setEx({ ...ex, zh: e.target.value })} /></label>
        <label>{L('Palavra usada', 'Word used')}<select value={ex.word} onChange={(e) => setEx({ ...ex, word: e.target.value })}>{c.words.map((w) => <option key={w}>{w}</option>)}</select></label>
      </div>
      <div className="chips" aria-label={L('Também aceitáveis', 'Also acceptable')}>{c.words.filter((w) => w !== ex.word).map((w) => <button key={w} className={`chip han ${ex.ok.includes(w) ? 'on' : ''}`} aria-pressed={ex.ok.includes(w)} onClick={() => setEx({ ...ex, ok: ex.ok.includes(w) ? ex.ok.filter((x) => x !== w) : [...ex.ok, w] })}>{L('aceita também ', 'also accepts ')}{w}</button>)}</div>
      <label>{L('Nota (nuance, registro…)', 'Note (nuance, register…)')}<input value={ex.note} onChange={(e) => setEx({ ...ex, note: e.target.value })} /></label>
      <button className="btn" disabled={!ex.zh.includes(ex.word)} onClick={() => { set({ examples: [...(c.examples || []), { ...ex }] }); setEx({ zh: '', word: c.words[0], ok: [], note: '' }); }}>{L('Adicionar exemplo', 'Add example')}</button>
      {ex.zh && !ex.zh.includes(ex.word) && <p className="small warn">{L('A frase precisa conter a palavra escolhida.', 'The sentence must contain the chosen word.')}</p>}
    </div>
  );
}

/** Contextual selection over attested sentences. The original word is "right"; other words may also be
 *  acceptable — the learner can record that instead of the app pretending there is only one answer. */
function ContextChoice({ c }: { c: Comparison }) {
  const { lx, progress, update, L } = useApp();
  const pool = useMemo(() => {
    const out: { zh: string; word: string; ok: string[]; src: string; tr?: string }[] = [];
    for (const x of c.examples || []) out.push({ zh: x.zh, word: x.word, ok: x.ok || [], src: 'meu exemplo' });
    for (const w of c.words) for (const x of attestedContexts(lx, progress, w)) {
      const others = c.words.filter((o) => o !== w && x.zh.includes(o));
      if (!others.length && !out.some((o) => o.zh === x.zh)) out.push({ zh: x.zh, word: w, ok: [], src: x.src, tr: x.tr });
    }
    return out.sort(() => Math.random() - 0.5).slice(0, 12);
  }, [c.id]);
  const [k, setK] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  if (!pool.length) return <Empty>{L('Sem frases atestadas para estas palavras. Adicione exemplos em “Minha explicação”.', 'No attested sentences for these words. Add examples under “My explanation”.')}</Empty>;
  if (k >= pool.length) return <div className="panel"><p>{score}/{pool.length}</p><button className="btn" onClick={() => { setK(0); setScore(0); setPicked(null); }}>{L('Repetir', 'Again')}</button></div>;
  const it = pool[k];
  const ok = picked && (picked === it.word || it.ok.includes(picked));
  const choose = (w: string) => {
    if (picked) return;
    setPicked(w);
    const right = w === it.word || it.ok.includes(w);
    if (right) setScore(score + 1);
    // lexical-selection evidence on the item if it is in the personal library
    const e = lx.wordsByForm.get(it.word)?.[0];
    const key = e ? wordKey(e.id) : undefined;
    if (key && progress.items[key]) update((p) => ({ ...p, items: { ...p.items, [key]: applyVocabAttempt(p.items[key], { t: Date.now(), comp: 'usage', ex: 'choice', g: right ? 4 : 1, err: right ? undefined : 'lexical', chose: right ? undefined : w }) } }));
  };
  const parts = it.zh.split(it.word);
  return (
    <div className="panel diff-ex ctx-choice">
      <ChoiceHotkeys scope=".ctx-choice" />
      <p className="muted small">{L('Qual palavra o texto original usa? (Escolha antes de ver.)', 'Which word does the original text use? (Choose before seeing.)')} {k + 1}/{pool.length}</p>
      <p className="sentence han">{parts.map((p, i) => <span key={i}>{p}{i < parts.length - 1 && <span className="gap-word">{picked ? it.word : '＿＿'}</span>}</span>)}</p>
      {picked && it.tr && <p className="tr">{it.tr}</p>}
      <div className="choices wide-choices">{c.words.map((w) => <button key={w} className={`choice han ${picked ? (w === it.word ? 'right' : w === picked ? 'wrong' : '') : ''}`} onClick={() => choose(w)}>{w}</button>)}</div>
      {picked && (
        <div className="small">
          {ok ? <p className="ok-text">✓ {picked === it.word ? L('É a palavra do original.', 'That is the original word.') : L('Registrado como também aceitável.', 'Recorded as also acceptable.')}</p>
            : <p>{L(`O original usa ${it.word}. `, `The original uses ${it.word}. `)}{L('Se você acha que ', 'If you think ')}<b className="han">{picked}</b>{L(' também funciona aqui, pergunte/registre — não presuma que está errado:', ' also works here, ask/record it — don’t assume it is wrong:')}
              {' '}<a href={href('questions/new/' + encodeURIComponent('cmp:' + c.id))}>{L('registrar dúvida', 'record a question')}</a></p>}
          <p className="muted">{L('Fonte: ', 'Source: ')}{it.src}</p>
          <button className="btn primary" onClick={() => { setK(k + 1); setPicked(null); }}>{L('Próxima', 'Next')}</button>
        </div>
      )}
    </div>
  );
}

// ================= 中文疑问本 =================

function Questions({ id, newFor }: { id?: string; newFor?: string }) {
  const { progress, update, L, lang } = useApp();
  const [status, setStatus] = useState<QuestionStatus | ''>('');
  const qs = Object.values(progress.questions).filter((q) => !status || q.status === status).sort((a, b) => b.updated - a.updated);
  const create = (link?: string) => {
    const now = Date.now();
    const item = link && (link.startsWith('w:') || link.startsWith('x:')) ? progress.items[link] : undefined;
    const q: Question = { id: uid(), title: item ? `${item.form}：` : '', links: link ? [link] : [], status: 'open', created: now, updated: now, history: [{ t: now, status: 'open' }] };
    update((p) => ({ ...p, questions: { ...p.questions, [q.id]: q } }));
    go('questions/' + q.id);
  };
  // creation runs once per navigation (ref guard: StrictMode re-runs effects in development)
  const pendingNew = newFor !== undefined ? decodeURIComponent(newFor) : id === 'new' ? '' : null;
  const done = useRef(false);
  useEffect(() => {
    if (pendingNew === null || done.current) return;
    done.current = true;
    create(pendingNew || undefined);
  }, [pendingNew]);
  if (pendingNew !== null) return null;
  if (id && progress.questions[id]) return <QuestionEditor q={progress.questions[id]} />;
  return (
    <>
      <PageHead zh="中文疑问本" sub={L('Caderno de dúvidas sobre sentido, uso, gramática, registro, pronúncia…', 'Notebook of questions on meaning, usage, grammar, register, pronunciation…')}>
        <button className="btn primary" onClick={() => create()}>{L('Nova dúvida', 'New question')}</button>
      </PageHead>
      <div className="chips">
        <button className={`chip ${status === '' ? 'on' : ''}`} onClick={() => setStatus('')}>{L('todas', 'all')}</button>
        {(Object.keys(QUESTION_STATUS) as QuestionStatus[]).map((s) => <button key={s} className={`chip ${status === s ? 'on' : ''}`} onClick={() => setStatus(s)}><span className="han">{QUESTION_STATUS[s].zh}</span> {Object.values(progress.questions).filter((q) => q.status === s).length}</button>)}
      </div>
      {!qs.length ? <Empty>{L('Nenhuma dúvida registrada.', 'No questions recorded.')}</Empty> : (
        <ul className="plain-list">{qs.map((q) => <li key={q.id}><a href={href('questions/' + q.id)} className="han">{q.title || L('(sem título)', '(untitled)')}</a> <span className={`lv q-${q.status}`}>{QUESTION_STATUS[q.status][lang]}</span> {q.type && <span className="lv han">{q.type}</span>} <span className="small muted">{new Date(q.updated).toLocaleDateString()}</span></li>)}</ul>
      )}
    </>
  );
}

function linkLabel(p: Progress, k: string) {
  if (k.startsWith('c:')) return k.slice(2);
  if (k.startsWith('cmp:')) return p.comparisons[k.slice(4)]?.words.join('/') || k;
  if (k.startsWith('g:')) return p.grammar[k.slice(2)]?.pattern || k;
  return p.items[k]?.form || k.slice(2).split('|')[0];
}
function linkHref(k: string) {
  if (k.startsWith('c:')) return href('char/' + k.slice(2));
  if (k.startsWith('cmp:')) return href('labs/compare/' + k.slice(4));
  if (k.startsWith('g:')) return href('grammar');
  return href('dictionary/' + k.slice(2).split('|')[0]);
}

function QuestionEditor({ q }: { q: Question }) {
  const { lx, progress, update, L, lang } = useApp();
  const [link, setLink] = useState('');
  const set = (patch: Partial<Question>) => update((p) => {
    const cur = p.questions[q.id];
    const history = patch.status && patch.status !== cur.status ? [...(cur.history || []), { t: Date.now(), status: patch.status }] : cur.history;
    return { ...p, questions: { ...p.questions, [q.id]: { ...cur, ...patch, history, updated: Date.now() } } };
  });
  const addLink = () => {
    const f = link.trim();
    if (!f) return;
    const e = lx.wordsByForm.get(f)?.[0];
    const key = e ? wordKey(e.id) : [...f].length === 1 && lx.byChar.has(f) ? 'c:' + f : Object.values(progress.items).find((i) => i.form === f)?.key;
    if (!key) { alert(L('Não encontrado no léxico nem no 词库. Adicione primeiro pelo 快速添加.', 'Not found in the lexicon or 词库. Add it first via 快速添加.')); return; }
    set({ links: [...new Set([...q.links, key])] });
    setLink('');
  };
  const wordLinks = q.links.filter((k) => k.startsWith('w:') || k.startsWith('x:'));
  const makeComparison = () => {
    const forms = wordLinks.map((k) => linkLabel(progress, k));
    const c: Comparison = { id: uid(), words: forms, distinctions: q.explanation, source: q.explanationSource, created: Date.now(), updated: Date.now(), questionId: q.id };
    update((p) => ({ ...p, comparisons: { ...p.comparisons, [c.id]: c }, questions: { ...p.questions, [q.id]: { ...p.questions[q.id], links: [...q.links, 'cmp:' + c.id] } } }));
    go('labs/compare/' + c.id);
  };
  const schedule = (comp: 'usage' | 'write' | 'recall') => update((p) => {
    const items = { ...p.items };
    const now = Date.now();
    for (const k of wordLinks) {
      let it = items[k];
      if (!it && k.startsWith('w:')) { const w = lx.wordById.get(k.slice(2)); if (w) it = itemForWord(w, now); }
      if (!it) continue;
      items[k] = { ...it, srs: { ...(it.srs || {}), [comp]: it.srs?.[comp] ? { ...it.srs[comp]!, due: now } : { due: now, ivl: 0, ease: 2.5, reps: 0, lapses: 0, last: 0 } } };
    }
    return { ...p, items };
  });
  return (
    <>
      <PageHead zh="疑问" sub={L('Dúvida', 'Question')}><a className="btn ghost" href={href('questions')}>← 疑问本</a></PageHead>
      <div className="panel question-editor">
        <label>{L('Pergunta', 'Question')}<input className="han big-input" defaultValue={q.title} onBlur={(e) => set({ title: e.target.value })} placeholder={L('ex.: 经验 e 经历 — quando usar cada um?', 'e.g. 经验 vs 经历 — when to use each?')} /></label>
        <div className="grid-2">
          <label>{L('Tipo', 'Type')}<select value={q.type || ''} onChange={(e) => set({ type: e.target.value || undefined })}><option value="">—</option>{QUESTION_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label>{L('Estado', 'Status')}<select value={q.status} onChange={(e) => set({ status: e.target.value as QuestionStatus })}>{(Object.keys(QUESTION_STATUS) as QuestionStatus[]).map((s) => <option key={s} value={s}>{QUESTION_STATUS[s].zh} · {QUESTION_STATUS[s][lang]}</option>)}</select></label>
        </div>
        <label>{L('Frase onde surgiu a dúvida', 'Sentence where it came up')}<textarea rows={2} className="han" defaultValue={q.context} onBlur={(e) => set({ context: e.target.value })} /></label>
        <label>{L('Detalhes', 'Details')}<textarea rows={3} defaultValue={q.body} onBlur={(e) => set({ body: e.target.value })} /></label>
        <div>
          <span className="small">{L('Ligações: ', 'Links: ')}</span>{q.links.map((k) => <span key={k} className="chip han"><a href={linkHref(k)}>{linkLabel(progress, k)}</a> <button className="btn ghost small" aria-label={L('remover ligação', 'remove link')} onClick={() => set({ links: q.links.filter((x) => x !== k) })}>×</button></span>)}
          <span className="row gap-s"><input className="han" value={link} onChange={(e) => setLink(e.target.value)} placeholder={L('palavra ou caractere', 'word or character')} onKeyDown={(e) => e.key === 'Enter' && addLink()} /><button className="btn small" onClick={addLink}>{L('ligar', 'link')}</button></span>
        </div>
        <label>{L('Explicação / resposta', 'Explanation / answer')}<textarea rows={5} defaultValue={q.explanation} onBlur={(e) => set({ explanation: e.target.value })} /></label>
        <label>{L('De onde veio a explicação', 'Where the explanation came from')}<input defaultValue={q.explanationSource} placeholder={L('professor, dicionário (página), IA (pode errar), minha conclusão…', 'teacher, dictionary (page), AI (fallible), my own conclusion…')} onBlur={(e) => set({ explanationSource: e.target.value })} /></label>
        <label>{L('Notas pessoais', 'Personal notes')}<textarea rows={2} defaultValue={q.notes} onBlur={(e) => set({ notes: e.target.value })} /></label>
        {q.mediaId ? <AnnotatedImage id={q.mediaId} className="q-shot" /> : <PhotoCapture label={L('anexar captura de tela', 'attach screenshot')} onSaved={(m) => set({ mediaId: m })} />}
        <h3>{L('Transformar em prática', 'Turn into practice')}</h3>
        <div className="row gap-s wrap">
          <button className="btn" disabled={wordLinks.length < 2} onClick={makeComparison}>{L('Criar comparação 辨析', 'Create 辨析 comparison')}</button>
          <button className="btn" disabled={!wordLinks.length} onClick={() => { schedule('usage'); alert(L('Uso em contexto agendado para hoje.', 'Usage review scheduled for today.')); }}>{L('Agendar uso em contexto', 'Schedule usage')}</button>
          <button className="btn" disabled={!wordLinks.length} onClick={() => { schedule('recall'); alert(L('Recuperação ativa agendada para hoje.', 'Active recall scheduled for today.')); }}>{L('Agendar recuperação ativa', 'Schedule active recall')}</button>
          <button className="btn" disabled={!wordLinks.length} onClick={() => { schedule('write'); alert(L('Escrita à mão agendada para hoje.', 'Handwriting scheduled for today.')); }}>{L('Agendar escrita', 'Schedule writing')}</button>
        </div>
        {q.history && q.history.length > 1 && <p className="small muted">{q.history.map((h) => `${new Date(h.t).toLocaleDateString()}: ${QUESTION_STATUS[h.status][lang]}`).join(' → ')}</p>}
        <button className="btn danger small" onClick={() => { if (confirm(L('Apagar esta dúvida?', 'Delete this question?'))) { update((p) => { const { [q.id]: _, ...rest } = p.questions; return { ...p, questions: rest }; }); go('questions'); } }}>{L('Apagar', 'Delete')}</button>
      </div>
    </>
  );
}

// ================= 语法 =================

const SEED_GRAMMAR: Omit<GrammarPoint, 'id' | 'created' | 'updated'>[] = [
  { pattern: '之所以……是因为……', meaning: 'A razão pela qual … é que … (destaca a causa depois do efeito)', register: 'mais formal / escrito', examples: [{ zh: '他之所以迟到，是因为路上堵车了。', tr: 'O motivo de ele ter se atrasado é que o trânsito estava parado.' }], origin: 'zijian' },
  { pattern: '与其……不如……', meaning: 'Em vez de … é melhor … (compara duas opções e prefere a segunda)', register: 'neutro a formal', examples: [{ zh: '与其在家等消息，不如自己去问问。', tr: 'Em vez de esperar notícias em casa, é melhor ir perguntar você mesmo.' }], origin: 'zijian' },
  { pattern: '即使……也……', meaning: 'Mesmo que … ainda assim … (concessão hipotética)', register: 'neutro', examples: [{ zh: '即使明天下雨，我们也要出发。', tr: 'Mesmo que chova amanhã, vamos partir.' }], origin: 'zijian' },
  { pattern: '未必', meaning: 'Não necessariamente', register: 'neutro', examples: [{ zh: '贵的东西未必就好。', tr: 'O que é caro não é necessariamente bom.' }], origin: 'zijian' },
  { pattern: '难免', meaning: 'É difícil evitar que …; é natural/inevitável que … (algo indesejado)', register: 'neutro', examples: [{ zh: '第一次做这种工作，难免会出错。', tr: 'Fazendo esse trabalho pela primeira vez, é natural errar.' }], origin: 'zijian' },
  { pattern: '以免', meaning: 'Para evitar que … (introduz um resultado indesejado, na segunda oração)', register: 'mais escrito', examples: [{ zh: '出门前请检查一下门窗，以免发生意外。', tr: 'Antes de sair, verifique portas e janelas para evitar acidentes.' }], origin: 'zijian' },
  { pattern: '以至于', meaning: 'A ponto de … (resultado extremo de uma situação)', register: 'escrito', examples: [{ zh: '他太专心了，以至于没听见有人叫他。', tr: 'Ele estava tão concentrado que não ouviu alguém chamá-lo.' }], origin: 'zijian' },
];

function Grammar() {
  const { progress, update, L } = useApp();
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const list = Object.values(progress.grammar).filter((g) => !q || g.pattern.includes(q) || (g.meaning || '').includes(q)).sort((a, b) => a.pattern.localeCompare(b.pattern));
  const seed = () => update((p) => {
    const grammar = { ...p.grammar };
    for (const s of SEED_GRAMMAR) if (!Object.values(grammar).some((g) => g.pattern === s.pattern)) { const id = uid(); grammar[id] = { ...s, id, created: Date.now(), updated: Date.now() }; }
    return { ...p, grammar };
  });
  const add = () => { const id = uid(); update((p) => ({ ...p, grammar: { ...p.grammar, [id]: { id, pattern: '', examples: [], origin: 'user', created: Date.now(), updated: Date.now() } } })); setEditing(id); };
  const set = (id: string, patch: Partial<GrammarPoint>) => update((p) => ({ ...p, grammar: { ...p.grammar, [id]: { ...p.grammar[id], ...patch, updated: Date.now() } } }));
  return (
    <>
      <PageHead zh="语法" sub={L('Construções gramaticais', 'Grammar constructions')}>
        <button className="btn" onClick={seed}>{L('Adicionar construções iniciais', 'Add starter constructions')}</button>
        <button className="btn primary" onClick={add}>{L('Nova construção', 'New construction')}</button>
      </PageHead>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('buscar', 'search')} aria-label={L('buscar', 'search')} />
      {!list.length && <Empty>{L('Nenhuma construção ainda.', 'No constructions yet.')}</Empty>}
      {list.map((g) => (
        <article key={g.id} className="grammar-card">
          {editing === g.id ? (
            <div className="grid-2">
              <label>{L('Estrutura', 'Pattern')}<input className="han" defaultValue={g.pattern} onBlur={(e) => set(g.id, { pattern: e.target.value })} /></label>
              <label>{L('Registro', 'Register')}<input defaultValue={g.register} onBlur={(e) => set(g.id, { register: e.target.value })} /></label>
              <label className="wide">{L('Sentido', 'Meaning')}<textarea rows={2} defaultValue={g.meaning} onBlur={(e) => set(g.id, { meaning: e.target.value })} /></label>
              <label className="wide">{L('Restrições de uso', 'Usage restrictions')}<textarea rows={2} defaultValue={g.restrictions} onBlur={(e) => set(g.id, { restrictions: e.target.value })} /></label>
              <label className="wide">{L('Construções relacionadas', 'Related constructions')}<input className="han" defaultValue={g.related} onBlur={(e) => set(g.id, { related: e.target.value })} /></label>
              <label className="wide">{L('Exemplos (um por linha: frase | tradução)', 'Examples (one per line: sentence | translation)')}<textarea rows={3} className="han" defaultValue={g.examples.map((x) => [x.zh, x.tr].filter(Boolean).join(' | ')).join('\n')} onBlur={(e) => set(g.id, { examples: e.target.value.split('\n').filter(Boolean).map((l) => { const [zh, tr] = l.split('|').map((s) => s.trim()); return { zh, tr }; }) })} /></label>
              <label className="wide">{L('Notas', 'Notes')}<textarea rows={2} defaultValue={g.notes} onBlur={(e) => set(g.id, { notes: e.target.value })} /></label>
              <div className="row gap-s"><button className="btn primary small" onClick={() => setEditing(null)}>{L('Concluir', 'Done')}</button><button className="btn danger small" onClick={() => { if (confirm(L('Apagar?', 'Delete?'))) { update((p) => { const { [g.id]: _, ...rest } = p.grammar; return { ...p, grammar: rest }; }); setEditing(null); } }}>{L('Apagar', 'Delete')}</button></div>
            </div>
          ) : (
            <>
              <h3 className="han">{g.pattern || L('(sem estrutura)', '(no pattern)')} {g.origin === 'zijian' && <span className="lv" title={L('Texto redigido pelo Bǐyì, não verificado em fonte — revise.', 'Written by Bǐyì, not source-verified — review it.')}>{L('redigido pelo app', 'app-authored')}</span>}</h3>
              {g.meaning && <p>{g.meaning}</p>}
              {g.register && <p className="small muted">{L('Registro: ', 'Register: ')}{g.register}</p>}
              {g.restrictions && <p className="small">{g.restrictions}</p>}
              <ul className="sentlist">{g.examples.map((x, i) => <li key={i}><p className="han">{x.zh} <SpeakButton text={x.zh} /></p>{x.tr && <p className="small muted">{x.tr}</p>}</li>)}</ul>
              <button className="btn ghost small" onClick={() => setEditing(g.id)}>{L('editar', 'edit')}</button> <a className="btn ghost small" href={href('questions/new/' + encodeURIComponent('g:' + g.id))}>{L('registrar dúvida', 'record a question')}</a>
            </>
          )}
        </article>
      ))}
    </>
  );
}

// ================= 例句库 =================

function SentenceBank() {
  const { lx, progress, update, L } = useApp();
  const [q, setQ] = useState('');
  const [zh, setZh] = useState('');
  const [tr, setTr] = useState('');
  const [src, setSrc] = useState('');
  const all = useMemo(() => {
    const out: { id: string; zh: string; tr?: string; py?: string; src: string; own?: boolean }[] = [];
    for (const s of Object.values(progress.sentences)) out.push({ id: s.id, zh: s.zh, tr: s.tr, py: s.py, src: s.source || L('meu', 'mine'), own: true });
    for (const e of Object.values(progress.encounters)) if (e.sentence) out.push({ id: 'e' + e.id, zh: e.sentence, src: [e.sourceType, e.title].filter(Boolean).join(' · ') || L('encontro', 'encounter') });
    for (const s of lx.sentences) out.push({ id: s.id, zh: s.zh, tr: s.pt, py: s.py, src: 'Bǐyì' });
    for (const t of lx.texts) t.sentences.forEach((s, i) => out.push({ id: t.id + i, zh: s.zh, tr: s.pt, py: s.py, src: t.title }));
    return out;
  }, [lx, progress.sentences, progress.encounters]);
  const list = q ? all.filter((s) => s.zh.includes(q) || (s.tr || '').toLowerCase().includes(q.toLowerCase())) : all;
  return (
    <>
      <PageHead zh="例句库" sub={L(`Banco de frases · ${all.length} frases (autorais do app, textos, seus encontros e suas frases)`, `Sentence bank · ${all.length} sentences (app-authored, texts, your encounters and your own)`)} />
      <div className="panel">
        <h3>{L('Adicionar frase', 'Add sentence')}</h3>
        <label>{L('Frase em chinês', 'Chinese sentence')}<textarea rows={2} className="han" value={zh} onChange={(e) => setZh(e.target.value)} /></label>
        <div className="grid-2"><label>{L('Tradução (opcional)', 'Translation (optional)')}<input value={tr} onChange={(e) => setTr(e.target.value)} /></label><label>{L('Fonte', 'Source')}<input value={src} onChange={(e) => setSrc(e.target.value)} /></label></div>
        <button className="btn primary" disabled={![...zh].some(isHan)} onClick={() => { const id = uid(); update((p) => ({ ...p, sentences: { ...p.sentences, [id]: { id, zh: zh.trim(), tr: tr || undefined, source: src || undefined, links: [], created: Date.now() } } })); setZh(''); setTr(''); }}>{L('Salvar', 'Save')}</button>
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('buscar por palavra, caractere ou tradução', 'search by word, character or translation')} aria-label={L('buscar', 'search')} />
      <p className="small muted">{list.length} {L('frases', 'sentences')}</p>
      <ul className="sentlist">{list.slice(0, 200).map((s) => (
        <li key={s.id}>
          <p className="han">{q ? s.zh.split(q).map((part, i, arr) => <span key={i}>{part}{i < arr.length - 1 && <mark>{q}</mark>}</span>) : s.zh} <SpeakButton text={s.zh} /></p>
          {s.py && <p className="py small">{s.py}</p>}
          {s.tr && <p className="small muted">{s.tr}</p>}
          <p className="small muted">— {s.src} {s.own && <button className="btn ghost small" onClick={() => update((p) => { const { [s.id]: _, ...rest } = p.sentences; return { ...p, sentences: rest }; })}>{L('apagar', 'delete')}</button>}</p>
        </li>
      ))}</ul>
    </>
  );
}
