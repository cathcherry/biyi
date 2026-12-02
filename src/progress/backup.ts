// Complete ZIP backup: manifest + progress document + media blobs (+ annotations inside the progress).
// Restricted dictionary packages are never included.

import JSZip from 'jszip';
import { allMediaIds, getMedia, normalise, putMedia } from './db';
import { SCHEMA_VERSION, type Progress } from './model';

export async function exportZip(p: Progress): Promise<Blob> {
  const zip = new JSZip();
  const ids = await allMediaIds();
  let mediaCount = 0;
  for (const id of ids) {
    if (!p.media[id]) continue; // orphan blobs are not exported
    const b = await getMedia(id);
    if (b) { zip.file(`media/${id}.jpg`, b); mediaCount++; }
  }
  zip.file('progress.json', JSON.stringify(p));
  zip.file('manifest.json', JSON.stringify({
    app: 'biyi', kind: 'full-backup', schema: SCHEMA_VERSION, exported: new Date().toISOString(),
    counts: { characters: Object.keys(p.chars).length, items: Object.keys(p.items).length, questions: Object.keys(p.questions).length, media: mediaCount },
    note: 'Personal data. Restricted dictionary packages are not included.',
  }, null, 1));
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export async function importZip(file: Blob): Promise<{ progress: Progress; media: number }> {
  const zip = await JSZip.loadAsync(file);
  const manifest = zip.file('manifest.json');
  const prog = zip.file('progress.json');
  if (!manifest || !prog) throw new Error('ZIP sem manifest.json/progress.json');
  const m = JSON.parse(await manifest.async('string'));
  if (m.app !== 'biyi' && m.app !== 'zijian') throw new Error('não é um backup do Bǐyì'); // 'zijian' = backups made before the rename
  const progress = normalise(JSON.parse(await prog.async('string')));
  let media = 0;
  for (const f of Object.values(zip.files)) {
    const mm = f.name.match(/^media\/(.+)\.jpg$/);
    if (!mm) continue;
    await putMedia(mm[1], await f.async('blob')); // idempotent: same id overwrites, never duplicates
    media++;
  }
  return { progress, media };
}

const csvCell = (v: unknown) => { const s = v === undefined || v === null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function toCSV(rows: Record<string, unknown>[]): Blob {
  if (!rows.length) return new Blob([''], { type: 'text/csv' });
  const cols = Object.keys(rows[0]);
  const lines = [cols.join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))];
  return new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
}
