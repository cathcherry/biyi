// 易混字 — lab for visually similar characters.

import { Fragment, useMemo, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { ChoiceHotkeys } from '../components/hotkeys';
import { CharLink, Empty, href, PageHead, Tabs, useStartSession } from '../components/ui';
import { Glyph } from '../components/Glyph';
import { gloss } from '../data/store';
import type { SimilarGroup } from '../data/types';
import { buildCustomSession } from '../pedagogy/session';
import { Decomp } from './Session';

export default function Similar({ focus }: { focus?: string }) {
  const { lx, progress, L } = useApp();
  const start = useStartSession();
  const personal: SimilarGroup[] = useMemo(() => Object.entries(progress.confusions).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ chars: [...k], kind: 'personal', pt: `Você confundiu ${n}×`, en: `You confused these ${n}×` })), [progress.confusions]);
  const groups = [...personal, ...lx.similar];
  const initial = focus ? Math.max(0, groups.findIndex((g) => g.chars.includes(focus))) : 0;
  const [sel, setSel] = useState(initial);
  const g = groups[sel];
  return (
    <>
      <PageHead zh="易混字" sub={L('Laboratório de caracteres semelhantes', 'Similar-characters lab')}>
        {personal.length > 0 && <button className="btn primary" onClick={() => start(buildCustomSession(lx, progress, [...new Set(personal.flatMap((x) => x.chars))].slice(0, 40), 'confusions', '易混字 · ' + L('minhas confusões', 'my confusions')))}>{L('Treinar minhas confusões', 'Train my confusions')}</button>}
      </PageHead>
      <div className="similar-layout">
        <nav className="similar-nav">
          {personal.length > 0 && <h4>{L('Suas confusões', 'Your confusions')}</h4>}
          {groups.map((x, i) => (
            <Fragment key={i}>
              {i === personal.length && <h4>{L('Grupos', 'Groups')}</h4>}
              <button className={`simbtn han ${i === sel ? 'on' : ''} ${x.kind}`} onClick={() => setSel(i)}>{x.chars.join(' ')}</button>
            </Fragment>
          ))}
        </nav>
        <div>{g ? <GroupView key={sel} g={g} /> : <Empty>—</Empty>}</div>
      </div>
    </>
  );
}

type T = 'compare' | 'identify' | 'recall' | 'words';

