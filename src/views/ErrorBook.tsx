// 错字本 — accumulated errors, grouped many ways, with pattern analysis.

import { useMemo, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { CharLink, Empty, PageHead, LevelTag, useStartSession } from '../components/ui';
import { ERROR_BY_ID, ERROR_TYPES, type ErrorId } from '../pedagogy/errors';
import { STRUCTURES } from '../data/store';
import { levelLabel } from '../data/curriculum';
import { buildCustomSession } from '../pedagogy/session';
import type { Attempt } from '../progress/model';
import { MODE_LABEL } from './Session';

type GroupBy = 'char' | 'radical' | 'component' | 'family' | 'type' | 'frequency' | 'level' | 'date';

interface Row { c: string; fails: Attempt[]; n: number; last: number }

export default function ErrorBook() {
  const { lx, progress, L, lang } = useApp();
  const start = useStartSession();
  const [by, setBy] = useState<GroupBy>('frequency');
  const [typeFilter, setTypeFilter] = useState<ErrorId | ''>('');

  const rows: Row[] = useMemo(() => Object.entries(progress.chars).flatMap(([c, p]) => {
    const fails = (p.log || []).filter((a) => a.g <= 2 || a.e?.includes('order')).filter((a) => !typeFilter || a.e?.includes(typeFilter));
    return fails.length ? [{ c, fails, n: p.n || 0, last: fails[fails.length - 1].t }] : [];
  }), [progress.chars, typeFilter]);

  const groups = useMemo(() => {
    const m = new Map<string, Row[]>();
    const add = (k: string, r: Row) => { if (!m.has(k)) m.set(k, []); m.get(k)!.push(r); };
    for (const r of rows) {
      const e = lx.byChar.get(r.c);
      if (by === 'char' || by === 'frequency') add('all', r);
      if (by === 'radical') add(e?.rad || '?', r);
      if (by === 'component') (e?.comps.filter((x) => [...x].length === 1 && x !== '？') || ['?']).forEach((x) => add(x, r));
      if (by === 'family') (e?.fam || [L('(sem família)', '(no family)')]).forEach((x) => add(x, r));
      if (by === 'type') [...new Set(r.fails.flatMap((a) => a.e || []))].forEach((x) => add(x, r));
      if (by === 'level') add(levelLabel(e?.lv ?? 99, progress.settings.curriculum), r);
      if (by === 'date') add(new Date(r.last).toLocaleDateString(), r);
    }
    const arr = [...m.entries()];
    if (by === 'date') arr.sort((a, b) => Math.max(...b[1].map((r) => r.last)) - Math.max(...a[1].map((r) => r.last)));
    else arr.sort((a, b) => b[1].reduce((s, r) => s + r.fails.length, 0) - a[1].reduce((s, r) => s + r.fails.length, 0));
    for (const [, list] of arr) list.sort((a, b) => (by === 'char' ? a.c.localeCompare(b.c) : b.fails.length - a.fails.length));
    return arr;
  }, [rows, by, lx]);

  // ---- pattern analysis ----
  const patterns = useMemo(() => {
    const typeCount: Record<string, number> = {};
    const byStructure: Record<string, { n: number; comp: number }> = {};
    const wroteRadicals: Record<string, number> = {};
    let total = 0;
    for (const r of rows) {
      const e = lx.byChar.get(r.c);
      for (const a of r.fails) {
        total++;
        for (const x of a.e || []) typeCount[x] = (typeCount[x] || 0) + 1;
        if (e) {
          const s = (byStructure[e.struct] ||= { n: 0, comp: 0 });
          s.n++;
          if (a.e?.some((x) => ERROR_BY_ID[x]?.aspect === 'component' || x === 'position')) s.comp++;
        }
        if (a.e?.includes('swapRadical') && a.wrote && e?.rad) {
          const k = `${e.rad}→${a.wrote}`;
          wroteRadicals[k] = (wroteRadicals[k] || 0) + 1;
        }
      }
    }
    return { typeCount, byStructure, wroteRadicals, total };
  }, [rows, lx]);

  const confusions = Object.entries(progress.confusions).sort((a, b) => b[1] - a[1]);
  const worst = rows.slice().sort((a, b) => b.fails.length / Math.max(1, b.n) - a.fails.length / Math.max(1, a.n) || b.fails.length - a.fails.length).map((r) => r.c);

  if (!rows.length && !confusions.length) return (
    <>
      <PageHead zh="错字本" sub={L('Caderno de erros', 'Error notebook')} />
      <Empty>{L('Ainda não há erros registrados. Eles aparecem aqui depois que você classificar uma resposta como incorreta.', 'No errors yet. They appear here after you classify an answer as wrong.')}</Empty>
    </>
  );

  const labelOf = (k: string) => by === 'type' ? `${ERROR_BY_ID[k as ErrorId]?.zh} · ${ERROR_BY_ID[k as ErrorId]?.[lang]}` : k;
  const maxType = Math.max(1, ...Object.values(patterns.typeCount));

  return (
    <>
      <PageHead zh="错字本" sub={L(`Caderno de erros · ${rows.length} caracteres · ${patterns.total} registros`, `Error notebook · ${rows.length} characters · ${patterns.total} records`)}>
        <button className="btn primary" onClick={() => start(buildCustomSession(lx, progress, worst.slice(0, 25), 'errors', '错字本 · ' + L('mais problemáticos', 'most problematic')))}>{L('Estudar os 25 mais problemáticos', 'Study the 25 most problematic')}</button>
      </PageHead>

      <section className="grid-2">
        <div className="panel">
          <h3>{L('Tipos de erro mais frequentes', 'Most frequent error types')}</h3>
          <div className="bars">
            {ERROR_TYPES.filter((t) => patterns.typeCount[t.id]).sort((a, b) => patterns.typeCount[b.id] - patterns.typeCount[a.id]).map((t) => (
              <button key={t.id} className={`bar-row ${typeFilter === t.id ? 'on' : ''}`} onClick={() => setTypeFilter(typeFilter === t.id ? '' : t.id)}>
                <span className="bar-label">{t[lang]}</span>
                <span className="bar"><span style={{ width: `${(patterns.typeCount[t.id] / maxType) * 100}%` }} /></span>
                <span className="bar-n">{patterns.typeCount[t.id]}</span>
              </button>
            ))}
          </div>
          {typeFilter && <p className="small">{L('Filtrando por: ', 'Filtering by: ')}{ERROR_BY_ID[typeFilter][lang]} <button className="btn ghost small" onClick={() => setTypeFilter('')}>×</button></p>}
        </div>
        <div className="panel">
          <h3>{L('Padrões', 'Patterns')}</h3>
          <table className="mini">
            <thead><tr><th>{L('Estrutura', 'Structure')}</th><th>{L('erros', 'errors')}</th><th>{L('de componente/posição', 'component/position')}</th></tr></thead>
            <tbody>{Object.entries(patterns.byStructure).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => {
              const s = STRUCTURES.find((x) => x.id === k);
              return <tr key={k}><td><span className="han">{s?.zh}</span> {s?.[lang]}</td><td>{v.n}</td><td>{v.comp} ({Math.round((v.comp / v.n) * 100)}%)</td></tr>;
            })}</tbody>
          </table>
          {Object.keys(patterns.wroteRadicals).length > 0 && (
            <>
              <h4>{L('Radicais trocados (correto → escrito)', 'Swapped radicals (correct → written)')}</h4>
              <p className="han">{Object.entries(patterns.wroteRadicals).sort((a, b) => b[1] - a[1]).map(([k, n]) => <span key={k} className="pattern-chip">{k} ×{n}</span>)}</p>
            </>
          )}
          {confusions.length > 0 && (
            <>
              <h4>{L('Pares confundidos', 'Confused pairs')}</h4>
              <p>{confusions.slice(0, 12).map(([k, n]) => <span key={k} className="pattern-chip">{[...k].map((c) => <CharLink key={c} c={c} />)} ×{n}</span>)}</p>
            </>
          )}
        </div>
      </section>

      <div className="toolbar">
        <span>{L('Organizar por', 'Group by')}:</span>
        <div className="chips">
          {([['frequency', L('Frequência', 'Frequency')], ['char', L('Caractere', 'Character')], ['radical', L('Radical', 'Radical')], ['component', L('Componente', 'Component')], ['family', L('Família fonética', 'Phonetic family')], ['type', L('Tipo de erro', 'Error type')], ['level', 'HSK'], ['date', L('Última tentativa', 'Last attempt')]] as [GroupBy, string][]).map(([id, label]) => (
            <button key={id} className={`chip ${by === id ? 'on' : ''}`} onClick={() => setBy(id)}>{label}</button>
          ))}
        </div>
      </div>

      {groups.map(([k, list]) => (
        <section key={k} className="err-group">
          {k !== 'all' && (
            <div className="section-head">
              <h3><span className="han">{labelOf(k)}</span> <span className="count">{list.length}</span></h3>
              <button className="btn small" onClick={() => start(buildCustomSession(lx, progress, list.map((r) => r.c).slice(0, 40), 'errors', '错字本 · ' + labelOf(k)))}>{L('Treinar grupo', 'Train group')}</button>
            </div>
          )}
          <table className="logtable">
            <tbody>
              {list.slice(0, k === 'all' ? 200 : 50).map((r) => {
                const e = lx.byChar.get(r.c);
                const last = r.fails[r.fails.length - 1];
                return (
                  <tr key={r.c}>
                    <td><CharLink c={r.c} className="big-link" /></td>
                    <td>{e && <LevelTag lv={e.lv} />}</td>
                    <td><b>{r.fails.length}</b>/{r.n}</td>
                    <td className="small">{[...new Set(r.fails.flatMap((a) => a.e || []))].map((x) => ERROR_BY_ID[x]?.[lang]).join(' · ')}</td>
                    <td className="small">{r.fails.filter((a) => a.wrote || a.conf || a.note).slice(-2).map((a, i) => <div key={i}>{[a.wrote && `${L('escreveu', 'wrote')} ${a.wrote}`, a.conf && `↔ ${a.conf}`, a.note].filter(Boolean).join(' · ')}</div>)}</td>
                    <td className="small muted">{new Date(last.t).toLocaleDateString()} · {MODE_LABEL[last.mode]?.[lang] || last.mode}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      ))}
    </>
  );
}
