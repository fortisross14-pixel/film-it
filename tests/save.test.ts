// Save reliability (audit §12): malformed saves, blocked storage, full storage, compaction,
// IndexedDB with the localStorage copy, migration into IndexedDB, other tabs, export/import.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { newProfile } from '../src/engine/profile';
import { SAVE_KEY, slotKey, compactFilm, exportSave, importSave, load, saveProfile, serialize, validateProfile, type KeyValueStore } from '../src/engine/save';
import { SaveManager } from '../src/ui/persist';
import type { Film, Profile } from '../src/engine/types';
import { premiereProfile } from './helpers';
import { runPremiere, deliverFilm } from '../src/engine/premiere';

function memoryStore(limit = Infinity): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      const used = [...data].reduce((a, [kk, vv]) => a + (kk === k ? 0 : vv.length), 0);
      if (used + v.length > limit) throw Object.assign(new Error('exceeded the quota'), { name: 'QuotaExceededError' });
      data.set(k, v);
    },
    removeItem: (k) => void data.delete(k),
  };
}

function deliveredProfile(): Profile {
  const p0 = premiereProfile('drama', 8000);
  const r = runPremiere(p0);
  if (!r.ok) throw new Error(r.reason);
  const d = deliverFilm(r.profile, 5);
  if (!d.ok) throw new Error(d.reason);
  return d.profile;
}

describe('loading never crashes', () => {
  it('a nested field of the wrong type is a damaged save, not an exception', () => {
    const p = newProfile('M', 1);
    const bad = { ...p, unlocks: { ...p.unlocks, topics: 'oops', genres: 7 }, parked: 'x', talentPacks: { casting: 'many' } };
    expect(() => validateProfile(bad)).not.toThrow();
    const v = validateProfile(bad)!;
    expect(v.unlocks.topics).toEqual([]);
    expect(v.parked).toEqual([]);
    expect(v.talentPacks.casting).toBe(0);
    const worse = { ...p, career: { directorId: 'starterA', grades: 'AB' } };
    expect(() => validateProfile(worse)).not.toThrow();
    expect(validateProfile(worse)).toBeUndefined();
    const store = memoryStore();
    store.setItem(SAVE_KEY, JSON.stringify({ ...p, filmography: [{ film: { scenes: 3 } }, null, 5] }));
    const r = load(store);
    expect(r.status).toBe('ok');
    expect(r.profile!.filmography).toEqual([]);
  });

  it('storage that refuses to be read is reported, not thrown', () => {
    const blocked: KeyValueStore = { getItem: () => { throw new Error('SecurityError'); }, setItem: () => { throw new Error('SecurityError'); }, removeItem: () => { throw new Error('x'); } };
    expect(() => load(blocked)).not.toThrow();
    expect(load(blocked).status).toBe('empty');
    expect(saveProfile(newProfile('B', 1), blocked).ok).toBe(false);
  });
});

describe('a full storage', () => {
  it('room for the save but not its backup: the save is still written', () => {
    const p = newProfile('Q', 1);
    const size = serialize(p).length;
    const store = memoryStore(size * 2 + 200);
    expect(saveProfile(p, store).ok).toBe(true);
    const q = { ...p, money: 5000 };
    expect(saveProfile(q, store).ok).toBe(true);
    expect(load(store).profile!.money).toBe(5000);
  });

  it('clears the backup and old slot saves to make room for the main save', () => {
    const p = newProfile('Q', 1);
    const size = serialize(p).length;
    const store = memoryStore(size * 2 + 100);
    store.setItem('directors-cut:slot:0', 'x'.repeat(size));
    store.setItem(`${SAVE_KEY}:bak`, 'y'.repeat(size));
    expect(saveProfile(p, store).ok).toBe(true);
    expect(store.data.has('directors-cut:slot:0')).toBe(false);
    expect(load(store).status).toBe('ok');
  });

  it('a failed write leaves the existing save intact', () => {
    const p = newProfile('Q', 1);
    const store = memoryStore(serialize(p).length + 10);
    expect(saveProfile(p, store).ok).toBe(true);
    const huge = { ...p, name: 'z'.repeat(serialize(p).length * 2) };
    const r = saveProfile(huge, store);
    expect(r.ok).toBe(false);
    expect(load(store).profile!.name).toBe('Q');
  });
});

describe('compaction', () => {
  it('finished films keep what the record and playback need, and lose the rest', () => {
    const p = deliveredProfile();
    const f = p.filmography[0].film as Film;
    const c = compactFilm(f);
    expect(c.scenes.every((s) => s.takes.length <= 1 && (!s.chosenTakeId || s.takes[0].id === s.chosenTakeId))).toBe(true);
    expect({ ...c.results, awardSeason: undefined }).toEqual({ ...f.results, awardSeason: undefined });
    expect(c.results!.awardSeason!.map((e) => e.nominees.length)).not.toContain(5);
    expect(c.roles).toEqual(f.roles);
    expect(c.ledger.reduce((a, e) => a + e.amount, 0)).toBe(f.ledger.reduce((a, e) => a + e.amount, 0));
    expect(c.shooting).toBeUndefined();
  });

  it('a studio with 500 films stays well under the localStorage limit', () => {
    const p = deliveredProfile();
    const rec = p.filmography[0];
    const big: Profile = { ...p, filmography: Array.from({ length: 500 }, (_, i) => ({ ...rec, film: { ...rec.film, id: `f${i}` } })) };
    const json = serialize(big);
    expect(json.length).toBeLessThan(4_500_000);
    expect(load({ getItem: () => json, setItem: () => {}, removeItem: () => {} }).profile!.filmography).toHaveLength(500);
  });
});

