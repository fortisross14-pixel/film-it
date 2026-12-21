// Where the studio is stored. IndexedDB is the main store (large quota, transactional
// writes); localStorage keeps a compact mirror as a second copy and as the fallback for
// browsers without IndexedDB. Every save carries a revision number: a tab never writes over
// a newer save made by another tab, and tabs tell each other when they save.
//
// save-systems skill: write the main save in one transaction with the previous save kept as
// a backup, verify migrations by reading them back, never throw, and report failures so the
// game can keep the progress in memory and offer Retry / Export.

import type { Profile } from '../engine/types';
import { eraseSave, exportSave, load, parse, saveProfile, serialize, slotKey, SLOTS, type KeyValueStore, type LoadResult } from '../engine/save';

const DB_NAME = 'film-it';
const STORE = 'saves';

interface SaveRecord { json: string; rev: number; savedAt: number }

export type SaveStatus = { kind: 'idle' } | { kind: 'saving' } | { kind: 'saved'; at: number } | { kind: 'error'; reason: string } | { kind: 'conflict' };

export interface PersistOptions {
  idb?: IDBFactory | null;
  local?: KeyValueStore | null;
  channel?: boolean;
  /** Universe slot (0–2). Slot 0 uses the original keys. */
  slot?: number;
}

function defaultIdb(): IDBFactory | null {
  try {
    return typeof indexedDB !== 'undefined' ? indexedDB : null;
  } catch {
    return null;
  }
}
function defaultLocal(): KeyValueStore | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

const req = <T>(r: IDBRequest<T>) => new Promise<T>((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

function openDb(idb: IDBFactory): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = idb.open(DB_NAME, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.onblocked = () => rej(new Error('blocked'));
  });
}

const revOf = (r: LoadResult) => r.profile?.rev ?? 0;

export class SaveManager {
  private idb: IDBFactory | null;
  private local: KeyValueStore | null;
  private db?: Promise<IDBDatabase | null>;
  /** Revision of the save this tab loaded or last wrote. */
  private rev = 0;
  private queued?: Profile;
  private running?: Promise<SaveStatus>;
  private chan?: BroadcastChannel;
  private readonly tab = Math.random().toString(36).slice(2);
  readonly slot: number;
  private readonly MAIN: string;
  private readonly BACKUP: string;
  private readonly key: string;
  status: SaveStatus = { kind: 'idle' };
  onStatus?: (s: SaveStatus) => void;

  constructor(o: PersistOptions = {}) {
    this.idb = o.idb === undefined ? defaultIdb() : o.idb;
    this.local = o.local === undefined ? defaultLocal() : o.local;
    this.slot = o.slot ?? 0;
    this.MAIN = this.slot ? `main:${this.slot}` : 'main';
    this.BACKUP = this.slot ? `backup:${this.slot}` : 'backup';
    this.key = slotKey(this.slot);
    if (o.channel !== false && typeof BroadcastChannel !== 'undefined') {
      try {
        this.chan = new BroadcastChannel(`film-it-saves${this.slot ? `:${this.slot}` : ''}`);
        this.chan.onmessage = (e) => {
          const m = e.data as { tab: string; rev: number };
          if (m?.tab !== this.tab && m.rev > this.rev) this.set({ kind: 'conflict' });
        };
      } catch {
        /* single tab only */
      }
    }
  }

  private set(s: SaveStatus) {
    // A conflict sticks: this tab must reload before it may save again.
    if (this.status.kind === 'conflict' && s.kind !== 'conflict') return;
    this.status = s;
    this.onStatus?.(s);
  }

  private database(): Promise<IDBDatabase | null> {
    if (!this.idb) return Promise.resolve(null);
    this.db ??= openDb(this.idb).catch(() => null);
    return this.db;
  }

