import { useEffect, useRef, useState } from 'react';
import { useApp } from '../progress/AppContext';
import { CharLink, download, href, LevelPicker, PageHead, useStartSession } from '../components/ui';
import { buildCustomSession } from '../pedagogy/session';
import { MODES } from '../data/curriculum';
import { exportBackup, parseBackup } from '../progress/db';
import { exportZip, importZip, toCSV } from '../progress/backup';
import { chineseVoices, onVoices, speak } from '../audio/tts';
import { emptyProgress, type Settings as S } from '../progress/model';
import { isHan } from '../data/store';

export default function Settings() {
  const { lx, progress, update, L } = useApp();
  const start = useStartSession();
  const s = progress.settings;
  const set = <K extends keyof S>(k: K, v: S[K]) => update((p) => ({ ...p, settings: { ...p.settings, [k]: v } }));
  const [voices, setVoices] = useState(chineseVoices());
  useEffect(() => { const off = onVoices(() => setVoices(chineseVoices())); return () => { off(); }; }, []);
  const file = useRef<HTMLInputElement>(null);
  const listFile = useRef<HTMLInputElement>(null);
  const zipFile = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');

  const importBackup = async (f: File) => {
    try {
      const p = parseBackup(await f.text());
      if (!confirm(L('Substituir todo o progresso atual pelo backup?', 'Replace all current progress with the backup?'))) return;
      update(() => p);
      setMsg(L(`Backup importado: ${Object.keys(p.chars).length} caracteres com progresso.`, `Backup imported: ${Object.keys(p.chars).length} characters with progress.`));
    } catch (e: any) { setMsg(L('Erro ao importar: ', 'Import error: ') + (e?.message || e)); }
  };

  const importList = async (f: File) => {
    const txt = await f.text();
    // accepts HSK-style TSV (word first column), CSV, or one word per line
    const words = txt.replace(/^﻿/, '').split(/\r?\n/).map((l) => l.split(/[\t,;]/)[0].trim()).filter((w) => [...w].some(isHan));
    const chars = [...new Set(words.flatMap((w) => [...w].filter(isHan)))];
    const inLib = chars.filter((c) => lx.byChar.has(c));
    const missing = chars.filter((c) => !lx.byChar.has(c));
    update((p) => ({ ...p, lists: [...p.lists, { id: 'l' + Date.now(), name: f.name.replace(/\.\w+$/, ''), chars: inLib, missing, created: Date.now() }] }));
    setMsg(L(`Lista importada: ${words.length} palavras, ${chars.length} caracteres únicos (${inLib.length} na biblioteca, ${missing.length} fora).`, `List imported: ${words.length} words, ${chars.length} unique characters (${inLib.length} in the library, ${missing.length} outside).`));
  };

  return (
    <>
      <PageHead zh="设置" sub={L('Configurações', 'Settings')} />
      <section className="settings">
        <h2>{L('Estudo', 'Study')}</h2>
        <label>{L('Currículo', 'Curriculum')}<select value={s.curriculum} onChange={(e) => set('curriculum', e.target.value as S['curriculum'])}>
          {MODES.map((m) => <option key={m.id} value={m.id}>{m.zh} — {m[s.lang]}</option>)}
        </select></label>
        <p className="muted small">{L('Muda níveis, filtros e recomendações; não apaga nem duplica progresso. ', 'Changes levels, filters and recommendations; never resets or duplicates progress. ')}<a href={href('curricula')}>{L('Comparar currículos', 'Compare curricula')}</a></p>
        <label>{L('Níveis HSK estudados', 'HSK levels studied')}<LevelPicker value={s.levels} onChange={(v) => v.length && set('levels', v)} /></label>
        <p className="muted small">{L('No HSK 3.0, o nível “7–9” é uma única faixa, como no padrão oficial.', 'In HSK 3.0, “7–9” is a single band, as in the official standard.')}</p>
        <label>{L('Meta diária (itens por sessão)', 'Daily goal (items per session)')}<input type="number" min={5} max={300} value={s.dailyGoal} onChange={(e) => set('dailyGoal', Number(e.target.value))} /></label>
        <label>{L('Caracteres novos por dia', 'New characters per day')}<input type="number" min={0} max={50} value={s.newPerDay} onChange={(e) => set('newPerDay', Number(e.target.value))} /></label>
        <label>{L('Máximo de revisões por sessão', 'Maximum reviews per session')}<input type="number" min={5} max={500} value={s.maxReviews} onChange={(e) => set('maxReviews', Number(e.target.value))} /></label>
        <label>{L('Intensidade', 'Intensity')}<select value={s.intensity} onChange={(e) => set('intensity', e.target.value as S['intensity'])}>
          <option value="light">{L('Leve — menos frases completas', 'Light — fewer whole sentences')}</option>
          <option value="normal">{L('Normal', 'Normal')}</option>
          <option value="intense">{L('Intensa — mais ditado e frases completas', 'Intense — more dictation and whole sentences')}</option>
        </select></label>
        <label>{L('Exposição na memorização visual (segundos)', 'Visual memorisation exposure (seconds)')}<input type="number" min={2} max={30} value={s.visualSeconds} onChange={(e) => set('visualSeconds', Number(e.target.value))} /></label>
        <div>
          <span>{L('Famílias prioritárias', 'Priority families')}: </span>
          {s.priorityFamilies.length ? s.priorityFamilies.map((f) => <a key={f} className="chip han" href={href('families/' + f)}>{f}</a>) : <span className="muted">{L('nenhuma — marque em 声旁家族', 'none — mark them in 声旁家族')}</span>}
        </div>

        <h2>{L('Áudio', 'Audio')}</h2>
        <label>{L('Voz em mandarim', 'Mandarin voice')}<select value={s.ttsVoice || ''} onChange={(e) => set('ttsVoice', e.target.value || undefined)}>
          <option value="">{L('Automática', 'Automatic')}</option>
          {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}
        </select></label>
        {!voices.length && <p className="warn small">{L('Nenhuma voz chinesa disponível neste navegador/sistema.', 'No Chinese voice available in this browser/system.')}</p>}
        <label>{L('Velocidade', 'Speed')} {s.ttsRate.toFixed(2)}<input type="range" min={0.4} max={1.3} step={0.05} value={s.ttsRate} onChange={(e) => set('ttsRate', Number(e.target.value))} /></label>
        <label className="inline"><input type="checkbox" checked={s.showPinyinInDictation} onChange={(e) => set('showPinyinInDictation', e.target.checked)} /> {L('Mostrar pinyin nos ditados', 'Show pinyin in dictation')}</label>
        <button className="btn" onClick={() => speak('保护环境是每个人的责任。', { rate: s.ttsRate, voice: s.ttsVoice })}>{L('Testar voz', 'Test voice')}</button>

        <h2>{L('Uso offline e instalação', 'Offline use and installation')}</h2>
        <OfflinePanel />

        <h2>{L('Interface', 'Interface')}</h2>
        <label>{L('Idioma de apoio', 'Support language')}<select value={s.lang} onChange={(e) => set('lang', e.target.value as S['lang'])}><option value="pt">Português</option><option value="en">English</option></select></label>
        <label>{L('Tema', 'Theme')}<select value={s.theme} onChange={(e) => set('theme', e.target.value as S['theme'])}><option value="auto">{L('Automático (sistema)', 'Automatic (system)')}</option><option value="light">{L('Claro (papel)', 'Light (paper)')}</option><option value="dark">{L('Escuro', 'Dark')}</option></select></label>

        <h2>{L('Dados', 'Data')}</h2>
        <div className="row gap-s wrap">
          <button className="btn primary" onClick={() => download(`biyi-backup-${new Date().toISOString().slice(0, 10)}.json`, exportBackup(progress))}>{L('Exportar backup', 'Export backup')}</button>
          <button className="btn" onClick={() => file.current?.click()}>{L('Importar backup', 'Import backup')}</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && importBackup(e.target.files[0])} />
          <button className="btn" onClick={() => listFile.current?.click()}>{L('Importar lista de vocabulário (HSK / TSV / TXT)', 'Import vocabulary list (HSK / TSV / TXT)')}</button>
          <input ref={listFile} type="file" accept=".txt,.tsv,.csv" hidden onChange={(e) => e.target.files?.[0] && importList(e.target.files[0])} />
          <button className="btn" onClick={async () => { setMsg(L('Gerando ZIP…', 'Building ZIP…')); download(`biyi-completo-${new Date().toISOString().slice(0, 10)}.zip`, await exportZip(progress)); setMsg(L('Backup completo (com fotos) gerado.', 'Full backup (with photos) created.')); }}>{L('Backup completo (ZIP com fotos)', 'Full backup (ZIP with photos)')}</button>
          <button className="btn" onClick={() => zipFile.current?.click()}>{L('Restaurar ZIP', 'Restore ZIP')}</button>
          <input ref={zipFile} type="file" accept=".zip,application/zip" hidden onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            try { const r = await importZip(f); if (!confirm(L(`Restaurar backup com ${Object.keys(r.progress.chars).length} caracteres, ${Object.keys(r.progress.items).length} itens e ${r.media} fotos? Isso substitui o progresso atual.`, `Restore backup with ${Object.keys(r.progress.chars).length} characters, ${Object.keys(r.progress.items).length} items and ${r.media} photos? This replaces current progress.`))) return; update(() => r.progress); setMsg(L('Backup restaurado.', 'Backup restored.')); }
            catch (err: any) { setMsg(L('Erro ao restaurar: ', 'Restore error: ') + (err?.message || err)); }
            e.target.value = '';
          }} />
          <button className="btn ghost" onClick={() => download('biyi-vocabulario.csv', toCSV(Object.values(progress.items).map((i) => ({ form: i.form, pinyin: i.py, gloss: i.gloss, kind: i.kind, provisional: i.provisional ? 'yes' : '', collections: (i.collections || []).join(' '), ...Object.fromEntries(Object.entries(i.k).map(([c, v]) => ['k_' + c, v])), added: new Date(i.added).toISOString() }))))}>CSV {L('vocabulário', 'vocabulary')}</button>
          <button className="btn ghost" onClick={() => download('biyi-caracteres.csv', toCSV(Object.entries(progress.chars).map(([c, p]) => ({ char: c, diag: p.diag, attempts: p.n, fails: p.fails, correct_days: p.correctDays?.length || 0, interval_days: p.srs?.ivl, next_due: p.srs ? new Date(p.srs.due).toISOString() : '' }))))}>CSV {L('caracteres', 'characters')}</button>
          <button className="btn danger" onClick={() => confirm(L('Apagar TODO o progresso? Exporte um backup antes.', 'Erase ALL progress? Export a backup first.')) && update((p) => ({ ...emptyProgress(), settings: p.settings, collections: p.collections }))}>{L('Apagar progresso', 'Erase progress')}</button>
        </div>
        {msg && <p>{msg}</p>}
        {progress.lists.length > 0 && (
          <>
            <h3>{L('Listas importadas', 'Imported lists')}</h3>
            {progress.lists.map((l) => (
              <details key={l.id}>
                <summary>{l.name} · {l.chars.length} {L('caracteres', 'characters')}{l.missing.length ? ` · ${l.missing.length} ${L('fora da biblioteca', 'outside library')}` : ''}</summary>
                <div className="charrow small">{l.chars.map((c) => <CharLink key={c} c={c} className="cell" />)}</div>
                {l.missing.length > 0 && <p className="small han">{l.missing.join('')}</p>}
                <button className="btn small" onClick={() => start(buildCustomSession(lx, progress, l.chars.filter((c) => !progress.chars[c]?.srs || progress.chars[c]!.srs!.due <= Date.now()).slice(0, 40), 'list:' + l.id, l.name))}>{L('Treinar (até 40 pendentes)', 'Train (up to 40 pending)')}</button>
                <button className="btn ghost small" onClick={() => update((p) => ({ ...p, lists: p.lists.filter((x) => x.id !== l.id) }))}>{L('remover', 'remove')}</button>
              </details>
            ))}
          </>
        )}
        <p className="muted small">{L('O progresso fica salvo neste navegador (IndexedDB). Exporte backups regularmente para não perder dados ou para usar em outro dispositivo.', 'Progress is stored in this browser (IndexedDB). Export backups regularly to avoid data loss or to move to another device.')}</p>

        <h2>{L('Sobre os dados', 'About the data')}</h2>
        <ul className="small">
          <li>{L(`Vocabulário: listas oficiais HSK 2.0 (2012), ${lx.meta.counts.words} palavras; ${lx.meta.counts.charsCumulative[5]} caracteres únicos no HSK 1–5, ${lx.meta.counts.chars} com HSK 6.`, `Vocabulary: official HSK 2.0 (2012) lists, ${lx.meta.counts.words} words; ${lx.meta.counts.charsCumulative[5]} unique characters in HSK 1–5, ${lx.meta.counts.chars} incl. HSK 6.`)}</li>
          <li>{L('Decomposição, radicais, etimologia e traços: Make Me a Hanzi (Arphic Public License / LGPL).', 'Decomposition, radicals, etymology and strokes: Make Me a Hanzi (Arphic Public License / LGPL).')}</li>
          <li>{L('Leituras, formas tradicionais e definições em inglês: CC-CEDICT (CC BY-SA 4.0).', 'Readings, traditional forms and English definitions: CC-CEDICT (CC BY-SA 4.0).')}</li>
          <li>{L('Glosas em português, frases, textos e notas de radicais/confusões: conteúdo criado para o projeto (ver DATA_SOURCES.md).', 'Portuguese glosses, sentences, texts and radical/confusion notes: authored for this project (see DATA_SOURCES.md).')}</li>
          <li>{L(`Gerado em ${new Date(lx.meta.built).toLocaleString()}.`, `Built on ${new Date(lx.meta.built).toLocaleString()}.`)}</li>
        </ul>
      </section>
    </>
  );
}

