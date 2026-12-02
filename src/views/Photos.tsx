// Photographic handwriting archive: capture, annotation, worksheet regions, timelines, comparison, portfolio.
// Images are re-encoded locally (canvas) — this strips EXIF/location metadata — and stored as blobs in
// IndexedDB; only small thumbnails live in the progress document. Nothing leaves the device.

import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { useApp } from '../progress/AppContext';
import { deleteMedia, getMedia, putMedia } from '../progress/db';
import { uid, type Annotation, type MediaMeta, type MediaRegion } from '../progress/knowledge';
import type { Attempt } from '../progress/model';
import { CharLink, Empty, href, PageHead, Tabs } from '../components/ui';
import { Glyph } from '../components/Glyph';
import { Modal } from '../components/Modal';
import { ERROR_BY_ID } from '../pedagogy/errors';
import { MODE_LABEL } from './Session';

const MAX_SIDE = 2200; // keeps fine strokes legible while limiting storage

export async function processImage(file: Blob, rotate = 0): Promise<{ blob: Blob; thumb: string; w: number; h: number }> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const sw = Math.round(bmp.width * scale), sh = Math.round(bmp.height * scale);
  const rot = ((rotate % 360) + 360) % 360;
  const [w, h] = rot % 180 ? [sh, sw] : [sw, sh];
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.translate(w / 2, h / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(bmp, -sw / 2, -sh / 2, sw, sh);
  const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', 0.9));
  const t = document.createElement('canvas');
  const ts = 240 / Math.max(w, h);
  t.width = Math.round(w * ts); t.height = Math.round(h * ts);
  t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height);
  return { blob, thumb: t.toDataURL('image/jpeg', 0.7), w, h };
}

const urlCache = new Map<string, string>();
export function useMediaUrl(id?: string) {
  const [url, setUrl] = useState<string | null | undefined>(id ? urlCache.get(id) : undefined);
  useEffect(() => {
    if (!id || urlCache.has(id)) { setUrl(id ? urlCache.get(id) : undefined); return; }
    let alive = true;
    getMedia(id).then((b) => {
      if (!alive) return;
      if (!b) { setUrl(null); return; }
      const u = URL.createObjectURL(b);
      urlCache.set(id, u);
      setUrl(u);
    }).catch(() => alive && setUrl(null));
    return () => { alive = false; };
  }, [id]);
  return url;
}

export function MediaImage({ id, region, className, alt }: { id: string; region?: MediaRegion; className?: string; alt: string }) {
  const { progress, L } = useApp();
  const url = useMediaUrl(id);
  const meta = progress.media[id];
  if (url === null) return <div className={`media-missing ${className || ''}`}>{L('imagem indisponível', 'image unavailable')}</div>;
  if (!url) return meta ? <img className={className} src={meta.thumb} alt={alt} /> : <div className={`media-missing ${className || ''}`}>…</div>;
  if (region && meta) {
    // crop via background positioning (no duplicated image data)
    return (
      <div className={`region-crop ${className || ''}`} role="img" aria-label={alt}
        style={{ aspectRatio: `${region.w * meta.w} / ${region.h * meta.h}`, backgroundImage: `url(${url})`, backgroundSize: `${100 / region.w}% ${100 / region.h}%`, backgroundPosition: `${region.w >= 1 ? 0 : (region.x / (1 - region.w)) * 100}% ${region.h >= 1 ? 0 : (region.y / (1 - region.h)) * 100}%` }} />
    );
  }
  return <img className={className} src={url} alt={alt} />;
}