  private async idbGet(key: string): Promise<SaveRecord | undefined> {
    const db = await this.database();
    if (!db) return undefined;
    try {
      return (await req(db.transaction(STORE, 'readonly').objectStore(STORE).get(key))) as SaveRecord | undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Load the newest readable save: IndexedDB (main, then backup) or the localStorage copy
   * (main, backup, old slot saves). A save found only in localStorage is copied into
   * IndexedDB and read back to check it.
   */
  async load(): Promise<LoadResult & { source?: 'idb' | 'local' }> {
    let local: LoadResult;
    try {
      local = load(this.local ?? undefined, this.key);
    } catch {
      local = { status: 'corrupt', message: 'Browser storage could not be read.' };
    }
    const main = await this.idbGet(this.MAIN);
    let fromIdb = parse(main?.json ?? null);
    if (fromIdb.status !== 'ok' && fromIdb.status !== 'newer') {
      const backup = parse((await this.idbGet(this.BACKUP))?.json ?? null);
      if (backup.status === 'ok') fromIdb = { ...backup, status: 'fromBackup', message: 'The last save was damaged. Loaded the one before it.' };
    }
    if (fromIdb.status === 'newer' || local.status === 'newer') return fromIdb.status === 'newer' ? fromIdb : local;
    const idbOk = !!fromIdb.profile, localOk = !!local.profile;
    if (idbOk && (!localOk || revOf(fromIdb) >= revOf(local))) {
      this.rev = revOf(fromIdb);
      return { ...fromIdb, source: 'idb' };
    }
    if (localOk) {
      this.rev = revOf(local);
      // Copy into IndexedDB and check it reads back. The localStorage copy stays as a second copy.
      const db = await this.database();
      if (db) {
        const r = await this.write(local.profile!, this.rev, true);
        if (r.kind === 'error') return { ...local, source: 'local' };
        const check = parse((await this.idbGet(this.MAIN))?.json ?? null);
        if (check.status !== 'ok') return { ...local, source: 'local' };
      }
      return { ...local, source: 'local' };
    }
    if (fromIdb.status !== 'empty') return fromIdb;
    return local;
  }

  /** The revision the next save of this tab will carry (after load / last save). */
  get revision() { return this.rev; }

  /** Queue a save of this profile. Rapid saves collapse into the latest one. */
  save(p: Profile): Promise<SaveStatus> {
    this.queued = p;
    if (!this.running) this.running = this.drain();
    return this.running;
  }

  /** Wait until everything queued is written. Resolves with the final status. */
  async flush(): Promise<SaveStatus> {
    while (this.running) await this.running;
    return this.status;
  }

  private async drain(): Promise<SaveStatus> {
    try {
      while (this.queued) {
        const p = this.queued;
        this.queued = undefined;
        if (this.status.kind === 'conflict') break;
        this.set({ kind: 'saving' });
        const s = await this.write(p, this.rev + 1, false);
        this.set(s);
      }
      return this.status;
    } finally {
      this.running = undefined;
    }
  }

  /** Write one save with this revision. Refuses (conflict) when another tab saved a newer one. */
  private async write(p: Profile, rev: number, force: boolean): Promise<SaveStatus> {
    const stamped: Profile = { ...p, rev };
    let json: string;
    try {
      json = serialize(stamped);
    } catch {
      return { kind: 'error', reason: 'The game could not save.' };
    }
    const db = await this.database();
    let idbOk = false;
    let error: string | undefined;
    if (db) {
      try {
        const out = await new Promise<'ok' | 'conflict'>((res, rej) => {
          const tx = db.transaction(STORE, 'readwrite');
          const st = tx.objectStore(STORE);
          let result: 'ok' | 'conflict' = 'ok';
          const g = st.get(this.MAIN);
          g.onsuccess = () => {
            const prev = g.result as SaveRecord | undefined;
            if (!force && prev && prev.rev > this.rev) {
              result = 'conflict';
              tx.abort();
              return;
            }
            if (prev && prev.json !== json) st.put(prev, this.BACKUP);
            st.put({ json, rev, savedAt: Date.now() } satisfies SaveRecord, this.MAIN);
          };
          tx.oncomplete = () => res(result);
          tx.onabort = () => (result === 'conflict' ? res('conflict') : rej(tx.error));
          tx.onerror = () => rej(tx.error);
        });
        if (out === 'conflict') return { kind: 'conflict' };
        idbOk = true;
      } catch (e) {
        error = e instanceof Error && /quota/i.test(e.name + e.message) ? 'Browser storage is full: the game could not save.' : 'The game could not save.';
      }
    }
    // The localStorage copy: required when there is no IndexedDB, best effort otherwise.
    let localOk = false;
    if (this.local) {
      const r = saveProfile(stamped, this.local, this.key);
      localOk = r.ok;
      if (!r.ok && !idbOk) error = r.reason;
    } else if (!db) {
      error = 'Saving is not available in this browser.';
    }
    if (!idbOk && !localOk) return { kind: 'error', reason: error ?? 'The game could not save.' };
    this.rev = rev;
    try {
      this.chan?.postMessage({ tab: this.tab, rev });
    } catch {
      /* other tabs will see the revision when they next save */
    }
    return { kind: 'saved', at: Date.now() };
  }

  /** Erase everything (both stores). */
  async erase(): Promise<void> {
    const db = await this.database();
    if (db) {
      try {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(this.MAIN);
        tx.objectStore(STORE).delete(this.BACKUP);
        await new Promise<void>((res) => { tx.oncomplete = () => res(); tx.onerror = () => res(); });
      } catch {
        /* nothing stored */
      }
    }
    eraseSave(this.local ?? undefined, this.key);
    this.rev = 0;
    this.status = { kind: 'idle' };
  }

  /** Accept an imported studio: it replaces the stored one on the next save. */
  adopt(p: Profile) {
    this.rev = Math.max(this.rev, p.rev ?? 0);
    if (this.status.kind === 'conflict') this.status = { kind: 'idle' };
  }
}

const managers = new Map<number, SaveManager>();
let active = 0;
/** The save manager of a universe slot (one per slot per tab). */
export const slotSaves = (slot: number) => {
  let m = managers.get(slot);
  if (!m) managers.set(slot, (m = new SaveManager({ slot })));
  return m;
};
/** The save manager of the universe being played. */
export const saves = () => slotSaves(active);
/** Switch the universe being played (from the title screen). */
export function selectSlot(slot: number) { active = Math.max(0, Math.min(SLOTS - 1, slot)); }
export const activeSlot = () => active;

/** Download the studio as a JSON file. */
export function downloadSave(p: Profile) {
  const blob = new Blob([exportSave(p)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const d = new Date();
  a.href = url;
  a.download = `film-it-studio-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Ask the player for a save file and read it. */
export function pickSaveFile(): Promise<string | null> {
  return new Promise((res) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) return res(null);
      f.text().then(res, () => res(null));
    };
    input.click();
  });
}
