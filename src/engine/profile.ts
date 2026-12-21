// Profile creation and film start.

import type { Contract, Film, Profile } from './types';
import { createRng, makeId } from './rng';
import { TUNING } from './tuning';
import { BILLING_FOR } from './script';
import { DIRECTORS } from './data/directors';
import { STARTER_SET_IDS } from './data/sets';
import { TOPIC_PACKS } from './data/topics';
import { FILM_TITLE_PARTS } from './data/studios';
import { generateStartRoster } from './data/actors';
import { generateBoard, legacyOffer } from './contracts';
import { activePerks, masteryBonus } from './reputation';

export function newProfile(name: string, seed = Date.now() >>> 0): Profile {
  const rng = createRng(seed);
  const starterDirectors = DIRECTORS.filter((d) => d.unlock.kind === 'start').map((d) => d.id);
  const starterPack = TOPIC_PACKS.find((p) => p.id === 'starter')!;
  const base: Profile = {
    version: TUNING.saveVersion,
    name,
    createdAt: Date.now(),
    seed,
    money: TUNING.startingMoney,
    careers: [],
    parked: [],
    unlocks: {
      directors: starterDirectors,
      topics: [...starterPack.topicIds],
      packs: ['starter'],
      sets: [...STARTER_SET_IDS],
      genres: [...TUNING.genres.start],
      upgrades: [],
    },
    talentPacks: { casting: 0, star: 0 },
    directors: Object.fromEntries(starterDirectors.map((id) => [id, { id, level: 1, films: 0 }])),
    actorPool: generateStartRoster(rng),
    contractBoard: [],
    filmography: [],
  };
  base.seed = rng.state();
  return base;
}

/** Run a function with the profile's RNG and store the advanced state back. */
export function withRng<T>(p: Profile, fn: (rng: ReturnType<typeof createRng>) => T): { profile: Profile; value: T } {
  const rng = createRng(p.seed);
  const value = fn(rng);
  return { profile: { ...p, seed: rng.state() }, value };
}

/** New briefs for the active career, at its level, in the genres you have opened. No career → no board. */
export function refreshBoard(p: Profile): Profile {
  if (!p.career) return { ...p, contractBoard: [] };
  const c = p.career;
  const { profile, value } = withRng(p, (rng) => generateBoard(rng, {
    level: c.level, lastGrade: c.lastGrade, genres: p.unlocks.genres, avoidStudios: c.burnedStudios,
    mastery: c.mastery, perks: activePerks(c),
    lastTitle: p.filmography.filter((r) => r.careerId === c.id).at(-1)?.film.title,
    films: c.films, confidence: c.confidence, commercialRep: c.rep?.commercial, pastCareers: p.careers.filter((x) => x.id !== c.id && x.status !== 'active').length,
    lastFlagship: p.filmography.filter((r) => r.careerId === c.id).at(-1)?.film.contract.tag === 'flagship',
    franchises: p.franchises,
  }));
  // A lasting franchise may come back (any career), in place of the second brief at your level.
  let board = value;
  let next = profile;
  if (p.franchises?.length && c.films >= TUNING.legacy.minCareerFilms) {
    const exclude = [...board.map((x) => x.franchiseRef?.id ?? ''), p.activeFilm?.franchise?.id ?? '',
      ...p.parked.map((x) => x.activeFilm?.franchise?.id ?? '')];
    const r = withRng(profile, (rng) => legacyOffer(rng, p.franchises!, c.level, exclude));
    next = r.profile;
    if (r.value) {
      const i = board.findIndex((x, k) => k > 0 && x.tag === 'match' && !x.franchiseRef);
      board = i >= 0 ? board.map((x, k) => (k === i ? r.value! : x)) : [...board, r.value];
    }
  }
  return { ...next, contractBoard: board };
}

export type StartResult = { ok: true; profile: Profile } | { ok: false; reason: string };

/**
 * Accept a contract. In a career the career's director profile directs it; without a career
 * (sandbox / tests) a director id must be given. The film starts in the Script phase.
 */
export function startFilm(p: Profile, contractId: string, directorIdArg?: string): StartResult {
  if (p.activeFilm) return { ok: false, reason: 'A film is already in production' };
  if (p.career && directorIdArg && directorIdArg !== p.career.directorId) return { ok: false, reason: 'This career has its own director' };
  const directorId = p.career?.directorId ?? directorIdArg;
  if (!directorId) return { ok: false, reason: 'Start a career first' };
  const contract = p.contractBoard.find((c) => c.id === contractId);
  if (!contract) return { ok: false, reason: 'Contract not on the board' };
  if (contract.locked) return { ok: false, reason: `Reach level ${contract.level} to take this one` };
  if (!p.unlocks.directors.includes(directorId)) return { ok: false, reason: 'Director is locked' };

  const { profile, value: film } = withRng(p, (rng): Film => ({
    id: makeId('film', rng),
    title: contract.title ?? `${rng.pick(FILM_TITLE_PARTS.first)} ${rng.pick(FILM_TITLE_PARTS.second)}`,
    contract: structuredClone(contract) as Contract,
    posterKey: contract.id,
    directorId,
    directorName: p.career?.name ?? p.name,
    directorLevel: p.directors[directorId]?.level ?? 1,
    careerId: p.career?.id,
    masteryBonus: masteryBonus(p.career, contract.genre),
    perks: activePerks(p.career),
    upgrades: [...p.unlocks.upgrades],
    franchise: contract.franchiseRef ? { ...contract.franchiseRef } : contract.sequelOf ? { name: contract.sequelOf.franchise, number: contract.sequelOf.number } : undefined,
    phase: 'script',
    runtime: contract.runtime,
    // A sequel brings its characters back.
    roles: (contract.sequelOf?.characters ?? []).map((c, i) => ({ id: `role${i + 1}`, name: c.name, type: c.type, billing: BILLING_FOR[c.type], ...(c.persona ? { persona: { ...c.persona } } : {}) })),
    scenes: [],
    music: 'none',
    ledger: [],
    calendar: { shootWeeks: 0, postWeeks: 0 },
    casting: {},
    rejected: [],
    fillerShot: false,
  }));
  return {
    ok: true,
    profile: { ...profile, activeFilm: film, contractBoard: p.contractBoard.filter((c) => c.id !== contractId) },
  };
}

/** Walk away from the film in production. The contract is lost. */
export function abandonFilm(p: Profile): Profile {
  return { ...p, activeFilm: undefined };
}
