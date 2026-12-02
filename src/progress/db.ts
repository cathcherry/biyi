// Persistence: a single progress document in IndexedDB (falls back to localStorage).

import { emptyProgress, DEFAULT_SETTINGS, type Progress } from './model';

// storage keys keep the project's original name so existing data stays readable after the rename
const DB_NAME = 'zijian';
const STORE = 'kv';
const KEY = 'progress';
const MEDIA = 'media';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      // v2 of the database: binary media (handwriting photos, screenshots), kept apart from the progress document
      if (!db.objectStoreNames.contains(MEDIA)) db.createObjectStore(MEDIA);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const r = tx.objectStore(STORE).get(key);
    r.onsuccess = () => resolve(r.result as T);
    r.onerror = () => reject(r.error);
  });
}

export async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Validates and migrates a stored/backup progress document to the current schema. */
export function normalise(p: any): Progress {
  const base = emptyProgress();
  if (!p || typeof p !== 'object' || typeof p.chars !== 'object' || ![1, 2, 3].includes(p.v)) throw new Error('Formato de backup inválido');
  // v1 → v2: curriculum modes added; v2 → v3: personal knowledge layer (new empty collections).
  // Character progress records are keyed by the character and never rewritten by migrations.
  return {
    ...base,
    ...p,
    v: 3,
    items: p.items || {}, encounters: p.encounters || {}, questions: p.questions || {}, comparisons: p.comparisons || {},
    grammar: p.grammar || {}, sentences: p.sentences || {}, media: p.media || {},
    collections: p.collections || base.collections,
    settings: { ...DEFAULT_SETTINGS, ...(p.settings || {}) },
    daily: p.daily || {}, texts: p.texts || {}, userTexts: p.userTexts || [], confusions: p.confusions || {},
    diag: p.diag || {}, lists: p.lists || [],
  };
}

export async function loadProgress(): Promise<Progress> {
  try {
    const p = await idbGet<Progress>(KEY);
    if (p) return normalise(p);
  } catch {
    try {
      const raw = localStorage.getItem('zijian-progress');
      if (raw) return normalise(JSON.parse(raw));
    } catch { /* ignore */ }
  }
  return emptyProgress();
}

export async function saveProgress(p: Progress): Promise<void> {
  try {
    await idbSet(KEY, p);
  } catch {
    try { localStorage.setItem('zijian-progress', JSON.stringify(p)); } catch { /* storage unavailable */ }
  }
}

export function exportBackup(p: Progress): Blob {
  return new Blob([JSON.stringify({ app: 'biyi', exported: new Date().toISOString(), progress: p }, null, 1)], { type: 'application/json' });
}

export function parseBackup(text: string): Progress {
  const j = JSON.parse(text);
  return normalise(j.progress ?? j);
}

// ---------- restricted (private) dictionary packages ----------
// Stored only in this browser, one key per source; never part of backups.
export interface RestrictedPackage { package: string; version: number; source: Record<string, string>; entries: any[] }
const LEGACY = 'restricted:ptdict';
const INDEX = 'restricted:index';
async function index(): Promise<string[]> { try { return (await idbGet<string[]>(INDEX)) || []; } catch { return []; } }
export async function saveRestricted(p: RestrictedPackage) {
  const id = p.source.id || 'pkg';
  await idbSet('restricted:' + id, p);
  const ids = await index();
  if (!ids.includes(id)) await idbSet(INDEX, [...ids, id]);
}
export async function listRestricted(): Promise<RestrictedPackage[]> {
  const out: RestrictedPackage[] = [];
  try {
    const legacy = await idbGet<RestrictedPackage>(LEGACY);
    if (legacy) out.push(legacy);
    for (const id of await index()) {
      const p = await idbGet<RestrictedPackage>('restricted:' + id);
      if (p && !out.some((x) => x.source.id === p.source.id)) out.push(p);
    }
  } catch { /* storage unavailable */ }
  return out;
}
/** All private packages merged into one virtual package (entries keep their dir: pt-zh, zh-pt, zh-en). */
export async function loadRestricted(): Promise<RestrictedPackage | undefined> {
  const all = await listRestricted();
  if (!all.length) return undefined;
  return { package: 'zijian-restricted-dictionary', version: 1, source: { title: all.map((p) => p.source.title).join(' + '), authors: all.map((p) => p.source.authors).join('; '), publisher: '', rights: all.map((p) => p.source.rights).join(' ') }, entries: all.flatMap((p) => p.entries.map((e) => ({ ...e, src: p.source.id }))) };
}
export async function deleteRestricted(id?: string) {
  if (!id) { await idbSet(LEGACY, undefined); for (const x of await index()) await idbSet('restricted:' + x, undefined); await idbSet(INDEX, []); return; }
  if (id === 'whitlam-davies-2012') await idbSet(LEGACY, undefined);
  await idbSet('restricted:' + id, undefined);
  await idbSet(INDEX, (await index()).filter((x) => x !== id));
}

// ---------- media blobs ----------
export async function putMedia(id: string, blob: Blob): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA, 'readwrite');
    tx.objectStore(MEDIA).put(blob, id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
export async function getMedia(id: string): Promise<Blob | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const r = db.transaction(MEDIA, 'readonly').objectStore(MEDIA).get(id);
    r.onsuccess = () => resolve(r.result as Blob | undefined);
    r.onerror = () => reject(r.error);
  });
}
export async function deleteMedia(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(MEDIA, 'readwrite');
    tx.objectStore(MEDIA).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
export async function allMediaIds(): Promise<string[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const r = db.transaction(MEDIA, 'readonly').objectStore(MEDIA).getAllKeys();
    r.onsuccess = () => resolve(r.result as string[]);
    r.onerror = () => reject(r.error);
  });
}

/** Storage usage estimate (for quota warnings). */
export async function storageEstimate(): Promise<{ usage: number; quota: number } | null> {
  try { const e = await navigator.storage?.estimate?.(); return e ? { usage: e.usage || 0, quota: e.quota || 0 } : null; } catch { return null; }
}