function OfflinePanel() {
  const { lx, L } = useApp();
  const [state, setState] = useState<{ done: number; failed: number; total: number; finished?: boolean } | null>(null);
  const [usage, setUsage] = useState<string>('');
  const sw = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  useEffect(() => { navigator.storage?.estimate?.().then((e) => setUsage(`${((e.usage || 0) / 1e6).toFixed(1)} MB / ${((e.quota || 0) / 1e9).toFixed(1)} GB`)).catch(() => {}); }, [state?.finished]);
  const run = async () => {
    const reg = await navigator.serviceWorker?.ready;
    if (!reg?.active) { setState({ done: 0, failed: 1, total: 0, finished: true }); return; }
    const files = ['chars', 'words', 'families', 'components', 'similar', 'sentences', 'texts', 'meta', 'curricula', 'productivity', 'cedict-lite', 'report'].map((f) => `./data/${f}.json`);
    const strokes = [...new Set([...lx.chars.map((e) => e.c), ...Object.keys(lx.components)])].map((c) => `./strokes/${encodeURIComponent(c)}.json`);
    const urls = [...files, ...strokes].map((u) => new URL(u, location.href).href);
    const ch = new MessageChannel();
    ch.port1.onmessage = (ev) => setState(ev.data);
    reg.active.postMessage({ type: 'precache', urls }, [ch.port2]);
    setState({ done: 0, failed: 0, total: urls.length });
  };
  return (
    <div>
      <p className="small">{L('Depois da primeira visita, o app abre sem internet. Para estudar offline qualquer caractere (ordem dos traços incluída), baixe os dados uma vez (~25 MB).', 'After the first visit the app opens offline. To study any character offline (stroke order included), download the data once (~25 MB).')}</p>
      <p className="small">{L('Instalar no celular: Android/Chrome → menu ⋮ → “Instalar app” (depois ele aparece em “Compartilhar” para mandar textos direto ao 快速添加); iPhone/Safari → Compartilhar → “Adicionar à Tela de Início”.', 'Install on phone: Android/Chrome → ⋮ menu → “Install app” (it then appears in “Share” to send text straight to 快速添加); iPhone/Safari → Share → “Add to Home Screen”.')}</p>
      {!sw ? <p className="warn small">{L('Este navegador não suporta uso offline.', 'This browser does not support offline use.')}</p> : (
        <div className="row gap-s wrap">
          <button className="btn" onClick={run} disabled={!!state && !state.finished}>{L('Baixar dados para uso offline', 'Download data for offline use')}</button>
          {state && <span className="small" role="status">{state.total ? `${state.done}/${state.total}` : ''}{state.failed ? ` · ${state.failed} ${L('falhas', 'failed')}` : ''}{state.finished ? (state.total ? ' ✓' : L(' — o modo offline só funciona no site publicado (não no servidor de desenvolvimento).', ' — offline mode only works on the published site (not the dev server).')) : ''}</span>}
          {usage && <span className="small muted">{L('Armazenamento usado: ', 'Storage used: ')}{usage}</span>}
        </div>
      )}
    </div>
  );
}