/** 拍照记录 — capture or pick a photo, preview, rotate, retake; returns the media id. */
export function PhotoCapture({ onSaved, label, chars }: { onSaved: (id: string | undefined) => void; label: string; chars?: string[] }) {
  const { update, L } = useApp();
  const cam = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [rot, setRot] = useState(0);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string | undefined>();
  const [err, setErr] = useState('');
  const onFile = (f?: File) => {
    if (!f) return; // camera cancelled
    if (!f.type.startsWith('image/')) { setErr(L('Arquivo não é uma imagem.', 'Not an image file.')); return; }
    setErr(''); setFile(f); setRot(0);
    setPreview(URL.createObjectURL(f));
  };
  const save = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const { blob, thumb, w, h } = await processImage(file, rot);
      const id = uid();
      await putMedia(id, blob);
      const meta: MediaMeta = { id, type: 'image/jpeg', w, h, size: blob.size, thumb, created: Date.now(), caption: chars?.join('') };
      update((p) => ({ ...p, media: { ...p.media, [id]: meta } }));
      setSaved(id); onSaved(id); setFile(null);
    } catch (e: any) {
      setErr(L('Não foi possível salvar a foto (espaço do navegador esgotado?): ', 'Could not save the photo (browser storage full?): ') + (e?.message || e));
    } finally { setBusy(false); }
  };
  return (
    <div className="photo-capture">
      {!file && !saved && (
        <div className="row gap-s wrap">
          <button type="button" className="btn" onClick={() => cam.current?.click()}>📷 {label}</button>
          <button type="button" className="btn ghost small" onClick={() => pick.current?.click()}>{L('escolher da galeria', 'choose from gallery')}</button>
        </div>
      )}
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = ''; }} />
      {file && preview && (
        <div className="photo-preview">
          <img src={preview} alt={L('pré-visualização', 'preview')} style={{ transform: `rotate(${rot}deg)` }} />
          <div className="row gap-s wrap">
            <button type="button" className="btn ghost small" onClick={() => setRot(rot - 90)}>⟲</button>
            <button type="button" className="btn ghost small" onClick={() => setRot(rot + 90)}>⟳</button>
            <button type="button" className="btn ghost small" onClick={() => { setFile(null); cam.current?.click(); }}>{L('refazer', 'retake')}</button>
            <button type="button" className="btn ghost small" onClick={() => setFile(null)}>{L('cancelar', 'cancel')}</button>
            <button type="button" className="btn primary small" disabled={busy} onClick={save}>{busy ? '…' : L('usar esta foto', 'use this photo')}</button>
          </div>
        </div>
      )}
      {saved && <p className="small ok-text" role="status">✓ {L('foto anexada', 'photo attached')} <button type="button" className="btn ghost small" onClick={() => { setSaved(undefined); onSaved(undefined); }}>{L('remover', 'remove')}</button></p>}
      {err && <p className="warn small" role="alert">{err}</p>}
    </div>
  );
}

// ---------------- annotation & region editor ----------------

type Tool = 'circle' | 'arrow' | 'box' | 'text' | 'region';

