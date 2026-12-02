// 声旁家族 — learning by phonetic families (形声字).

import { useMemo, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { ChoiceHotkeys } from '../components/hotkeys';
import { CharLink, Empty, href, LevelPicker, LevelTag, PageHead, SpeakButton, StageTag, Tabs, useStartSession } from '../components/ui';
import { Glyph, RoleLegend } from '../components/Glyph';
import { gloss, wordsOf } from '../data/store';
import type { Family, FamilyMember } from '../data/types';
import { buildCustomSession } from '../pedagogy/session';
import { stageOf } from '../pedagogy/srs';
import { Decomp } from './Session';

const REL: Record<FamilyMember['rel'], { pt: string; en: string }> = {
  head: { pt: 'componente-base', en: 'base component' },
  same: { pt: 'mesma pronúncia', en: 'same reading' },
  tone: { pt: 'mesma sílaba, outro tom', en: 'same syllable, other tone' },
  rhyme: { pt: 'rima semelhante', en: 'similar rhyme' },
  diff: { pt: 'pronúncia divergiu', en: 'reading diverged' },
};

export default function Families({ pho }: { pho?: string }) {
  const { lx, L, progress } = useApp();
  const [levels, setLevels] = useState<number[]>(useApp().progress.settings.levels);
  const [q, setQ] = useState('');
  const [min, setMin] = useState(3);
  const list = useMemo(() => lx.families.filter((f) => {
    const inLv = f.members.filter((m) => levels.includes(lx.byChar.get(m.c)!.lv));
    if (inLv.length < min) return false;
    if (q && !f.pho.includes(q) && !f.members.some((m) => m.c.includes(q)) && !f.py.some((p) => p.startsWith(q))) return false;
    return true;
  }), [lx, levels, q, min]);

  if (pho) {
    const f = lx.familyByPho.get(pho);
    if (!f) return <Empty>{L('Família não encontrada: ', 'Family not found: ')}<span className="han">{pho}</span></Empty>;
    return <FamilyDetail f={f} levels={levels} />;
  }
  return (
    <>
      <PageHead zh="声旁家族" sub={L(`Famílias fonéticas · ${lx.families.length} famílias derivadas de dados etimológicos (Make Me a Hanzi)`, `Phonetic families · ${lx.families.length} families from etymological data (Make Me a Hanzi)`)} />
      <p className="lede">{L(
        'Cerca de 80% dos caracteres são 形声字: um componente semântico indica o campo de sentido e um componente fonético dava a pronúncia quando o caractere foi criado. Como o chinês mudou ao longo de séculos, o fonético hoje é uma pista, não uma regra — por isso cada membro mostra se a leitura coincide, muda só o tom, mantém a rima ou divergiu.',
        'About 80% of characters are 形声字: a semantic component signals the field of meaning and a phonetic component gave the pronunciation when the character was created. Since Chinese has changed over centuries, the phonetic is now a clue, not a rule — so each member shows whether its reading matches, differs only in tone, keeps the rhyme, or has diverged.')}</p>
      <div className="toolbar">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Buscar: 青, qing, 请…', 'Search: 青, qing, 请…')} />
        <LevelPicker value={levels} onChange={setLevels} />
        <label className="inline">{L('mín. membros', 'min. members')} <select value={min} onChange={(e) => setMin(Number(e.target.value))}>{[2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></label>
      </div>
      <p className="muted small">{list.length} {L('famílias', 'families')}</p>
      <div className="family-list">
        {list.map((f) => {
          const mem = f.members.filter((m) => levels.includes(lx.byChar.get(m.c)!.lv));
          const learned = mem.filter((m) => stageOf(progress.chars[m.c]) >= 2).length;
          return (
            <a key={f.pho} className="family-card" href={href('families/' + f.pho)}>
              <span className="fam-head han">{f.pho}</span>
              <span className="fam-py">{f.py[0]}</span>
              <span className="fam-members han">{mem.map((m) => m.c).join(' ')}</span>
              <span className="muted small">{learned}/{mem.length} {L('em revisão', 'reviewing')}</span>
            </a>
          );
        })}
      </div>
    </>
  );
}

type FamTab = 'compare' | 'single' | 'diff' | 'dict' | 'rebuild' | 'confused';

function FamilyDetail({ f, levels }: { f: Family; levels: number[] }) {
  const { lx, progress, update, L, lang } = useApp();
  const start = useStartSession();
  const [tab, setTab] = useState<FamTab>('compare');
  const [i, setI] = useState(0);
  const members = f.members;
  const chars = members.map((m) => m.c);
  const prio = progress.settings.priorityFamilies.includes(f.pho);
  const confused = chars.filter((c) => (progress.chars[c]?.log || []).some((a) => a.e?.includes('confused') || a.e?.includes('swapRadical')) || Object.keys(progress.confusions).some((k) => k.includes(c)));
  void levels;

  return (
    <>
      <PageHead zh={`${f.pho} 家族`} sub={`${f.py.join(' · ')} — ${gloss(f, lang)}`}>
        <a className="btn ghost" href={href('families')}>← {L('Famílias', 'Families')}</a>
        <button className={`btn ${prio ? 'primary' : ''}`} onClick={() => update((p) => ({ ...p, settings: { ...p.settings, priorityFamilies: prio ? p.settings.priorityFamilies.filter((x) => x !== f.pho) : [...p.settings.priorityFamilies, f.pho] } }))}>
          {prio ? L('Família prioritária ✓', 'Priority family ✓') : L('Marcar como prioritária', 'Mark as priority')}
        </button>
      </PageHead>
      <Tabs<FamTab> value={tab} onChange={setTab} options={[
        { id: 'compare', label: <><span className="han">对比</span> {L('Comparar', 'Compare')}</> },
        { id: 'single', label: <><span className="han">单字</span> {L('Um a um', 'One by one')}</> },
        { id: 'diff', label: <><span className="han">辨析</span> {L('Diferenciar', 'Differentiate')}</> },
        { id: 'dict', label: <><span className="han">听写</span> {L('Ditado', 'Dictation')}</> },
        { id: 'rebuild', label: <><span className="han">重组</span> {L('Reconstruir', 'Rebuild')}</> },
        { id: 'confused', label: <><span className="han">混淆</span> {L('Confundidos', 'Confused')} ({confused.length})</> },
      ]} />

      {tab === 'compare' && (
        <>
          <RoleLegend L={L} />
          <div className="family-compare">
            {members.map((m) => <MemberCard key={m.c} m={m} />)}
          </div>
          {f.visual.length > 0 && (
            <div className="note">
              <p>{L(`Contêm ${f.pho} graficamente, mas os dados etimológicos não o registram como fonético nesses caracteres:`, `Contain ${f.pho} graphically, but the etymological data does not record it as their phonetic:`)}</p>
              <div className="charrow small">{f.visual.map((c) => <CharLink key={c} c={c} className="cell" />)}</div>
            </div>
          )}
        </>
      )}

      {tab === 'single' && (
        <div className="single-study">
          <div className="row gap-s">
            <button className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>←</button>
            <span className="muted">{i + 1}/{members.length}</span>
            <button className="btn" disabled={i >= members.length - 1} onClick={() => setI(i + 1)}>→</button>
          </div>
          <MemberCard m={members[i]} large />
          <Decomp c={members[i].c} />
          <ul className="wordlist">{wordsOf(lx, members[i].c).slice(0, 8).map((w) => <li key={w.s}><span className="han">{w.s}</span> <span className="py">{w.py}</span> <span className="muted">{w.en}</span></li>)}</ul>
        </div>
      )}

      {tab === 'diff' && <DiffExercise f={f} />}

      {tab === 'dict' && (
        <div className="panel">
          <p>{L('Ditado com palavras de cada membro da família. O áudio toca a palavra; escreva no papel e depois revele.', 'Dictation with words from each member. The audio plays the word; write on paper, then reveal.')}</p>
          <button className="btn primary" onClick={() => start(buildCustomSession(lx, progress, chars, 'family:' + f.pho, `${f.pho} 家族 · 听写`, 'dictation'))}>{L('Começar ditado', 'Start dictation')}</button>
          <p className="muted small"><a href={href('dictation')}>{L('Ditado em lote (vários itens seguidos) →', 'Batch dictation →')}</a></p>
        </div>
      )}

      {tab === 'rebuild' && (
        <div className="panel">
          <p>{L('Para cada caractere, o sistema mostra a palavra, a estrutura e o número de traços. Você escreve os componentes (o fonético compartilhado + o semântico correto) e depois o caractere.', 'For each character you see the word, structure and stroke count. Write the components (shared phonetic + correct semantic), then the character.')}</p>
          <button className="btn primary" onClick={() => start(buildCustomSession(lx, progress, chars, 'family:' + f.pho, `${f.pho} 家族 · 重组`, 'components'))}>{L('Começar reconstrução', 'Start rebuilding')}</button>
          <button className="btn" onClick={() => start(buildCustomSession(lx, progress, chars, 'family:' + f.pho, `${f.pho} 家族 · 回忆`))}>{L('Recuperação mista', 'Mixed recall')}</button>
        </div>
      )}

      {tab === 'confused' && (
        confused.length ? (
          <div className="panel">
            <div className="charrow">{confused.map((c) => <CharLink key={c} c={c} className="cell" />)}</div>
            <button className="btn primary" onClick={() => start(buildCustomSession(lx, progress, confused, 'family:' + f.pho, `${f.pho} 家族 · 混淆`, 'sentence'))}>{L('Revisar confundidos em contexto', 'Review confused ones in context')}</button>
          </div>
        ) : <Empty>{L('Nenhum membro desta família foi marcado como confundido ainda.', 'No member of this family has been marked as confused yet.')}</Empty>
      )}
    </>
  );
}

function MemberCard({ m, large }: { m: FamilyMember; large?: boolean }) {
  const { lx, L, lang } = useApp();
  const e = lx.byChar.get(m.c)!;
  const w = e.uw[0] !== undefined ? lx.words[e.uw[0]] : e.w[0] !== undefined ? lx.words[e.w[0]] : undefined;
  const semNote = m.sem ? lx.components[m.sem]?.note : undefined;
  return (
    <div className={`member ${m.rel} ${large ? 'large' : ''}`}>
      <Glyph c={m.c} size={large ? 200 : 110} mode="roles" />
      <div className="member-info">
        <div className="row gap-s"><CharLink c={m.c} className="han member-char" /> <LevelTag lv={e.lv} /></div>
        <div className="py">{e.py[0]}</div>
        <div className={`rel rel-${m.rel}`}>{REL[m.rel][lang]}</div>
        {m.sem && <div className="small"><span className="han role-sem-text">{m.sem}</span> {semNote ? semNote[lang] : ''}</div>}
        <div className="small muted">{gloss(e, lang)}</div>
        {w && <div className="member-word"><span className="han">{w.s}</span> <span className="py small">{w.py}</span> <SpeakButton text={w.s} /></div>}
        {large && <StageTag c={m.c} />}
        {void L}
      </div>
    </div>
  );
}

/** On-screen identification: which member completes the word? (recognition step before written recall) */
function DiffExercise({ f }: { f: Family }) {
  const { lx, record, L } = useApp();
  const items = useMemo(() => f.members.flatMap((m) => {
    const e = lx.byChar.get(m.c)!;
    const w = e.uw.map((i) => lx.words[i]).find((x) => [...x.s].length >= 2);
    return w ? [{ c: m.c, w }] : [];
  }).sort(() => Math.random() - 0.5), [f]);
  const [k, setK] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  if (!items.length) return <Empty>{L('Sem palavras suficientes para este exercício.', 'Not enough words for this exercise.')}</Empty>;
  if (k >= items.length) return (
    <div className="panel"><p>{L('Resultado', 'Score')}: {score}/{items.length}</p><button className="btn" onClick={() => { setK(0); setScore(0); setPicked(null); }}>{L('Repetir', 'Again')}</button></div>
  );
  const it = items[k];
  const choose = (c: string) => {
    if (picked) return;
    setPicked(c);
    if (c === it.c) setScore(score + 1);
    else record(it.c, { mode: 'identify', word: it.w.s }, ['confused'], { conf: c });
  };
  return (
    <div className="panel diff-ex fam-diff">
      <ChoiceHotkeys scope=".fam-diff" />
      <p className="muted">{L('Qual membro completa a palavra? (exercício de identificação; erros entram no seu registro de confusões)', 'Which member completes the word? (identification; mistakes are logged as confusions)')}</p>
      <div className="boxes han">{[...it.w.s].map((ch, i) => <span key={i} className={`box ${ch === it.c ? 'target' : ''}`}>{ch === it.c ? (picked ? ch : '') : ch}</span>)}</div>
      <p className="py">{it.w.py} · {it.w.en}</p>
      <div className="choices">
        {f.members.map((m) => (
          <button key={m.c} className={`choice han ${picked ? (m.c === it.c ? 'right' : m.c === picked ? 'wrong' : '') : ''}`} onClick={() => choose(m.c)}>{m.c}</button>
        ))}
      </div>
      {picked && <button className="btn primary" onClick={() => { setK(k + 1); setPicked(null); }}>{L('Próximo', 'Next')}</button>}
    </div>
  );
}
