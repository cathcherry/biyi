import { useEffect, useState } from 'react';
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
import MyVocab from './views/MyVocab';
import VocabSession from './views/VocabSession';
import Labs from './views/Labs';
import Portfolio from './views/Photos';
import QuickAdd from './views/QuickAdd';
import Dictionary from './views/Dictionary';
import { MODES } from './data/curriculum';

interface NavItem { path: string; zh: string; pt: string; en: string }
export const NAV: { zh: string; pt: string; en: string; items: NavItem[] }[] = [
  { zh: '学习', pt: 'Estudo', en: 'Study', items: [
    { path: '', zh: '今日学习', pt: 'Estudo de hoje', en: 'Today' },
    { path: 'dictation', zh: '听写', pt: 'Ditado', en: 'Dictation' },
    { path: 'texts', zh: '默写实验室', pt: 'Textos e 默写', en: 'Text lab' },
    { path: 'diagnostic', zh: '写字诊断', pt: 'Diagnóstico', en: 'Diagnosis' },
  ] },
  { zh: '知识库', pt: 'Conhecimento', en: 'Knowledge', items: [
    { path: 'vocab', zh: '我的词库', pt: 'Meu vocabulário', en: 'My vocabulary' },
    { path: 'dictionary', zh: '词典', pt: 'Dicionário', en: 'Dictionary' },
    { path: 'library', zh: '汉字库', pt: 'Caracteres', en: 'Characters' },
    { path: 'grammar', zh: '语法', pt: 'Gramática', en: 'Grammar' },
    { path: 'sentences', zh: '例句库', pt: 'Banco de frases', en: 'Sentence bank' },
  ] },
  { zh: '实验室', pt: 'Laboratórios', en: 'Labs', items: [
    { path: 'labs/compare', zh: '词语辨析', pt: 'Uso e diferenças', en: 'Word distinctions' },
    { path: 'families', zh: '声旁家族', pt: 'Famílias fonéticas', en: 'Phonetic families' },
    { path: 'components', zh: '部首与部件', pt: 'Radicais e componentes', en: 'Radicals & components' },
    { path: 'similar', zh: '易混字', pt: 'Caracteres semelhantes', en: 'Similar characters' },
  ] },
  { zh: '我的记录', pt: 'Meus registros', en: 'My records', items: [
    { path: 'questions', zh: '疑问本', pt: 'Caderno de dúvidas', en: 'Question notebook' },
    { path: 'errors', zh: '错字本', pt: 'Caderno de erros', en: 'Error notebook' },
    { path: 'portfolio', zh: '书写档案', pt: 'Arquivo de escrita', en: 'Handwriting archive' },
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
  const [quick, setQuick] = useState<{ open: boolean; text?: string }>(() => {
    // shared text (e.g. ?text=… from a share action or bookmarklet) opens Quick Add directly
    // shared content (Android share sheet → installed app, or ?text=… links) opens Quick Add directly
    const q = new URLSearchParams(location.search);
    const t = [q.get('text'), q.get('title')].filter(Boolean).join(' ').trim();
    return { open: !!t, text: t || undefined };
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'a') { e.preventDefault(); setQuick({ open: true }); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  const [head, ...rest] = route;
  const due = dueChars(lx, progress).length;

  let view: JSX.Element;
  switch (head) {
    case undefined: view = <Today />; break;
    case 'session': view = <SessionView />; break;
    case 'diagnostic': view = <Diagnostic />; break;
    case 'library': view = <Library />; break;
    case 'char': view = <CharDetail key={rest[0]} c={rest[0]} tab={rest[1]} />; break;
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
    case 'vocab': view = <MyVocab />; break;
    case 'vocab-session': view = <VocabSession />; break;
    case 'labs': view = <Labs key={rest.join('/')} section={rest[0] || 'compare'} id={rest[1]} />; break;
    case 'questions': view = <Labs key={rest.join('/')} section="questions" id={rest[0]} extra={rest[1]} />; break;
    case 'grammar': view = <Labs section="grammar" />; break;
    case 'sentences': view = <Labs section="sentences" />; break;
    case 'portfolio': view = <Portfolio />; break;
    case 'me': view = <MeMenu />; break;
    case 'dictionary': view = <Dictionary key={rest.join('/')} q={rest[0]} />; break;
    default: view = <p>404</p>;
  }
  const active = (p: string) => (p === '' ? head === undefined || head === 'session' : p === 'labs/compare' ? head === 'labs' : head === p || (p === 'library' && head === 'char') || (p === 'vocab' && head === 'vocab-session'));
  const inSession = head === 'session';

  return (
    <div className={`shell ${inSession ? 'focus-mode' : ''}`}>
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <a className="brand" href="#/" onClick={() => setOpen(false)}>
          <span className="brand-mark han">笔忆</span>
          <span className="brand-sub">Bǐyì</span>
        </a>
        <button className="quick-add-btn" onClick={() => { setOpen(false); setQuick({ open: true }); }} title="⌘⇧A / Ctrl+Shift+A">
          <span aria-hidden="true">＋</span><span className="han">快速添加</span><span className="small">{lang === 'pt' ? 'adicionar' : 'quick add'}</span>
        </button>
        <nav aria-label="Bǐyì">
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
      <nav className="bottom-nav" aria-label={lang === 'pt' ? 'Navegação principal' : 'Main navigation'}>
        <a href="#/" className={head === undefined || head === 'session' ? 'on' : ''}><span className="han">学习</span></a>
        <a href={href('dictionary')} className={head === 'dictionary' || head === 'library' || head === 'char' ? 'on' : ''}><span className="han">词库</span></a>
        <button onClick={() => setQuick({ open: true })} className="bn-add" aria-label={lang === 'pt' ? 'Adicionar rápido' : 'Quick add'}><span className="han">添加</span></button>
        <a href={href('vocab')} className={head === 'vocab' || head === 'vocab-session' ? 'on' : ''}><span className="han">复习</span></a>
        <a href={href('me')} className={head === 'me' ? 'on' : ''}><span className="han">我的</span></a>
      </nav>
      {quick.open && <QuickAdd open onClose={() => { setQuick({ open: false }); if (location.search) history.replaceState(null, '', location.pathname + location.hash); }} initial={quick.text} />}
    </div>
  );
}

/** Mobile secondary navigation: every area, grouped. */
function MeMenu() {
  const { lang, progress } = useApp();
  const openQ = Object.values(progress.questions).filter((q) => q.status !== 'resolved').length;
  return (
    <div className="me-menu">
      <h1 className="han">我的 · Bǐyì</h1>
      {NAV.map((g) => (
        <section key={g.zh}>
          <h2><span className="han">{g.zh}</span> <small className="muted">{g[lang]}</small></h2>
          <ul>{g.items.map((n) => <li key={n.path}><a href={href(n.path)}><span className="han">{n.zh}</span> <span className="muted small">{n[lang]}</span>{n.path === 'questions' && openQ > 0 && <span className="badge">{openQ}</span>}</a></li>)}</ul>
        </section>
      ))}
    </div>
  );
}