export function MediaEditor({ id, onClose }: { id: string; onClose: () => void }) {
  const { lx, progress, update, L } = useApp();
  const meta = progress.media[id];
  const url = useMediaUrl(id);
  const [tool, setTool] = useState<Tool>('circle');
  const [color, setColor] = useState('#c0392b');
  const [draft, setDraft] = useState<{ x: number; y: number; x2: number; y2: number } | null>(null);
  const [regionChar, setRegionChar] = useState('');
  const svg = useRef<SVGSVGElement>(null);
  if (!meta) return null;
  const anns = meta.annotations || [];
  const regs = meta.regions || [];
  const pt = (e: RPointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const saveMeta = (m: Partial<MediaMeta>) => update((p) => ({ ...p, media: { ...p.media, [id]: { ...p.media[id], ...m } } }));
  const up = () => {
    if (!draft) return;
    const d = draft; setDraft(null);
    if (Math.abs(d.x2 - d.x) < 0.005 && Math.abs(d.y2 - d.y) < 0.005 && tool !== 'text') return;
    if (tool === 'region') {
      const reg: MediaRegion = { id: uid(), x: Math.min(d.x, d.x2), y: Math.min(d.y, d.y2), w: Math.abs(d.x2 - d.x), h: Math.abs(d.y2 - d.y), c: [...regionChar][0] || undefined };
      saveMeta({ regions: [...regs, reg] });
      return;
    }
    let text: string | undefined;
    if (tool === 'text') { text = prompt(L('Texto da anotação', 'Annotation text')) || undefined; if (!text) return; }
    const a: Annotation = { id: uid(), kind: tool, x: d.x, y: d.y, x2: d.x2, y2: d.y2, text, color };
    saveMeta({ annotations: [...anns, a] });
  };
  return (
    <Modal open onClose={onClose} title={L('Anotar foto', 'Annotate photo')} wide>
      <div className="toolbar">
        <div className="chips" role="group" aria-label={L('Ferramenta', 'Tool')}>
          {([['circle', '◯'], ['arrow', '→'], ['box', '▭'], ['text', 'T'], ['region', L('região → caractere', 'region → character')]] as [Tool, string][]).map(([t, lab]) => (
            <button key={t} className={`chip ${tool === t ? 'on' : ''}`} aria-pressed={tool === t} onClick={() => setTool(t)}>{lab}</button>
          ))}
        </div>
        {tool !== 'region' && <label className="inline">{L('cor', 'colour')} <input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label>}
        {tool === 'region' && <label className="inline">{L('caractere da região', 'region character')} <input className="han" style={{ width: 60 }} value={regionChar} onChange={(e) => setRegionChar(e.target.value)} placeholder="境" /></label>}
      </div>
      <p className="muted small">{tool === 'region' ? L('Arraste um retângulo em volta de um caractere da folha. A imagem é guardada uma vez; a região só guarda coordenadas.', 'Drag a rectangle around one character on the sheet. The image is stored once; regions only store coordinates.') : L('Arraste sobre a foto para marcar. As anotações ficam separadas da imagem original.', 'Drag over the photo to mark. Annotations are stored separately from the original image.')}</p>
      <div className="annot-wrap" style={{ aspectRatio: `${meta.w} / ${meta.h}` }}>
        {url && <img src={url} alt="" draggable={false} />}
        <svg ref={svg} viewBox="0 0 1 1" preserveAspectRatio="none" className="annot-svg"
          onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); const p = pt(e); setDraft({ x: p.x, y: p.y, x2: p.x, y2: p.y }); }}
          onPointerMove={(e) => draft && setDraft({ ...draft, ...(() => { const p = pt(e); return { x2: p.x, y2: p.y }; })() })}
          onPointerUp={up}>
          <AnnotationShapes anns={anns} />
          {regs.map((r) => <g key={r.id}><rect x={r.x} y={r.y} width={r.w} height={r.h} className="region-rect" vectorEffect="non-scaling-stroke" /></g>)}
          {draft && <rect x={Math.min(draft.x, draft.x2)} y={Math.min(draft.y, draft.y2)} width={Math.abs(draft.x2 - draft.x)} height={Math.abs(draft.y2 - draft.y)} className="draft-rect" vectorEffect="non-scaling-stroke" />}
        </svg>
      </div>
      {(anns.length > 0 || regs.length > 0) && (
        <ul className="annot-list small">
          {anns.map((a) => <li key={a.id}>{a.kind}{a.text ? `: ${a.text}` : ''} <button className="btn ghost small" onClick={() => saveMeta({ annotations: anns.filter((x) => x.id !== a.id) })}>{L('apagar', 'delete')}</button></li>)}
          {regs.map((r) => <li key={r.id}>{L('região', 'region')} {r.c ? <CharLink c={r.c} /> : <i>{L('sem caractere', 'no character')}</i>}
            <input className="han" style={{ width: 50 }} defaultValue={r.c || ''} aria-label={L('caractere', 'character')} onBlur={(e) => saveMeta({ regions: regs.map((x) => (x.id === r.id ? { ...x, c: [...e.target.value][0] || undefined } : x)) })} />
            {r.c && lx.byChar.has(r.c) && <a className="small" href={href('char/' + r.c + '/writing')}>{L('abrir 书写记录', 'open 书写记录')}</a>}
            <button className="btn ghost small" onClick={() => saveMeta({ regions: regs.filter((x) => x.id !== r.id) })}>{L('apagar', 'delete')}</button></li>)}
        </ul>
      )}
      <label>{L('Legenda', 'Caption')}<input defaultValue={meta.caption || ''} onBlur={(e) => saveMeta({ caption: e.target.value })} /></label>
    </Modal>
  );
}

function AnnotationShapes({ anns }: { anns: Annotation[] }) {
  return (
    <>
      <defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke" /></marker></defs>
      {anns.map((a) => {
        const st = { stroke: a.color || '#c0392b', fill: 'none', strokeWidth: 3 } as const;
        if (a.kind === 'circle') return <ellipse key={a.id} cx={(a.x + (a.x2 ?? a.x)) / 2} cy={(a.y + (a.y2 ?? a.y)) / 2} rx={Math.abs((a.x2 ?? a.x) - a.x) / 2} ry={Math.abs((a.y2 ?? a.y) - a.y) / 2} {...st} vectorEffect="non-scaling-stroke" />;
        if (a.kind === 'box') return <rect key={a.id} x={Math.min(a.x, a.x2 ?? a.x)} y={Math.min(a.y, a.y2 ?? a.y)} width={Math.abs((a.x2 ?? a.x) - a.x)} height={Math.abs((a.y2 ?? a.y) - a.y)} {...st} vectorEffect="non-scaling-stroke" />;
        if (a.kind === 'arrow') return <line key={a.id} x1={a.x} y1={a.y} x2={a.x2} y2={a.y2} {...st} markerEnd="url(#ah)" vectorEffect="non-scaling-stroke" />;
        return <foreignObject key={a.id} x={a.x} y={a.y} width="0.4" height="0.08"><div className="annot-text" style={{ color: a.color }}>{a.text}</div></foreignObject>;
      })}
    </>
  );
}

