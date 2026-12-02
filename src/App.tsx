import { useState } from 'react';
import { useApp } from './progress/AppContext';
import { href, useRoute } from './components/ui';
import Today from './views/Today';
import SessionView from './views/Session';
import Diagnostic from './views/Diagnostic';
import Library from './views/Library';
import CharDetail from './views/CharDetail';
import Families from './views/Families';
import Components from './views/Components';
import Similar from './views/Similar';
import Dictation from './views/Dictation';
import TextLab from './views/TextLab';
import ErrorBook from './views/ErrorBook';
import Stats from './views/Stats';
import Print from './views/Print';
import Settings from './views/Settings';
import { dueChars } from './pedagogy/session';
import Curricula from './views/Curricula';
import Dictionary from './views/Dictionary';
import { MODES } from './data/curriculum';

interface NavItem { path: string; zh: string; pt: string; en: string }
const NAV: { zh: string; pt: string; en: string; items: NavItem[] }[] = [
  { zh: '学习', pt: 'Estudo', en: 'Study', items: [
    { path: '', zh: '今日学习', pt: 'Estudo de hoje', en: 'Today' },
    { path: 'dictation', zh: '听写', pt: 'Ditado', en: 'Dictation' },
    { path: 'texts', zh: '默写实验室', pt: 'Textos e 默写', en: 'Text lab' },
    { path: 'diagnostic', zh: '写字诊断', pt: 'Diagnóstico', en: 'Diagnosis' },
  ] },
  { zh: '知识库', pt: 'Conhecimento', en: 'Knowledge', items: [
    { path: 'library', zh: '汉字库', pt: 'Caracteres', en: 'Characters' },
    { path: 'dictionary', zh: '词典', pt: 'Dicionário', en: 'Dictionary' },
  ] },
  { zh: '实验室', pt: 'Laboratórios', en: 'Labs', items: [
    { path: 'families', zh: '声旁家族', pt: 'Famílias fonéticas', en: 'Phonetic families' },
    { path: 'components', zh: '部首与部件', pt: 'Radicais e componentes', en: 'Radicals & components' },
    { path: 'similar', zh: '易混字', pt: 'Caracteres semelhantes', en: 'Similar characters' },
  ] },
  { zh: '我的记录', pt: 'Meus registros', en: 'My records', items: [
    { path: 'errors', zh: '错字本', pt: 'Caderno de erros', en: 'Error notebook' },
    { path: 'stats', zh: '学习统计', pt: 'Progresso', en: 'Progress' },
  ] },
  { zh: '资源与设置', pt: 'Recursos', en: 'Resources', items: [
    { path: 'curricula', zh: '课程对比', pt: 'Currículos HSK', en: 'HSK curricula' },
    { path: 'print', zh: '打印练习', pt: 'Imprimíveis', en: 'Printables' },
    { path: 'settings', zh: '设置', pt: 'Configurações e dados', en: 'Settings & data' },
  ] },
];

export default function App() {
  const route = useRoute();
  const { lang, lx, progress, saving } = useApp();
  const [open, setOpen] = useState(false);
  const [head, ...rest] = route;
  const due = dueChars(lx, progress).length;

  let view: JSX.Element;
  switch (head) {
    case undefined: view = <Today />; break;
    case 'session': view = <SessionView />; break;
    case 'diagnostic': view = <Diagnostic />; break;
    case 'library': view = <Library />; break;
    case 'char': view = <CharDetail key={rest[0]} c={rest[0]} />; break;
    case 'families': view = <Families key={rest[0] || ''} pho={rest[0]} />; break;
    case 'components': view = <Components key={rest[0] || ''} comp={rest[0]} />; break;
    case 'similar': view = <Similar key={rest[0] || ''} focus={rest[0]} />; break;
    case 'dictation': view = <Dictation />; break;
    case 'texts': view = <TextLab key={rest.join('/')} id={rest[0]} mode={rest[1]} />; break;
    case 'errors': view = <ErrorBook />; break;
    case 'stats': view = <Stats />; break;
    case 'print': view = <Print key={rest.join('/')} preset={rest} />; break;
    case 'settings': view = <Settings />; break;
    case 'curricula': view = <Curricula />; break;
    case 'dictionary': view = <Dictionary key={rest.join('/')} q={rest[0]} />; break;
    default: view = <p>404</p>;
  }
  const active = (p: string) => (p === '' ? head === undefined : head === p || (p === 'library' && head === 'char') || (p === '' && head === 'session'));
  const inSession = head === 'session';

  return (
    <div className={`shell ${inSession ? 'focus-mode' : ''}`}>
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <a className="brand" href="#/" onClick={() => setOpen(false)}>
          <span className="brand-mark han">字间</span>
          <span className="brand-sub">Zìjiān</span>
        </a>
        <nav aria-label="Zìjiān">
          {NAV.map((g) => (
            <div key={g.zh} className="nav-group">
              <div className="nav-group-title"><span className="han">{g.zh}</span> <span>{g[lang]}</span></div>
              {g.items.map((n) => (
                <a key={n.path} href={href(n.path)} className={active(n.path) ? 'on' : ''} aria-current={active(n.path) ? 'page' : undefined} onClick={() => setOpen(false)}>
                  <span className="han">{n.zh}</span>
                  <span className="nav-sub">{n[lang]}</span>
                  {n.path === '' && due > 0 && <span className="badge">{due}</span>}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <div className="nav-mode small"><a href={href('curricula')}>{MODES.find((m) => m.id === progress.settings.curriculum)?.zh}</a></div>
        <div className="sidebar-foot small muted">{saving ? '保存中…' : '已保存'}</div>
      </aside>
      <button className="menu-btn" aria-label="menu" onClick={() => setOpen(!open)}>
        <svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" /></svg>
      </button>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      <main className="main">{view}</main>
    </div>
  );
}
