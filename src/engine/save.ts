// One permanent save in localStorage: the studio is your whole progress. Storage is
// injectable for tests. Saves from the old 3-slot builds are picked up once (the slot with
// the most films wins) and converted.
//
// Follows the save-systems skill: every save carries an integer version; loading
// refuses newer saves with a message, migrates older ones step by step, validates the
// result, and falls back to the previous save (kept as a backup) if the primary is
// unreadable. Writes report failure (e.g. storage full) instead of throwing.

import type { Career, Contract, Film, GenreId, Profile } from './types';
import { TUNING } from './tuning';
import { DIRECTORS } from './data/directors';
import { SETS } from './data/sets';
import { TOPICS, TOPIC_PACKS } from './data/topics';
import { GENRE_IDS } from './data/genres';
import { UPGRADES } from './data/upgrades';
import { famousRarity } from './data/actors';
import { generateBoard, feeFor } from './contracts';
import { createRng } from './rng';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVE_KEY = 'film-it:save';
/** Universe slots: slot 0 keeps the original keys, so older saves are slot 0. */
export const SLOTS = 3;
export const slotKey = (slot = 0) => (slot ? `${SAVE_KEY}:${slot}` : SAVE_KEY);
/** The 3 slots of older builds. */
const LEGACY_SLOTS = 3;
const legacyKey = (slot: number) => `directors-cut:slot:${slot}`;

