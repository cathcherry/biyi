// 学习统计 — statistics computed only from recorded sessions (no simulated indicators).

import { useMemo } from 'react';
import { useApp } from '../progress/AppContext';
import { Empty, href, PageHead } from '../components/ui';
import { recognised, stageOf, STAGES } from '../pedagogy/srs';
import { ERROR_TYPES } from '../pedagogy/errors';
import { dayKey } from '../progress/model';
import { levelLabel, levelsOf, MODES } from '../data/curriculum';

export default function Stats() {
  const { lx, progress, L, lang } = useApp();
  const s = useMemo(() => {
    const lib = lx.chars.filter((e) => e.lv < 99);
    const p = progress.chars;
    const evaluated = Object.values(p).filter((x) => x.diag !== undefined).length;
    const recog = lib.filter((e) => recognised(p[e.c])).length;
    const recalled = lib.filter((e) => (p[e.c]?.correctDays?.length || 0) > 0).length;
    const stages = [0, 0, 0, 0, 0];
    lx.chars.forEach((e) => { if (e.lv < 99 || p[e.c]) stages[stageOf(p[e.c])]++; });
    const now = Date.now();
    const due = Object.values(p).filter((x) => x.srs && x.srs.due <= now).length;
    const byLevel = levelsOf(progress.settings.curriculum).map((l) => {
      const cs = lx.chars.filter((e) => e.lv === l);
      return { l, total: cs.length, st: [0, 1, 2, 3, 4].map((k) => cs.filter((e) => stageOf(p[e.c]) === k).length) };
    });
    // radicals / families performance
    const agg = (keyOf: (c: string) => string[] | undefined) => {
      const m = new Map<string, { ok: number; bad: number }>();
      for (const [c, cp] of Object.entries(p)) for (const a of cp.log || []) {
        for (const k of keyOf(c) || []) {
          const v = m.get(k) || { ok: 0, bad: 0 };
          if (a.g >= 3) v.ok++; else v.bad++;
          m.set(k, v);
        }
      }
      return [...m.entries()].filter(([, v]) => v.ok + v.bad >= 3).map(([k, v]) => ({ k, ...v, rate: v.ok / (v.ok + v.bad) })).sort((a, b) => a.rate - b.rate);
    };
    const radicals = agg((c) => { const r = lx.byChar.get(c)?.rad; return r ? [r] : undefined; });
    const families = agg((c) => lx.byChar.get(c)?.fam);
    const types: Record<string, number> = {};
    for (const cp of Object.values(p)) for (const a of cp.log || []) for (const e of a.e || []) types[e] = (types[e] || 0) + 1;
    // sentence/text evolution
    const textRuns = Object.entries(progress.texts).flatMap(([id, arr]) => arr.map((a) => ({ id, ...a }))).sort((a, b) => a.t - b.t);
    const sentenceAttempts = Object.values(p).flatMap((cp) => (cp.log || []).filter((a) => a.mode === 'phrase' || a.mode === 'sentence'));
    return { lib, evaluated, recog, recalled, stages, due, byLevel, radicals, families, types, textRuns, sentenceAttempts };
  }, [lx, progress]);

  const days = Array.from({ length: 84 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (83 - i));
    const k = dayKey(d.getTime());
    return { k, d, v: progress.daily[k] };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.v?.reviews || 0));
  const totalReviews = Object.values(progress.daily).reduce((a, d) => a + d.reviews, 0);
  const totalMin = Math.round(Object.values(progress.daily).reduce((a, d) => a + d.ms, 0) / 60000);
  const maxType = Math.max(1, ...Object.values(s.types));

  return (
    <>
      <PageHead zh="学习统计" sub={L('Progresso calculado a partir das suas sessões reais', 'Progress computed from your actual sessions')} />
      <section className="kpis">
        <div><b>{s.lib.length}</b><span>{L('caracteres no currículo ativo', 'characters in the active curriculum')} ({MODES.find((m) => m.id === progress.settings.curriculum)?.zh})</span></div>
        <div><b>{s.evaluated}</b><span>{L('avaliados no diagnóstico', 'diagnosed')}</span></div>
        <div><b>{s.recog}</b><span>{L('reconhecidos', 'recognised')}</span></div>
        <div><b>{s.recalled}</b><span>{L('já recuperados corretamente sem pista', 'recalled correctly without cues')}</span></div>
        <div><b>{s.stages[4]}</b><span>{L('dominados na escrita', 'mastered in writing')}</span></div>
        <div><b>{s.due}</b><span>{L('precisam de revisão agora', 'need review now')}</span></div>
      </section>
      <p className="muted small">{L('“Dominado na escrita” exige recuperação correta e sem pistas em pelo menos 5 dias diferentes, intervalo ≥ 21 dias e ao menos um acerto dentro de frase ou texto. Reconhecer não conta como dominar.', '“Mastered” requires correct unaided recall on at least 5 different days, an interval ≥ 21 days and at least one success inside a sentence or text. Recognition does not count.')}</p>

      <section>
        <h2>{L('Por nível HSK', 'By HSK level')}</h2>
        <div className="level-bars">
          {s.byLevel.map((r) => (
            <div key={r.l} className="level-row">
              <span className="lvname">{levelLabel(r.l, progress.settings.curriculum)}</span>
              <div className="stack">{r.st.map((n, k) => n ? <span key={k} className={`seg st${k}`} style={{ width: `${(n / r.total) * 100}%` }} title={`${STAGES[k][lang]}: ${n}`} /> : null)}</div>
              <span className="small">{r.st[2] + r.st[3] + r.st[4]}/{r.total}</span>
            </div>
          ))}
        </div>
        <p className="small">{STAGES.map((st, i) => <span key={i} className={`legend-st st${i}`}>{st[lang]}</span>)}</p>
      </section>

      <section>
        <h2>{L('Histórico diário (12 semanas)', 'Daily history (12 weeks)')}</h2>
        {totalReviews === 0 ? <Empty>{L('Nenhuma sessão registrada ainda.', 'No sessions recorded yet.')}</Empty> : (
          <>
            <div className="daybars" role="img" aria-label="daily reviews">
              {days.map((d) => (
                <div key={d.k} className="daybar" title={`${d.k}: ${d.v?.reviews || 0} · ✓${d.v?.correct || 0} ✗${d.v?.wrong || 0}`}>
                  <span className="ok" style={{ height: `${((d.v?.correct || 0) / maxDay) * 100}%` }} />
                  <span className="bad" style={{ height: `${((d.v?.wrong || 0) / maxDay) * 100}%` }} />
                </div>
              ))}
            </div>
            <p className="small muted">{L(`Total: ${totalReviews} recuperações · ${totalMin} min registrados · verde = correto, vermelho = erro`, `Total: ${totalReviews} recalls · ${totalMin} min logged · green = correct, red = error`)}</p>
          </>
        )}
      </section>

      <section className="grid-2">
        <div>
          <h2>{L('Radicais com mais dificuldade', 'Hardest radicals')}</h2>
          {s.radicals.length ? <table className="mini"><tbody>{s.radicals.slice(0, 12).map((r) => <tr key={r.k}><td><a className="han" href={href('components/' + r.k)}>{r.k}</a></td><td>{Math.round(r.rate * 100)}%</td><td className="small muted">✓{r.ok} ✗{r.bad}</td></tr>)}</tbody></table> : <p className="muted">{L('Dados insuficientes (mín. 3 tentativas por radical).', 'Not enough data (min. 3 attempts per radical).')}</p>}
        </div>
        <div>
          <h2>{L('Famílias fonéticas', 'Phonetic families')}</h2>
          {s.families.length ? <table className="mini"><tbody>{s.families.slice(0, 12).map((r) => <tr key={r.k}><td><a className="han" href={href('families/' + r.k)}>{r.k}</a></td><td>{Math.round(r.rate * 100)}%</td><td className="small muted">✓{r.ok} ✗{r.bad}</td></tr>)}</tbody></table> : <p className="muted">{L('Dados insuficientes.', 'Not enough data.')}</p>}
        </div>
      </section>

      <section>
        <h2>{L('Tipos de erro', 'Error types')}</h2>
        {Object.keys(s.types).length ? (
          <div className="bars">{ERROR_TYPES.filter((t) => s.types[t.id]).map((t) => (
            <div key={t.id} className="bar-row"><span className="bar-label">{t[lang]}</span><span className={`bar ${t.ok ? 'okbar' : ''}`}><span style={{ width: `${(s.types[t.id] / maxType) * 100}%` }} /></span><span className="bar-n">{s.types[t.id]}</span></div>
          ))}</div>
        ) : <p className="muted">—</p>}
      </section>

      <section>
        <h2>{L('Frases e textos', 'Sentences and texts')}</h2>
        <p>{L(`Frases completas/lacunas tentadas: ${s.sentenceAttempts.length} · corretas: ${s.sentenceAttempts.filter((a) => a.g >= 3).length}`, `Sentence attempts: ${s.sentenceAttempts.length} · correct: ${s.sentenceAttempts.filter((a) => a.g >= 3).length}`)}</p>
        {s.textRuns.length ? (
          <table className="logtable">
            <thead><tr><th>{L('Data', 'Date')}</th><th>{L('Texto', 'Text')}</th><th>{L('Modo', 'Mode')}</th><th>{L('Caracteres', 'Chars')}</th><th>{L('Acerto', 'Accuracy')}</th></tr></thead>
            <tbody>{s.textRuns.slice(-30).reverse().map((r, i) => {
              const t = [...lx.texts, ...progress.userTexts].find((x) => x.id === r.id.replace(':produce', ''));
              return <tr key={i}><td className="small">{new Date(r.t).toLocaleDateString()}</td><td className="han">{t?.title || r.id}</td><td className="small">{r.mode}{r.hidePct ? ` ${r.hidePct}%` : ''}</td><td>{r.total}</td><td>{r.mode === 'produce' ? `${r.failed.length} ${L('faltaram', 'missing')}` : `${Math.round((1 - r.failed.length / Math.max(1, r.total)) * 100)}%`}</td></tr>;
            })}</tbody>
          </table>
        ) : <p className="muted">{L('Nenhuma tentativa com textos ainda.', 'No text attempts yet.')}</p>}
      </section>
    </>
  );
}
