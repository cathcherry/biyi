import { useMemo } from 'react';
import { useApp } from '../progress/AppContext';
import { CharLink, Empty, go, href, PageHead, useStartSession } from '../components/ui';
import { buildCustomSession, buildTodaySession, dueChars, newCandidates, problemChars } from '../pedagogy/session';
import { dayKey } from '../progress/model';
import { stageOf } from '../pedagogy/srs';
import { levelLabel, MODES } from '../data/curriculum';
import { dueVocab } from '../pedagogy/vocab';

export default function Today() {
  const { lx, progress, L, lang } = useApp();
  const start = useStartSession();
  const now = Date.now();
  const due = useMemo(() => dueChars(lx, progress, now), [lx, progress]);
  const fresh = useMemo(() => newCandidates(lx, progress, progress.settings.newPerDay), [lx, progress]);
  const problems = useMemo(() => problemChars(lx, progress, 24), [lx, progress]);
  const today = progress.daily[dayKey()];
  const s = progress.session;
  const resumable = s && s.idx < s.items.length;
  const confusedPairs = Object.entries(progress.confusions).sort((a, b) => b[1] - a[1]);
  const diagDone = Object.values(progress.chars).filter((p) => p.diag !== undefined).length;
  const vocabDue = useMemo(() => dueVocab(progress), [progress]);
  const openQuestions = Object.values(progress.questions).filter((q) => q.status === 'open' || q.status === 'partial' || q.status === 'review').sort((a, b) => b.updated - a.updated);
  const recentPhotos = Object.values(progress.media).sort((a, b) => b.created - a.created).slice(0, 6);
  const recentItems = Object.values(progress.items).filter((i) => i.kind !== 'char').sort((a, b) => b.added - a.added).slice(0, 8);
  const totalLib = lx.chars.filter((c) => progress.settings.levels.includes(c.lv)).length;

  // streak of consecutive study days
  let streak = 0;
  for (let d = new Date(); ; d.setDate(d.getDate() - 1)) {
    const k = dayKey(d.getTime());
    if (progress.daily[k]?.reviews) streak++;
    else if (k !== dayKey()) break;
    if (streak > 3650) break;
    if (!progress.daily[k]?.reviews && k === dayKey()) continue;
  }

  const dateStr = new Date().toLocaleDateString(lang === 'pt' ? 'pt-BR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <>
      <PageHead zh="今日学习" sub={dateStr} />
      <section className="today-hero">
        <div className="hero-numbers">
          <div><b>{due.length}</b><span>{L('para revisar hoje', 'due today')}</span></div>
          <div><b>{fresh.length}</b><span>{L('novos sugeridos', 'new suggested')}</span></div>
          <div><b>{today?.reviews || 0}</b><span>{L('recuperações hoje', 'recalls today')}</span></div>
          <div><b>{streak}</b><span>{L('dias seguidos', 'day streak')}</span></div>
        </div>
        <div className="hero-actions">
          {resumable && (
            <button className="btn primary big" onClick={() => go('session')}>
              {L('Continuar sessão', 'Resume session')} · {s!.title} ({s!.idx}/{s!.items.length})
            </button>
          )}
          <button className={`btn ${resumable ? '' : 'primary'} big`} disabled={!due.length && !fresh.length} onClick={() => start(buildTodaySession(lx, progress))}>
            {resumable ? L('Nova sessão de hoje', 'New session for today') : L('Começar a sessão de hoje', "Start today's session")}
          </button>
          <p className="muted small">
            {L(`Meta: ${progress.settings.dailyGoal} itens · até ${progress.settings.newPerDay} novos · níveis `, `Goal: ${progress.settings.dailyGoal} items · up to ${progress.settings.newPerDay} new · levels `)}
            {progress.settings.levels.map((l) => levelLabel(l, progress.settings.curriculum)).join(', ')} ({MODES.find((m) => m.id === progress.settings.curriculum)?.zh}) · <a href={href('settings')}>{L('ajustar', 'adjust')}</a>
          </p>
        </div>
      </section>

      <section className="today-grid">
        <div className="panel">
          <h3 className="han">词汇 · {L('Vocabulário', 'Vocabulary')}</h3>
          <p>{L(`${vocabDue.length} revisões de vocabulário pendentes · ${Object.values(progress.items).filter((i) => i.kind !== 'char').length} itens no 词库`, `${vocabDue.length} vocabulary reviews due · ${Object.values(progress.items).filter((i) => i.kind !== 'char').length} items in 词库`)}</p>
          {recentItems.length > 0 && <p className="han small">{L('Recentes: ', 'Recent: ')}{recentItems.map((i) => i.form).join('、')}</p>}
          <a className="btn" href={href('vocab')}>{L('Praticar vocabulário', 'Practise vocabulary')}</a>
        </div>
        <div className="panel">
          <h3 className="han">疑问 · {L('Dúvidas em aberto', 'Open questions')}</h3>
          {openQuestions.length ? <ul className="plain-list">{openQuestions.slice(0, 4).map((q) => <li key={q.id}><a className="han" href={href('questions/' + q.id)}>{q.title || '…'}</a></li>)}</ul> : <p className="muted small">{L('Nenhuma dúvida em aberto.', 'No open questions.')}</p>}
          <a className="btn ghost small" href={href('questions')}>疑问本 →</a>
        </div>
        <div className="panel">
          <h3 className="han">书写 · {L('Últimas fotos de escrita', 'Latest handwriting photos')}</h3>
          {recentPhotos.length ? <div className="mini-photos">{recentPhotos.map((m) => <a key={m.id} href={href('portfolio')}><img src={m.thumb} alt={m.caption || ''} /></a>)}</div> : <p className="muted small">{L('Use 拍照记录 nas sessões para guardar fotos.', 'Use 拍照记录 in sessions to keep photos.')}</p>}
        </div>
      </section>

      {diagDone < 30 && (
        <section className="callout">
          <h3 className="han">写字诊断 · {L('Diagnóstico de escrita', 'Writing diagnosis')}</h3>
          <p>{L('Antes de começar, avalie quais caracteres você já consegue escrever. Pode ser feito por nível e em sessões curtas; o progresso fica salvo.', 'Before starting, assess which characters you can already write. Do it by level in short sessions; progress is saved.')}</p>
          <a className="btn primary" href={href('diagnostic')}>{L('Abrir diagnóstico', 'Open diagnosis')}</a>
        </section>
      )}

      <section>
        <div className="section-head">
          <h2>{L('Para revisar hoje', 'Due today')} <span className="count">{due.length}</span></h2>
        </div>
        {due.length ? (
          <div className="charrow">
            {due.slice(0, 120).map((e) => <CharLink key={e.c} c={e.c} className={`cell st${stageOf(progress.chars[e.c])}`} />)}
            {due.length > 120 && <span className="muted">+{due.length - 120}</span>}
          </div>
        ) : <Empty>{L('Nada pendente para hoje. Adicione caracteres novos ou faça o diagnóstico.', 'Nothing due today. Add new characters or run the diagnosis.')}</Empty>}
      </section>

      <section>
        <h2>{L('Novos sugeridos', 'Suggested new characters')}</h2>
        <p className="muted small">{L('Agrupados por família fonética, dentro dos níveis escolhidos.', 'Grouped by phonetic family within your chosen levels.')}</p>
        {fresh.length ? <div className="charrow">{fresh.map((e) => <CharLink key={e.c} c={e.c} className="cell" />)}</div> : <Empty>{L('Todos os caracteres dos níveis escolhidos já estão em estudo.', 'All characters in your levels are already in study.')}</Empty>}
      </section>

      <section className="grid-2">
        <div className="panel">
          <h3 className="han">错字复习 · {L('Revisão de erros', 'Error review')}</h3>
          {problems.length ? (
            <>
              <div className="charrow small">{problems.map((c) => <CharLink key={c} c={c} className="cell" />)}</div>
              <button className="btn" onClick={() => start(buildCustomSession(lx, progress, problems, 'errors', '错字复习'))}>{L('Treinar estes caracteres', 'Train these characters')}</button>
            </>
          ) : <p className="muted">{L('Ainda não há erros registrados.', 'No errors recorded yet.')}</p>}
        </div>
        <div className="panel">
          <h3 className="han">易混字 · {L('Suas confusões', 'Your confusions')}</h3>
          {confusedPairs.length ? (
            <>
              <ul className="pairs">{confusedPairs.slice(0, 8).map(([k, n]) => <li key={k}>{[...k].map((c) => <CharLink key={c} c={c} />)} <span className="muted">×{n}</span></li>)}</ul>
              <button className="btn" onClick={() => start(buildCustomSession(lx, progress, [...new Set(confusedPairs.slice(0, 10).flatMap(([k]) => [...k]))], 'confusions', '易混字复习'))}>{L('Treinar confusões', 'Train confusions')}</button>
            </>
          ) : <p className="muted">{L('Quando você marcar “confundi com…”, os pares aparecem aqui.', 'Pairs appear here when you mark “confused with…”.')}</p>}
        </div>
      </section>
      <p className="muted small">{L(`Biblioteca nos níveis escolhidos: ${totalLib} caracteres · avaliados no diagnóstico: ${diagDone}.`, `Library in chosen levels: ${totalLib} characters · diagnosed: ${diagDone}.`)}</p>
    </>
  );
}
