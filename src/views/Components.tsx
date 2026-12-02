// 部首与部件 — radicals, graphic components and structures.

import { useMemo, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { CharLink, Empty, href, LevelPicker, PageHead, Tabs, useStartSession } from '../components/ui';
import { Glyph } from '../components/Glyph';
import { STRUCTURES } from '../data/store';
import { StructureDiagram } from './Session';
import { buildCustomSession } from '../pedagogy/session';

type Tab = 'radicals' | 'components' | 'structures' | 'concepts';

export default function Components({ comp, sub }: { comp?: string; sub?: string }) {
  const { L } = useApp();
  const [tab, setTab] = useState<Tab>((sub as Tab) || 'radicals');
  if (comp) return <ComponentDetail comp={comp} />;
  return (
    <>
      <PageHead zh="部首与部件" sub={L('Radicais, componentes gráficos e estruturas', 'Radicals, graphic components and structures')} />
      <Tabs<Tab> value={tab} onChange={setTab} options={[
        { id: 'radicals', label: <><span className="han">部首</span> {L('Radicais', 'Radicals')}</> },
        { id: 'components', label: <><span className="han">部件</span> {L('Componentes', 'Components')}</> },
        { id: 'structures', label: <><span className="han">结构</span> {L('Estruturas', 'Structures')}</> },
        { id: 'concepts', label: <>{L('Conceitos', 'Concepts')}</> },
      ]} />
      {tab === 'radicals' && <RadicalList />}
      {tab === 'components' && <ComponentList />}
      {tab === 'structures' && <Structures />}
      {tab === 'concepts' && <Concepts />}
    </>
  );
}

function Concepts() {
  const { L } = useApp();
  return (
    <div className="prose">
      <h3><span className="han">部首</span> — {L('radical', 'radical')}</h3>
      <p>{L('Componente usado para classificar o caractere em dicionários. Cada caractere tem exatamente um radical de indexação. Muitas vezes coincide com o componente semântico, mas nem sempre (ex.: 静 tem 青 como radical).', 'The component used to index a character in dictionaries. Each character has exactly one. It often coincides with the semantic component, but not always (e.g. 静 is indexed under 青).')}</p>
      <h3><span className="han">部件</span> — {L('componente gráfico', 'graphic component')}</h3>
      <p>{L('Qualquer unidade visual reutilizada na construção de caracteres, com ou sem função de som ou sentido. 清 = 氵 + 青; 青 = 龶 + 月.', 'Any reusable visual unit, with or without a sound or meaning role. 清 = 氵 + 青; 青 = 龶 + 月.')}</p>
      <h3><span className="han">形旁 / 义符</span> — {L('componente semântico', 'semantic component')}</h3>
      <p>{L('Indica o campo de sentido: 氵 em 河、海、洗 (água).', 'Signals the field of meaning: 氵 in 河、海、洗 (water).')}</p>
      <h3><span className="han">声旁 / 音符</span> — {L('componente fonético', 'phonetic component')}</h3>
      <p>{L('Indicava a pronúncia quando o caractere foi formado: 青 em 清、请、情. Hoje é apenas uma pista: a pronúncia pode coincidir, mudar o tom ou divergir.', 'Indicated the pronunciation when the character was formed: 青 in 清、请、情. Today it is only a clue.')}</p>
      <p className="muted small">{L('Decomposições e funções vêm do projeto Make Me a Hanzi; quando os dados não identificam a função, o componente é exibido como “outro”.', 'Decompositions and roles come from Make Me a Hanzi; when the data gives no role, the component is shown as “other”.')}</p>
    </div>
  );
}

function RadicalList() {
  const { lx, L, lang } = useApp();
  const [levels, setLevels] = useState<number[]>(useApp().progress.settings.levels);
  const rads = useMemo(() => Object.entries(lx.components)
    .filter(([, v]) => v.radOf?.length)
    .map(([k, v]) => ({ k, v, n: v.radOf!.filter((c) => levels.includes(lx.byChar.get(c)!.lv)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n), [lx, levels]);
  return (
    <>
      <div className="toolbar"><LevelPicker value={levels} onChange={setLevels} /></div>
      <div className="radical-grid">
        {rads.map(({ k, v, n }) => (
          <a key={k} href={href('components/' + k)} className="radical-card">
            <span className="han rc-char">{k}</span>
            <span className="rc-n">{n}</span>
            {v.note ? <span className="small"><span className="han">{v.note.name}</span> · {v.note[lang]}</span> : <span className="small muted">{v.pt || v.en || ''}</span>}
          </a>
        ))}
      </div>
      {void L}
    </>
  );
}

function ComponentList() {
  const { lx, L } = useApp();
  const [q, setQ] = useState('');
  const comps = useMemo(() => Object.entries(lx.components).filter(([k, v]) => v.n >= 3 && (!q || k.includes(q))).sort((a, b) => b[1].n - a[1].n), [lx, q]);
  return (
    <>
      <div className="toolbar"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder={L('Componente: 口, 青, 木…', 'Component: 口, 青, 木…')} /></div>
      <p className="muted small">{L('Componentes presentes em pelo menos 3 caracteres HSK (direta ou indiretamente).', 'Components found in at least 3 HSK characters (directly or nested).')}</p>
      <div className="comp-grid">
        {comps.slice(0, 400).map(([k, v]) => (
          <a key={k} className="comp-cell" href={href('components/' + k)}><span className="han">{k}</span><small>{v.n}</small></a>
        ))}
      </div>
    </>
  );
}

function Structures() {
  const { lx, L, lang } = useApp();
  const [sel, setSel] = useState('lr');
  const [levels, setLevels] = useState<number[]>(useApp().progress.settings.levels);
  const list = lx.chars.filter((e) => e.struct === sel && levels.includes(e.lv));
  return (
    <>
      <div className="structure-grid">
        {STRUCTURES.map((s) => {
          const n = lx.chars.filter((e) => e.struct === s.id && levels.includes(e.lv)).length;
          return (
            <button key={s.id} className={`structure-card ${sel === s.id ? 'on' : ''}`} onClick={() => setSel(s.id)}>
              <StructureDiagram struct={s.id} op={s.ops[0]} n={2} size={56} />
              <span className="han">{s.zh}</span>
              <span className="small">{s[lang]}</span>
              <span className="muted small">{n}</span>
            </button>
          );
        })}
      </div>
      <div className="toolbar"><LevelPicker value={levels} onChange={setLevels} /></div>
      <div className="charrow">{list.map((e) => <CharLink key={e.c} c={e.c} className="cell" />)}</div>
      {!list.length && <Empty>{L('Nenhum caractere.', 'No characters.')}</Empty>}
    </>
  );
}

function ComponentDetail({ comp }: { comp: string }) {
  const { lx, progress, L, lang } = useApp();
  const start = useStartSession();
  const info = lx.components[comp];
  const [levels, setLevels] = useState<number[]>(useApp().progress.settings.levels);
  if (!info) return <Empty>{L('Componente sem caracteres HSK: ', 'Component with no HSK characters: ')}<span className="han">{comp}</span></Empty>;
  const inLv = (c: string) => levels.includes(lx.byChar.get(c)?.lv ?? 99);
  const asSem = lx.chars.filter((e) => e.ety?.sem === comp && inLv(e.c)).map((e) => e.c);
  const asPho = lx.chars.filter((e) => e.ety?.pho === comp && inLv(e.c)).map((e) => e.c);
  const asRad = (info.radOf || []).filter(inLv);
  const direct = info.direct.filter(inLv);
  const nested = info.nested.filter(inLv);
  const all = [...new Set([...direct, ...nested])];
  const Row = ({ title, list, note }: { title: string; list: string[]; note?: string }) => list.length ? (
    <section>
      <h3>{title} <span className="count">{list.length}</span></h3>
      {note && <p className="muted small">{note}</p>}
      <div className="charrow">{list.map((c) => <CharLink key={c} c={c} className="cell" />)}</div>
    </section>
  ) : null;
  return (
    <>
      <PageHead zh={comp} sub={[info.note ? `${info.note.name} · ${info.note[lang]}` : '', info.py?.join(' · '), info.pt || info.en].filter(Boolean).join(' — ')}>
        <a className="btn ghost" href={href('components')}>← {L('Componentes', 'Components')}</a>
        {lx.byChar.has(comp) && <a className="btn" href={href('char/' + comp)}>{L('Ficha do caractere', 'Character page')}</a>}
        {lx.familyByPho.has(comp) && <a className="btn" href={href('families/' + comp)}>{L('Família fonética', 'Phonetic family')}</a>}
      </PageHead>
      <div className="row gap-m wrap">
        <Glyph c={comp} size={120} grid="tian" />
        <div>
          <p>{L(`Presente em ${all.length} caracteres nos níveis escolhidos.`, `Found in ${all.length} characters in the chosen levels.`)}</p>
          <LevelPicker value={levels} onChange={setLevels} />
          {all.length > 0 && <button className="btn" onClick={() => start(buildCustomSession(lx, progress, all.slice(0, 40), 'component:' + comp, `${comp} · ${L('componente', 'component')}`))}>{L('Treinar (até 40)', 'Train (up to 40)')}</button>}
        </div>
      </div>
      <Row title={L('Como radical de indexação (部首)', 'As indexing radical (部首)')} list={asRad} />
      <Row title={L('Como componente semântico (形旁)', 'As semantic component (形旁)')} list={asSem} />
      <Row title={L('Como componente fonético (声旁)', 'As phonetic component (声旁)')} list={asPho} />
      <Row title={L('Componente direto (qualquer função)', 'Direct component (any role)')} list={direct} />
      <Row title={L('Dentro de outro componente', 'Nested inside another component')} list={nested} note={L('Ex.: 月 dentro de 青 dentro de 清.', 'E.g. 月 inside 青 inside 清.')} />
    </>
  );
}