export function AnnotatedImage({ id, region, className }: { id: string; region?: MediaRegion; className?: string }) {
  const { progress } = useApp();
  const meta = progress.media[id];
  if (region) return <MediaImage id={id} region={region} className={className} alt={region.c || ''} />;
  return (
    <div className={`annot-wrap static ${className || ''}`} style={meta ? { aspectRatio: `${meta.w} / ${meta.h}` } : undefined}>
      <MediaImage id={id} alt={meta?.caption || ''} />
      {meta?.annotations?.length ? <svg viewBox="0 0 1 1" preserveAspectRatio="none" className="annot-svg"><AnnotationShapes anns={meta.annotations} /></svg> : null}
    </div>
  );
}

// ---------------- per-character timeline (书写记录) ----------------

interface Evidence { t: number; a?: Attempt; mediaId?: string; region?: MediaRegion }

export function useCharEvidence(c: string): Evidence[] {
  const { progress } = useApp();
  return useMemo(() => {
    const out: Evidence[] = [];
    for (const a of progress.chars[c]?.log || []) out.push({ t: a.t, a, mediaId: a.media?.id, region: a.media?.region ? progress.media[a.media.id]?.regions?.find((r) => r.id === a.media!.region) : undefined });
    // worksheet regions assigned to this character that are not tied to an attempt
    for (const m of Object.values(progress.media)) for (const r of m.regions || []) if (r.c === c && !out.some((e) => e.region?.id === r.id)) out.push({ t: m.created, mediaId: m.id, region: r });
    return out.sort((x, y) => y.t - x.t);
  }, [progress.chars[c], progress.media, c]);
}