function GroupView({ g }: { g: SimilarGroup }) {
  const { lx, progress, L, lang } = useApp();
  const start = useStartSession();
  const [tab, setTab] = useState<T>('compare');
  const chars = g.chars.filter((c) => lx.byChar.has(c) || lx.components[c]);
  // components shared by every character vs. distinctive components
  const compsOf = (c: string) => lx.byChar.get(c)?.comps || [];
  const shared = chars.length > 1 ? compsOf(chars[0]).filter((x) => chars.every((c) => compsOf(c).includes(x))) : [];
  const inLib = chars.filter((c) => lx.byChar.has(c));
  return (
    <div>
      {(g.pt || g.en) && <p className="lede">{lang === 'pt' ? g.pt || g.en : g.en || g.pt}</p>}
      <Tabs<T> value={tab} onChange={setTab} options={[
        { id: 'compare', label: <><span className="han">对比</span> {L('Comparar', 'Compare')}</> },
        { id: 'identify', label: <><span className="han">辨认</span> {L('Identificar', 'Identify')}</> },
        { id: 'recall', label: <><span className="han">默写</span> {L('Escrever', 'Write')}</> },
        { id: 'words', label: <><span className="han">用词</span> {L('Em palavras', 'In words')}</> },
      ]} />
      {tab === 'compare' && (
        <div className="sim-compare">
          {chars.map((c) => {
            const e = lx.byChar.get(c);
            const focus = e && shared.length ? e.comps.map((x, k) => (shared.includes(x) ? -1 : k)).filter((k) => k >= 0) : undefined;
            return (
              <div key={c} className="sim-col">
                <Glyph c={c} size={170} grid="mi" mode={focus ? 'components' : 'plain'} focus={focus} />
                <CharLink c={c} className="han big-link" />
                {e && <><p className="py">{e.py[0]} · {e.sc} {L('traços', 'strokes')}</p><p className="small">{gloss(e, lang)}</p><Decomp c={c} /></>}
              </div>
            );
          })}
          {shared.length > 0 && <p className="muted small wide">{L('Em destaque: os componentes que diferenciam; atenuado: o que é comum a todos', 'Highlighted: the distinguishing components; dimmed: what they share')} (<span className="han">{shared.join(' ')}</span>).</p>}
          {!shared.length && <p className="muted small wide">{L('Caracteres sem componente comum identificado: compare traço a traço na ordem dos traços.', 'No shared component identified: compare stroke by stroke.')}</p>}
        </div>
      )}
      {tab === 'identify' && <Identify chars={inLib} />}
      {tab === 'recall' && (
        <div className="panel">
          <p>{L('Cada caractere aparece em uma palavra ou frase; escreva-o no papel sem ver as opções.', 'Each character appears in a word or sentence; write it on paper without seeing the options.')}</p>
          <button className="btn primary" disabled={!inLib.length} onClick={() => start(buildCustomSession(lx, progress, inLib, 'similar', '易混字 ' + inLib.join('')))}>{L('Começar', 'Start')}</button>
          <button className="btn" disabled={!inLib.length} onClick={() => start(buildCustomSession(lx, progress, inLib, 'similar', '易混字 ' + inLib.join(''), 'sentence'))}>{L('Só frases', 'Sentences only')}</button>
        </div>
      )}
      {tab === 'words' && (
        <div className="grid-2">
          {inLib.map((c) => (
            <div key={c} className="panel">
              <h3 className="han">{c}</h3>
              <ul className="wordlist compact">{lx.byChar.get(c)!.w.slice(0, 10).map((i) => lx.words[i]).map((w) => <li key={w.s}><span className="han">{[...w.s].map((ch, k) => <span key={k} className={ch === c ? 'accent' : ''}>{ch}</span>)}</span> <span className="py">{w.py}</span> <span className="muted small">{w.en}</span></li>)}</ul>
            </div>
          ))}
        </div>
      )}
      <p className="muted small"><a href={href('errors')}>{L('Ver padrões no caderno de erros →', 'See patterns in the error notebook →')}</a></p>
    </div>
  );
}

function Identify({ chars }: { chars: string[] }) {
  const { lx, record, L } = useApp();
  const items = useMemo(() => chars.flatMap((c) => lx.byChar.get(c)!.w.slice(0, 3).map((i) => ({ c, w: lx.words[i] })).filter((x) => [...x.w.s].length > 1)).sort(() => Math.random() - 0.5).slice(0, 12), [chars]);
  const [k, setK] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  if (!items.length) return <Empty>{L('Sem palavras para este grupo.', 'No words for this group.')}</Empty>;
  if (k >= items.length) return <div className="panel"><p>{score}/{items.length}</p><button className="btn" onClick={() => { setK(0); setScore(0); }}>{L('Repetir', 'Again')}</button></div>;
  const it = items[k];
  return (
    <div className="panel diff-ex sim-ident">
      <ChoiceHotkeys scope=".sim-ident" />
      <div className="boxes han">{[...it.w.s].map((ch, i) => <span key={i} className={`box ${ch === it.c ? 'target' : ''}`}>{ch === it.c ? (picked ? ch : '') : ch}</span>)}</div>
      <p className="py">{it.w.py} · {it.w.en}</p>
      <div className="choices">
        {chars.map((c) => <button key={c} className={`choice han ${picked ? (c === it.c ? 'right' : c === picked ? 'wrong' : '') : ''}`} onClick={() => {
          if (picked) return;
          setPicked(c);
          if (c === it.c) setScore(score + 1); else record(it.c, { mode: 'identify', word: it.w.s }, ['confused'], { conf: c });
        }}>{c}</button>)}
      </div>
      {picked && <button className="btn primary" onClick={() => { setK(k + 1); setPicked(null); }}>{L('Próximo', 'Next')}</button>}
    </div>
  );
}