describe('export and import', () => {
  it('round-trips a whole studio', () => {
    const p = deliveredProfile();
    const r = importSave(exportSave(p));
    expect(r.status).toBe('ok');
    expect(r.profile!.filmography).toHaveLength(1);
    expect(importSave('not json').status).toBe('corrupt');
    expect(importSave('{"version":1}').status).toBe('older');
  });
});

describe('IndexedDB store (SaveManager)', () => {
  const fresh = (local = memoryStore(), idb: IDBFactory | null = new IDBFactory()) => ({ local, idb, m: new SaveManager({ idb, local, channel: false }) });

  it('saves into IndexedDB and the localStorage copy, and loads it back', async () => {
    const { m, local, idb } = fresh();
    expect((await m.load()).status).toBe('empty');
    const p = newProfile('I', 1);
    expect((await m.save(p)).kind).toBe('saved');
    expect(local.getItem(SAVE_KEY)).toBeTruthy();
    const again = new SaveManager({ idb, local: null, channel: false });
    const r = await again.load();
    expect(r.status).toBe('ok');
    expect(r.profile!.rev).toBe(1);
  });

  it('keeps saving to IndexedDB when localStorage is full', async () => {
    const { m, idb } = fresh(memoryStore(10));
    const p = newProfile('I', 1);
    expect((await m.save(p)).kind).toBe('saved');
    expect((await m.save({ ...p, money: 777 })).kind).toBe('saved');
    const r = await new SaveManager({ idb, local: null, channel: false }).load();
    expect(r.profile!.money).toBe(777);
  });

  it('moves an old localStorage save into IndexedDB and keeps the copy', async () => {
    const local = memoryStore();
    saveProfile({ ...newProfile('Old', 1), money: 321 }, local);
    const { m, idb } = fresh(local);
    const r = await m.load();
    expect(r.profile!.money).toBe(321);
    expect(local.getItem(SAVE_KEY)).toBeTruthy();
    const fromIdb = await new SaveManager({ idb, local: null, channel: false }).load();
    expect(fromIdb.profile!.money).toBe(321);
  });

  it('never overwrites a newer save made by another tab', async () => {
    const idb = new IDBFactory();
    const a = new SaveManager({ idb, local: null, channel: false });
    const b = new SaveManager({ idb, local: null, channel: false });
    const p = newProfile('T', 1);
    await a.load();
    await b.load();
    expect((await a.save(p)).kind).toBe('saved');
    expect((await b.save({ ...p, money: 1 })).kind).toBe('conflict');
    const r = await new SaveManager({ idb, local: null, channel: false }).load();
    expect(r.profile!.money).toBe(p.money);
  });

  it('falls back to the backup when the main record is damaged', async () => {
    const { m, idb } = fresh(memoryStore(), new IDBFactory());
    const p = newProfile('K', 1);
    await m.save({ ...p, money: 1 });
    await m.save({ ...p, money: 2 });
    // Damage the main record.
    const db = await new Promise<IDBDatabase>((res) => { const r = idb!.open('film-it', 1); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => { const tx = db.transaction('saves', 'readwrite'); tx.objectStore('saves').put({ json: '{"version":8,', rev: 9, savedAt: 0 }, 'main'); tx.oncomplete = () => res(); });
    const r = await new SaveManager({ idb, local: null, channel: false }).load();
    expect(r.status).toBe('fromBackup');
    expect(r.profile!.money).toBe(1);
  });

  it('works without IndexedDB (localStorage only)', async () => {
    const { m, local } = fresh(memoryStore(), null);
    expect((await m.save(newProfile('L', 1))).kind).toBe('saved');
    expect(load(local).status).toBe('ok');
  });

  it('collapses rapid saves and flushes before quitting', async () => {
    const { m, idb } = fresh();
    const p = newProfile('R', 1);
    void m.save({ ...p, money: 1 });
    void m.save({ ...p, money: 2 });
    void m.save({ ...p, money: 3 });
    expect((await m.flush()).kind).toBe('saved');
    const r = await new SaveManager({ idb, local: null, channel: false }).load();
    expect(r.profile!.money).toBe(3);
  });
});

describe('universe slots', () => {
  it('each slot saves and loads on its own; deleting one leaves the others', async () => {
    const idb = new IDBFactory();
    const local = memoryStore();
    const a = new SaveManager({ idb, local, channel: false, slot: 0 });
    const b = new SaveManager({ idb, local, channel: false, slot: 1 });
    const c = new SaveManager({ idb, local, channel: false, slot: 2 });
    expect((await a.save({ ...newProfile('A', 1), name: 'First' })).kind).toBe('saved');
    expect((await b.save({ ...newProfile('B', 2), name: 'Second' })).kind).toBe('saved');
    expect((await c.load()).status).toBe('empty');
    expect((await new SaveManager({ idb, local, channel: false, slot: 0 }).load()).profile!.name).toBe('First');
    expect((await new SaveManager({ idb, local, channel: false, slot: 1 }).load()).profile!.name).toBe('Second');
    expect(local.getItem(slotKey(1))).toBeTruthy();
    await a.erase();
    expect((await new SaveManager({ idb, local, channel: false, slot: 0 }).load()).status).toBe('empty');
    expect((await new SaveManager({ idb, local, channel: false, slot: 1 }).load()).profile!.name).toBe('Second');
  });
});
