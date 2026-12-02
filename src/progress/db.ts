// Persistence: a single progress document in IndexedDB (falls back to localStorage).

import { emptyProgress, DEFAULT_SETTINGS, type Progress } from './model';

const DB_NAME = 'zijian';
const STORE = 'kv';
const KEY = 'progress';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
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
  if (!p || typeof p !== 'object' || typeof p.chars !== 'object' || ![1, 2].includes(p.v)) throw new Error('Formato de backup inválido');
  // v1 → v2: curriculum modes added; progress records are keyed by character and unchanged
  return {
    ...base,
    ...p,
    v: 2,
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
  return new Blob([JSON.stringify({ app: 'zijian', exported: new Date().toISOString(), progress: p }, null, 1)], { type: 'application/json' });
}

export function parseBackup(text: string): Progress {
  const j = JSON.parse(text);
  return normalise(j.progress ?? j);
}

// ---------- restricted (private) dictionary packages ----------
// Stored only in this browser; never part of backups unless explicitly requested.
export interface RestrictedPackage { package: string; version: number; source: Record<string, string>; entries: any[] }
const RKEY = 'restricted:ptdict';
export async function saveRestricted(p: RestrictedPackage) { await idbSet(RKEY, p); }
export async function loadRestricted(): Promise<RestrictedPackage | undefined> { try { return await idbGet<RestrictedPackage>(RKEY); } catch { return undefined; } }
export async function deleteRestricted() { await idbSet(RKEY, undefined); }