function defaultStore(): KeyValueStore | undefined {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

/** Read a key without ever throwing (storage can be blocked, e.g. by privacy settings). */
function safeGet(store: KeyValueStore | undefined, key: string): string | null {
  try {
    return store?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
function safeRemove(store: KeyValueStore | undefined, key: string): void {
  try {
    store?.removeItem(key);
  } catch {
    /* nothing to free */
  }
}

// ---------------- Compaction ----------------

/**
 * A finished film keeps everything its record, playback and career stats need (cast, every
 * scene with the take used, results, grade, poster) and drops what only mattered while it was
 * being made: unused takes, casting tables, the shooting diary and the line-by-line ledger.
 * This keeps a studio with hundreds of films small.
 */
export function compactFilm(f: Film): Film {
  if (f.phase !== 'done') return f;
  const byPhase = new Map<string, number>();
  for (const e of f.ledger) byPhase.set(e.phase, (byPhase.get(e.phase) ?? 0) + e.amount);
  return {
    ...f,
    scenes: f.scenes.map((s) => ({ ...s, takes: s.takes.filter((t) => t.id === s.chosenTakeId) })),
    casting: {},
    rejected: [],
    shooting: undefined,
    // The season's rival lists are only for the ceremony; awardDetails keeps the nominated ones.
    results: f.results?.awardSeason ? { ...f.results, awardSeason: f.results.awardSeason.map(({ nominees: _n, ...e }) => ({ ...e, nominees: [] })) } : f.results,
    postwork: f.postwork ? { ...f.postwork, event: undefined, eventsSeen: [], log: [] } : undefined,
    fullScript: f.fullScript ? { ...f.fullScript, scenes: [] } : undefined,
    ledger: [...byPhase].map(([phase, amount]) => ({ label: `${phase[0].toUpperCase()}${phase.slice(1)}`, amount, phase: phase as Film['phase'] })),
  };
}

export const compactProfile = (p: Profile): Profile => ({
  ...p,
  filmography: p.filmography.map((r) => (r.film.phase === 'done' && (r.film.shooting || r.film.scenes.some((s) => s.takes.length > 1)) ? { ...r, film: compactFilm(r.film) } : r)),
});

/** Turn a profile into the text that is stored: compacted, with its revision. */
export const serialize = (p: Profile): string => JSON.stringify(compactProfile(p));

/**
 * Migrations: MIGRATIONS[v] turns a version-v save into version v+1. Keep every one
 * forever. Versions below FIRST_MIGRATABLE were pre-release test builds with
 * incompatible models (script, casting and careers were redesigned); they cannot be
 * migrated and are reported as such.
 */
type RawSave = Record<string, unknown> & { version: number };
const MIGRATIONS: Record<number, (d: RawSave) => RawSave> = {
  // 6: careers can run side by side; the others are parked.
  5: (d) => ({ ...d, parked: [] }),
  // 7: credits and reputation are gone. Studio money, a career ladder, genres, a roster, talent packs.
  6: migrateTo7,
  // 8: studio upgrades (agencies, post house, composers, marketing).
  7: (d) => ({ ...d, unlocks: { ...(d.unlocks as object), upgrades: [] } }),
  // 9: studio confidence replaces "one F ends the career". Running careers get it from their grades so far.
  8: (d) => {
    const withConf = (c: Career): Career => ({ ...c, confidence: replayConfidence(c.grades ?? []), burnedStudios: c.burnedStudios ?? [] });
    return {
      ...d,
      career: d.career ? withConf(d.career as Career) : undefined,
      parked: ((d.parked as Profile['parked']) ?? []).map((x) => ({ ...x, career: withConf(x.career) })),
    };
  },
};

/** Confidence a career would have from its grades alone. */
export function replayConfidence(grades: Career['grades']): number {
  const C = TUNING.confidence;
  return grades.reduce<number>((v, g) => Math.max(0, Math.min(100, v + (C.byGrade[g] ?? 0))), C.start);
}

type OldCareer = Career & { reputation?: number };
type OldContract = Contract & { rewards: { fee?: number; credits?: number } };

function migrateTo7(d: RawSave): RawSave {
  const careerOf = (c: OldCareer): Career => {
    const { reputation: _r, ...rest } = c as OldCareer & { fStreak?: number };
    delete (rest as { fStreak?: number }).fStreak;
    const level = Math.max(1, Math.min(TUNING.ladder.maxLevel, c.level ?? 1));
    return { ...rest, level, topLevel: level, packsEarned: 0, lastGrade: c.grades?.[c.grades.length - 1] };
  };
  const contractOf = (c: OldContract, level: number): Contract => ({ ...c, level: c.level ?? level, rewards: { fee: c.rewards?.fee ?? feeFor(level, c.difficulty ?? 1) } });
  const rng = createRng(Number(d.seed) || 1);
  const unlocks = d.unlocks as Profile['unlocks'];
  const careers = ((d.careers as OldCareer[]) ?? []).map(careerOf);
  const career = d.career ? careerOf(d.career as OldCareer) : undefined;
  const parked = ((d.parked as { career: OldCareer; activeFilm?: { contract: OldContract } }[]) ?? []).map((x) => {
    const c = careerOf(x.career);
    return {
      career: c,
      contractBoard: generateBoard(rng, { level: c.level, genres: GENRE_IDS }),
      activeFilm: x.activeFilm ? { ...x.activeFilm, contract: contractOf(x.activeFilm.contract, c.level) } : undefined,
    };
  });
  const top = Math.max(1, ...[career, ...careers, ...parked.map((x) => x.career)].filter(Boolean).map((c) => c!.level));
  const genres = GENRE_IDS.filter((g) => TUNING.genres.start.includes(g) || (TUNING.genres.unlockAtLevel[g] ?? 99) <= top);
  const active = d.activeFilm as { contract: OldContract } | undefined;
  const out: RawSave = {
    ...d,
    money: Math.max(0, Math.round(Number(d.credits) || 0)),
    career,
    careers,
    parked,
    unlocks: { ...unlocks, genres: genres as GenreId[] },
    talentPacks: { casting: 0, star: 0 },
    // The old pool becomes your roster. Named stars keep their place in the rarity ladder.
    actorPool: ((d.actorPool as Profile['actorPool']) ?? []).map((a) => ({ ...a, rarity: famousRarity(a.name) ?? (a.rarity === 'epic' || a.rarity === 'legendary' ? 'rare' : a.rarity) })),
    contractBoard: career ? generateBoard(rng, { level: career.level, genres: genres as GenreId[] }) : [],
    activeFilm: active ? { ...active, contract: contractOf(active.contract, career?.level ?? 1) } : undefined,
    seed: rng.state(),
  };
  delete out.credits;
  return out;
}
const FIRST_MIGRATABLE = 5;

export type LoadStatus = 'ok' | 'empty' | 'corrupt' | 'older' | 'newer' | 'fromBackup' | 'migrated';

export interface LoadResult {
  status: LoadStatus;
  profile?: Profile;
  /** Version found in the file, when readable. */
  version?: number;
  message?: string;
}

/** Structural checks plus dropping ids the current content no longer has. */
export function validateProfile(d: unknown): Profile | undefined {
  try {
    return validateUnsafe(d);
  } catch {
    // A field of the wrong shape deep inside: treat the save as damaged, never crash.
    return undefined;
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const arr = <T = any>(x: unknown): T[] => (Array.isArray(x) ? (x as T[]) : []);

function validateUnsafe(d: unknown): Profile | undefined {
  if (!isObj(d)) return undefined;
  const p = d as unknown as Profile;
  const isNum = (n: unknown) => typeof n === 'number' && Number.isFinite(n);
  if (typeof p.name !== 'string' || !isNum(p.seed) || !isNum(p.money) || p.money < 0) return undefined;
  if (!isObj(p.unlocks) || !Array.isArray(p.unlocks.directors) || !Array.isArray(p.unlocks.sets)) return undefined;
  if (!Array.isArray(p.actorPool) || !Array.isArray(p.filmography) || !Array.isArray(p.careers) || !Array.isArray(p.contractBoard)) return undefined;
  // Drop malformed entries rather than refusing the whole studio.
  const actorPool = p.actorPool.filter((a) => isObj(a) && typeof a.id === 'string' && isObj(a.skills) && Array.isArray(a.traits));
  if (!actorPool.length) return undefined;
  const filmography = p.filmography.filter((r) => isObj(r) && isObj(r.film) && Array.isArray(r.film.scenes) && Array.isArray(r.film.roles) && isObj(r.film.contract))
    .map((r) => ({ ...r, film: { ...r.film, ledger: arr(r.film.ledger), scenes: r.film.scenes.filter(isObj).map((s) => ({ ...s, takes: arr(s.takes), beats: arr(s.beats), others: arr(s.others) })) } }));
  const careers = p.careers.filter((c) => isObj(c) && typeof c.directorId === 'string').map((c) => ({ ...c, grades: arr<Career['grades'][number]>(c.grades) }));
  const contractBoard = p.contractBoard.filter((c) => isObj(c) && isObj(c.studio) && Array.isArray(c.hardReqs) && Array.isArray(c.bonusGoals));
  const has = <T extends { id: string }>(list: T[]) => (id: string) => list.some((x) => x.id === id);
  const unlocks = {
    directors: p.unlocks.directors.filter(has(DIRECTORS)),
    sets: p.unlocks.sets.filter(has(SETS)),
    topics: arr<string>(p.unlocks.topics).filter(has(TOPICS)),
    packs: arr<string>(p.unlocks.packs).filter(has(TOPIC_PACKS)),
    genres: arr<GenreId>(p.unlocks.genres).filter((g) => GENRE_IDS.includes(g)),
    upgrades: arr<string>(p.unlocks.upgrades).filter((u) => UPGRADES.some((x) => x.id === u)),
  };
  if (!unlocks.genres.length) unlocks.genres = [...TUNING.genres.start];
  if (!unlocks.directors.length) return undefined;
  if (p.career !== undefined && (!isObj(p.career) || !has(DIRECTORS)(p.career.directorId) || !Array.isArray(p.career.grades))) return undefined;
  if (p.activeFilm !== undefined && (!isObj(p.activeFilm) || !Array.isArray(p.activeFilm.scenes) || !Array.isArray(p.activeFilm.roles) || !isObj(p.activeFilm.contract))) return undefined;
  const parked = arr<Profile['parked'][number]>(p.parked).filter((x) => isObj(x) && isObj(x.career) && has(DIRECTORS)(x.career.directorId) && Array.isArray(x.contractBoard) && Array.isArray(x.career.grades)
    && (x.activeFilm === undefined || (isObj(x.activeFilm) && Array.isArray(x.activeFilm.scenes))));
  const num = (n: unknown) => (isNum(n) ? Math.max(0, n as number) : 0);
  const talentPacks = { casting: num(p.talentPacks?.casting), star: num(p.talentPacks?.star) };
  const directors = isObj(p.directors) ? p.directors : {};
  const franchises = arr<NonNullable<Profile['franchises']>[number]>(p.franchises)
    .filter((f) => isObj(f) && typeof f.id === 'string' && typeof f.name === 'string' && isObj(f.studio) && Array.isArray(f.films) && f.films.length > 0);
  return { ...p, unlocks, parked, talentPacks, actorPool, filmography, careers, contractBoard, directors, franchises: franchises.length ? franchises : undefined, ...(isNum(p.rev) ? { rev: p.rev } : {}) };
}

export function parse(raw: string | null): LoadResult {
  if (!raw) return { status: 'empty' };
  let data: RawSave;
  try {
    data = JSON.parse(raw);
  } catch {
    return { status: 'corrupt', message: 'The save file is damaged.' };
  }
  if (typeof data !== 'object' || data === null || !Number.isInteger(data.version)) {
    return { status: 'corrupt', message: 'The save file has no version.' };
  }
  let v = data.version;
  if (v > TUNING.saveVersion) {
    return { status: 'newer', version: v, message: 'This save is from a newer version of the game.' };
  }
  if (v < FIRST_MIGRATABLE) {
    return { status: 'older', version: v, message: 'This save is from an early test build and cannot be converted.' };
  }
  while (v < TUNING.saveVersion) {
    const step = MIGRATIONS[v];
    if (!step) return { status: 'older', version: data.version, message: `No upgrade from save version ${v}.` };
    try {
      data = { ...step(data), version: v + 1 };
    } catch {
      return { status: 'corrupt', version: data.version, message: 'The save could not be upgraded to this version.' };
    }
    v++;
  }
  const profile = validateProfile(data);
  if (!profile) return { status: 'corrupt', version: data.version, message: 'The save failed its checks.' };
  return { status: 'ok', profile, version: data.version };
}

/** Load the save: primary first, then the backup if the primary is unreadable, then an old slot save. */
export function load(store = defaultStore(), key = SAVE_KEY): LoadResult {
  const primary = parse(safeGet(store, key));
  if (primary.status === 'ok' || primary.status === 'newer') return primary;
  const backup = parse(safeGet(store, `${key}:bak`));
  if (backup.status === 'ok') return { ...backup, status: 'fromBackup', message: `${primary.message} Loaded the previous save instead.` };
  if (primary.status !== 'empty' || key !== SAVE_KEY) return primary;
  return loadLegacy(store);
}

/** The best save from the old 3-slot builds (most films made), converted. */
function loadLegacy(store?: KeyValueStore): LoadResult {
  let best: LoadResult = { status: 'empty' };
  for (let slot = 0; slot < LEGACY_SLOTS; slot++) {
    const r = parse(safeGet(store, legacyKey(slot)));
    if (r.status !== 'ok') continue;
    if (!best.profile || r.profile!.filmography.length > best.profile.filmography.length) best = r;
  }
  return best.profile ? { ...best, status: 'migrated', message: 'Your studio from the old save slots was carried over.' } : best;
}

export const loadProfile = (store = defaultStore()): Profile | undefined => load(store).profile;

export type SaveResult = { ok: true } | { ok: false; reason: string };

const isQuota = (e: unknown) => e instanceof Error && /quota|exceeded/i.test(e.name + e.message);

/** Space that can be given up for the main save: the backup and the old slot saves. */
function freeSpace(store: KeyValueStore, key = SAVE_KEY) {
  safeRemove(store, `${key}:bak`);
  for (let slot = 0; slot < LEGACY_SLOTS; slot++) {
    safeRemove(store, legacyKey(slot));
    safeRemove(store, `${legacyKey(slot)}:bak`);
  }
}

/**
 * Write the save. The main save always comes first: the backup of the previous save is only
 * written when there is room, so a full storage can never stop progress being saved. If the
 * main save does not fit, the backup and old slot saves are cleared and it is tried again.
 * Never throws.
 */
export function saveProfile(p: Profile, store = defaultStore(), key = SAVE_KEY): SaveResult {
  if (!store) return { ok: false, reason: 'Saving is not available in this browser.' };
  let json: string;
  try {
    json = serialize(p);
  } catch {
    return { ok: false, reason: 'The game could not save.' };
  }
  const prev = safeGet(store, key);
  try {
    store.setItem(key, json);
  } catch (e) {
    if (!isQuota(e)) return { ok: false, reason: 'The game could not save.' };
    freeSpace(store, key);
    try {
      store.setItem(key, json);
    } catch {
      return { ok: false, reason: 'Browser storage is full: the game could not save.' };
    }
    return { ok: true };
  }
  if (prev && prev !== json && parse(prev).status === 'ok') {
    try {
      store.setItem(`${key}:bak`, prev);
    } catch {
      // No room for a backup: keep the older one if any. The main save is safe.
    }
  }
  return { ok: true };
}

/** Erase all progress (the old slot saves too). */
export function eraseSave(store = defaultStore(), key = SAVE_KEY): void {
  safeRemove(store, key);
  if (store) freeSpace(store, key);
}

/** The text of a save file to download ("Export"). */
export const exportSave = (p: Profile): string => JSON.stringify({ ...p, exportedAt: Date.now() });

/** Read an exported save file. Same checks as loading (version, migration, validation). */
export function importSave(text: string): LoadResult {
  const r = parse(text);
  return r.status === 'ok' ? { ...r, message: 'Save file imported.' } : r;
}