export function CharWriting({ c }: { c: string }) {
  const { L, lang } = useApp();
  const ev = useCharEvidence(c);
  const [view, setView] = useState<'timeline' | 'gallery' | 'list'>('timeline');
  const [filter, setFilter] = useState<'all' | 'ok' | 'bad' | 'assisted' | 'photo'>('all');
  const [cmp, setCmp] = useState<Evidence[]>([]);
  const [edit, setEdit] = useState<string | null>(null);
  const list = ev.filter((e) => filter === 'all' || (filter === 'photo' ? !!e.mediaId : filter === 'ok' ? (e.a?.g ?? 0) >= 3 : filter === 'bad' ? e.a && e.a.g <= 2 : !!(e.a?.cued || e.a?.hints?.length)));
  const photos = ev.filter((e) => e.mediaId);
  const toggleCmp = (e: Evidence) => setCmp((x) => (x.includes(e) ? x.filter((y) => y !== e) : [...x, e].slice(-2)));
  return (
    <section className="char-writing">
      <div className="toolbar">
        <Tabs value={view} onChange={setView} options={[{ id: 'timeline', label: L('Linha do tempo', 'Timeline') }, { id: 'gallery', label: L('Galeria', 'Gallery') }, { id: 'list', label: L('Lista', 'List') }]} />
        <select value={filter} onChange={(e) => setFilter(e.target.value as any)} aria-label={L('Filtro', 'Filter')}>
          <option value="all">{L('todas as tentativas', 'all attempts')}</option><option value="ok">{L('corretas', 'correct')}</option><option value="bad">{L('com erro', 'with errors')}</option><option value="assisted">{L('com pista', 'assisted')}</option><option value="photo">{L('com foto', 'with photo')}</option>
        </select>
        {photos.length >= 2 && <button className="btn small" onClick={() => setCmp([photos[photos.length - 1], photos[0]])}>{L('Primeira × última foto', 'First × latest photo')}</button>}
      </div>
      {!list.length && <Empty>{L('Nenhum registro de escrita ainda. Use “拍照记录” nas sessões para guardar fotos das suas tentativas.', 'No writing records yet. Use “拍照记录” in sessions to keep photos of your attempts.')}</Empty>}
      {cmp.length === 2 && <CompareView a={cmp[0]} b={cmp[1]} c={c} onClose={() => setCmp([])} />}
      {view === 'gallery' ? (
        <div className="photo-grid">{list.filter((e) => e.mediaId).map((e, i) => (
          <figure key={i} className={cmp.includes(e) ? 'sel' : ''}>
            <button className="fig-btn" onClick={() => toggleCmp(e)} aria-pressed={cmp.includes(e)} aria-label={L('selecionar para comparar', 'select to compare')}><AnnotatedImage id={e.mediaId!} region={e.region} /></button>
            <figcaption className="small">{new Date(e.t).toLocaleDateString()} {e.a && <span className={e.a.g >= 3 ? 'ok-text' : 'warn'}>{e.a.g >= 3 ? '✓' : '✗'}</span>} <button className="btn ghost small" onClick={() => setEdit(e.mediaId!)}>{L('anotar', 'annotate')}</button></figcaption>
          </figure>
        ))}</div>
      ) : (
        <ol className={`timeline ${view}`}>
          {list.map((e, i) => (
            <li key={i} className={e.a ? (e.a.g >= 3 ? 'ok' : 'bad') : ''}>
              <time>{new Date(e.t).toLocaleString(lang === 'pt' ? 'pt-BR' : 'en-GB', { dateStyle: 'medium', timeStyle: view === 'list' ? undefined : 'short' })}</time>
              <div className="tl-body">
                {e.a && <p><b>{(e.a.e || []).map((x) => ERROR_BY_ID[x]?.[lang]).join(' · ')}</b> <span className="muted small">{MODE_LABEL[e.a.mode]?.[lang] || e.a.mode}{e.a.word ? ` · ${e.a.word}` : ''}{e.a.cued || e.a.hints?.length ? ` · ${L('com pista', 'assisted')}` : ''}</span></p>}
                {e.a && (e.a.wrote || e.a.conf || e.a.note) && <p className="small">{[e.a.wrote && `${L('escrevi', 'wrote')}: ${e.a.wrote}`, e.a.conf && `↔ ${e.a.conf}`, e.a.note].filter(Boolean).join(' · ')}</p>}
                {view === 'timeline' && e.mediaId && (
                  <div className="tl-photo">
                    <AnnotatedImage id={e.mediaId} region={e.region} />
                    <div className="row gap-s"><button className="btn ghost small" onClick={() => toggleCmp(e)} aria-pressed={cmp.includes(e)}>{cmp.includes(e) ? L('✓ comparar', '✓ compare') : L('comparar', 'compare')}</button><button className="btn ghost small" onClick={() => setEdit(e.mediaId!)}>{L('anotar / regiões', 'annotate / regions')}</button></div>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {edit && <MediaEditor id={edit} onClose={() => setEdit(null)} />}
    </section>
  );
}

/** 书写对比 — two attempts side by side or overlaid, with a standard reference. */
export function CompareView({ a, b, c, onClose }: { a: Evidence; b: Evidence; c: string; onClose: () => void }) {
  const { L } = useApp();
  const [mode, setMode] = useState<'side' | 'overlay'>('side');
  const [op, setOp] = useState(0.5);
  const [zoom, setZoom] = useState(1);
  const label = (e: Evidence) => `${new Date(e.t).toLocaleDateString()} ${e.a ? (e.a.g >= 3 ? '✓' : '✗') : ''}`;
  return (
    <div className="compare panel">
      <div className="toolbar">
        <h3>书写对比</h3>
        <div className="chips"><button className={`chip ${mode === 'side' ? 'on' : ''}`} onClick={() => setMode('side')}>{L('lado a lado', 'side by side')}</button><button className={`chip ${mode === 'overlay' ? 'on' : ''}`} onClick={() => setMode('overlay')}>{L('sobreposição', 'overlay')}</button></div>
        <label className="inline">zoom <input type="range" min={1} max={3} step={0.1} value={zoom} onChange={(e) => setZoom(+e.target.value)} /></label>
        {mode === 'overlay' && <label className="inline">{L('opacidade', 'opacity')} <input type="range" min={0} max={1} step={0.05} value={op} onChange={(e) => setOp(+e.target.value)} /></label>}
        <button className="btn ghost small" onClick={onClose}>✕</button>
      </div>
      {mode === 'side' ? (
        <div className="compare-side">
          {[a, b].map((e, i) => <figure key={i}><div className="zoom-box"><div style={{ transform: `scale(${zoom})`, transformOrigin: 'center' }}><AnnotatedImage id={e.mediaId!} region={e.region} /></div></div><figcaption className="small">{label(e)}</figcaption></figure>)}
          <figure><div className="zoom-box ref"><Glyph c={c} size={200} grid="mi" /></div><figcaption className="small">{L('referência', 'reference')}</figcaption></figure>
        </div>
      ) : (
        <div className="compare-overlay zoom-box">
          <div style={{ transform: `scale(${zoom})` }}>
            <AnnotatedImage id={a.mediaId!} region={a.region} />
            <div className="overlay-top" style={{ opacity: op }}><AnnotatedImage id={b.mediaId!} region={b.region} /></div>
          </div>
          <p className="small muted">{label(a)} / {label(b)}</p>
        </div>
      )}
    </div>
  );
}

// ---------------- portfolio (书写成长档案) ----------------

export default function Portfolio() {
  const { lx, progress, update, L } = useApp();
  const [edit, setEdit] = useState<string | null>(null);
  const [upload, setUpload] = useState(0);
  const media = Object.values(progress.media).sort((a, b) => b.created - a.created);
  const totalMB = media.reduce((s, m) => s + m.size, 0) / 1e6;
  // characters whose latest attempt succeeded after earlier failures (improvement evidence)
  const improved = Object.entries(progress.chars).filter(([, p]) => (p.log?.length || 0) >= 2 && p.log!.some((a) => a.g <= 2) && p.log![p.log!.length - 1].g >= 3).map(([c]) => c);
  const delayed = Object.entries(progress.chars).filter(([, p]) => (p.log || []).some((a, i, arr) => i > 0 && a.g >= 3 && a.t - arr[i - 1].t > 7 * 86_400_000)).map(([c]) => c);
  const remove = async (id: string) => {
    if (!confirm(L('Apagar esta foto? As tentativas continuam registradas, sem a imagem.', 'Delete this photo? The attempts remain recorded, without the image.'))) return;
    await deleteMedia(id);
    update((p) => {
      const { [id]: _, ...rest } = p.media;
      return { ...p, media: rest };
    });
  };
  return (
    <>
      <PageHead zh="书写成长档案" sub={L(`Arquivo pessoal de escrita · ${media.length} fotos · ${totalMB.toFixed(1)} MB neste navegador`, `Personal handwriting archive · ${media.length} photos · ${totalMB.toFixed(1)} MB in this browser`)} />
      <section className="panel">
        <h3>{L('Fotografar uma folha inteira', 'Photograph a whole worksheet')}</h3>
        <p className="small muted">{L('Depois, em “anotar / regiões”, marque cada caractere da folha: a foto é guardada uma vez e cada região aparece no 书写记录 do caractere.', 'Then, in “annotate / regions”, mark each character on the sheet: the photo is stored once and each region shows in that character’s 书写记录.')}</p>
        <PhotoCapture key={upload} label={L('fotografar folha', 'photograph sheet')} onSaved={(id) => { if (id) { setEdit(id); setUpload(upload + 1); } }} />
      </section>
      <section className="grid-2">
        <div><h3>{L('Melhoraram (erro antes, acerto agora)', 'Improved (error before, correct now)')} <span className="count">{improved.length}</span></h3><div className="charrow small">{improved.slice(0, 80).map((c) => <CharLink key={c} c={c} className="cell" />)}</div></div>
        <div><h3>{L('Lembrados após ≥ 7 dias', 'Recalled after ≥ 7 days')} <span className="count">{delayed.length}</span></h3><div className="charrow small">{delayed.slice(0, 80).map((c) => <CharLink key={c} c={c} className="cell" />)}</div></div>
      </section>
      <h2>{L('Todas as fotos', 'All photos')}</h2>
      {!media.length && <Empty>{L('Nenhuma foto ainda.', 'No photos yet.')}</Empty>}
      <div className="photo-grid">
        {media.map((m) => (
          <figure key={m.id}>
            <img src={m.thumb} alt={m.caption || ''} loading="lazy" />
            <figcaption className="small">
              <span className="han">{m.caption}</span> {new Date(m.created).toLocaleDateString()}
              {m.regions?.length ? <> · {m.regions.length} {L('regiões', 'regions')}: {m.regions.filter((r) => r.c).map((r) => <CharLink key={r.id} c={r.c!} />)}</> : null}
              <span className="row gap-s"><button className="btn ghost small" onClick={() => setEdit(m.id)}>{L('anotar / regiões', 'annotate / regions')}</button><button className="btn ghost small" onClick={() => remove(m.id)}>{L('apagar', 'delete')}</button></span>
            </figcaption>
          </figure>
        ))}
      </div>
      {edit && <MediaEditor id={edit} onClose={() => setEdit(null)} />}
      {void lx}
    </>
  );
}
