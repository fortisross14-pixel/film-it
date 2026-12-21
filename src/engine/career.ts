// Careers: pick a director profile and climb the ladder (levels 1–10) over up to 10 films.
// Each grade moves the level (A +2, B +1, C +1, D holds, F −2) and the studios' confidence in
// the director. A flop costs confidence and that studio stops calling; only a run of
// failures (confidence below the floor after a D or F) ends a career. Comebacks happen.
// The fee goes to the studio's money; a B or an A also earns a talent pack. Reaching new
// levels opens genres for every career.

import type { Career, Film, GenreId, Grade, ParkedCareer, Profile, TalentPackId } from './types';
import { TUNING } from './tuning';
import { makeId } from './rng';
import { effectiveBoxOfficeTarget } from './marketing';
import { withRng, refreshBoard } from './profile';
import { grantTalentPack, unlockGenresForLevel } from './progression';
import { directorById, randomDirectorName } from './data/directors';
import { activePerks, ambitionById, updateStory } from './reputation';

export type CareerResult = { ok: true; profile: Profile } | { ok: false; reason: string };
const fail = (reason: string): CareerResult => ({ ok: false, reason });
const C = () => TUNING.career;

/** Every running career: the loaded one first, then the parked ones. */
export function runningCareers(p: Profile): ParkedCareer[] {
  const loaded = p.career ? [{ career: p.career, contractBoard: p.contractBoard, activeFilm: p.activeFilm }] : [];
  return [...loaded, ...p.parked];
}

/** Put the loaded career on hold (back to the studio). */
export function parkCareer(p: Profile): Profile {
  if (!p.career) return p;
  const slot: ParkedCareer = { career: p.career, contractBoard: p.contractBoard, activeFilm: p.activeFilm };
  return { ...p, career: undefined, contractBoard: [], activeFilm: undefined, parked: [...p.parked, slot] };
}

/** Load a running career (parking whichever was loaded). */
export function enterCareer(p: Profile, careerId: string): CareerResult {
  if (p.career?.id === careerId) return { ok: true, profile: p };
  const q = parkCareer(p);
  const slot = q.parked.find((x) => x.career.id === careerId);
  if (!slot) return fail('No such career');
  return {
    ok: true,
    profile: { ...q, career: slot.career, contractBoard: slot.contractBoard, activeFilm: slot.activeFilm, parked: q.parked.filter((x) => x !== slot) },
  };
}

/** Start a new career (parking the loaded one). Up to TUNING.career.maxCareers run at once, one per director. */
export function startCareer(p: Profile, directorId: string, now = Date.now(), name?: string, ambition?: string): CareerResult {
  if (!p.unlocks.directors.includes(directorId)) return fail('That profile is locked');
  const running = runningCareers(p);
  if (running.length >= C().maxCareers) return fail(`Up to ${C().maxCareers} careers at once: retire one first`);
  if (running.some((x) => x.career.directorId === directorId)) return fail('That director already has a career running');
  p = parkCareer(p);
  const { profile, value: [id, randomName] } = withRng(p, (rng) => [makeId('career', rng), randomDirectorName(rng)] as const);
  const career: Career = {
    id, name: name?.trim() || randomName, directorId, startedAt: now, status: 'active', level: 1, topLevel: 1, films: 0, earnings: 0,
    grades: [], nominations: 0, wins: 0, boxOffice: 0, packsEarned: 0, confidence: TUNING.confidence.start, burnedStudios: [],
    mastery: {}, titles: [], activeTitles: [], ...(ambitionById(ambition) ? { ambition } : {}),
  };
  const directors = { ...p.directors, [directorId]: { ...(p.directors[directorId] ?? { id: directorId, films: 0 }), id: directorId, level: 1 } };
  return { ok: true, profile: refreshBoard({ ...profile, career, directors }) };
}

function endCareer(p: Profile, status: Career['status'], now: number): Profile {
  const ended: Career = { ...p.career!, status, endedAt: now };
  return { ...p, career: undefined, careers: [...p.careers, ended], contractBoard: [] };
}

/** Stop a career early (frees its slot). */
export function retireCareer(p: Profile, now = Date.now()): CareerResult {
  if (!p.career) return fail('No career to retire');
  if (p.activeFilm) return fail('Finish or abandon the film in production first');
  return { ok: true, profile: endCareer(p, 'retired', now) };
}

export const levelAfter = (level: number, grade: Grade) =>
  Math.max(1, Math.min(TUNING.ladder.maxLevel, level + TUNING.ladder.climb[grade]));

export interface FilmOutcome {
  /** The industry stopped hiring this director: the career is over. */
  fired: boolean;
  confidenceFrom: number;
  confidenceTo: number;
  /** Why confidence moved ("A grade +15", "Box office hit +5"…). */
  confidenceWhy: { text: string; delta: number }[];
  /** The studio that stopped working with this director after a flop. */
  burnedStudio?: string;
  /** Career titles earned with this film. */
  newTitles: string[];
  /** The career's ambition was reached with this film (its reward is paid). */
  ambitionReached: boolean;
  masteryFrom: number;
  masteryTo: number;
  /** The 10th film: the career is complete. */
  wrapped: boolean;
  levelFrom: number;
  levelTo: number;
  genresOpened: GenreId[];
  pack?: TalentPackId;
  /** Legacy points this film earned, and the universe records it set. */
  legacy: number;
  milestones: string[];
}

export const confidenceOf = (c: Career) => c.confidence ?? TUNING.confidence.start;
export const confidenceBand = (v: number) => TUNING.confidence.bands.find(([min]) => v >= min)?.[1] ?? 'Out of work';

/** How a delivered film moves the studios' confidence in its director. */
export function confidenceChange(film: Film, perks: string[] = []): { text: string; delta: number }[] {
  const C = TUNING.confidence;
  const grade = (film.grade ?? 'C') as Grade;
  const soft = grade === 'F' && perks.includes('comeback');
  const out = [{ text: `Studio verdict ${grade}${soft ? ' (Comeback Kid)' : ''}`, delta: Math.round(C.byGrade[grade] * (soft ? TUNING.titles.comebackF : 1)) }];
  const r = film.results;
  if (r) {
    const t = effectiveBoxOfficeTarget(film);
    const target = t > 0 ? r.boxOffice / t : 1;
    if (target >= C.hitRatio) out.push({ text: 'Box office hit', delta: C.hitBonus });
    else if (target < C.flopRatio) out.push({ text: 'Box office flop', delta: -C.flopPenalty });
    if (r.wins.length) out.push({ text: `Award${r.wins.length > 1 ? 's' : ''} won`, delta: C.awardWin * r.wins.length });
  }
  return out;
}

/** Called when a film is delivered: move the career up or down the ladder and its confidence; end it if nobody will hire the director. */
export function recordFilm(p: Profile, film: Film, moneyEarned: number, now = Date.now(), legacy: { points: number; milestones: string[] } = { points: 0, milestones: [] }): { profile: Profile; outcome: FilmOutcome } {
  const c = p.career;
  const grade = film.grade as Grade;
  const C = TUNING.confidence;
  const none: FilmOutcome = {
    fired: false, wrapped: false, levelFrom: c?.level ?? 1, levelTo: c?.level ?? 1, genresOpened: [], confidenceFrom: C.start, confidenceTo: C.start, confidenceWhy: [],
    newTitles: [], ambitionReached: false, masteryFrom: 0, masteryTo: 0, legacy: 0, milestones: [],
  };
  if (!c) return { profile: p, outcome: none };
  const why = confidenceChange(film, activePerks(c));
  const from = confidenceOf(c);
  const confidence = Math.max(0, Math.min(100, from + why.reduce((a, x) => a + x.delta, 0)));
  const fired = (grade === 'F' || grade === 'D') && confidence < C.endBelow;
  const level = levelAfter(c.level, grade);
  const burnedStudio = grade === 'F' ? film.contract.studio.id : undefined;
  const pack = film.report?.rewards.pack;
  const career: Career = {
    ...c,
    confidence,
    burnedStudios: burnedStudio ? [...new Set([...(c.burnedStudios ?? []), burnedStudio])] : c.burnedStudios ?? [],
    level,
    topLevel: Math.max(c.topLevel ?? c.level, level),
    films: c.films + 1,
    earnings: c.earnings + moneyEarned,
    grades: [...c.grades, grade],
    lastGrade: grade,
    nominations: c.nominations + (film.results?.nominations.length ?? 0),
    wins: c.wins + (film.results?.wins.length ?? 0),
    boxOffice: c.boxOffice + (film.results?.boxOffice ?? 0),
    packsEarned: c.packsEarned + (pack ? 1 : 0),
    legacy: (c.legacy ?? 0) + legacy.points,
    milestones: [...(c.milestones ?? []), ...legacy.milestones],
  };
  const story = updateStory(p, c, film);
  const storied: Career = { ...career, mastery: story.career.mastery, rep: story.career.rep, titles: story.career.titles, activeTitles: story.career.activeTitles, ambitionDone: story.career.ambitionDone };
  const d = p.directors[c.directorId] ?? { id: c.directorId, level: 1, films: 0 };
  let next: Profile = {
    ...p, career: storied, directors: { ...p.directors, [c.directorId]: { ...d, level, films: d.films + 1 } },
    money: p.money + (story.ambitionReached ? TUNING.ambitionReward : 0),
  };
  if (pack) next = grantTalentPack(next, pack);
  const g = unlockGenresForLevel(next, career.topLevel);
  next = g.profile;
  const wrapped = !fired && storied.films >= TUNING.ladder.maxFilms;
  next = fired ? endCareer(next, 'fired', now) : wrapped ? endCareer(next, 'wrapped', now) : refreshBoard(next);
  return {
    profile: next,
    outcome: {
      fired, wrapped, levelFrom: c.level, levelTo: level, genresOpened: g.opened, pack, confidenceFrom: from, confidenceTo: confidence, confidenceWhy: why, burnedStudio,
      newTitles: story.newTitles, ambitionReached: story.ambitionReached, masteryFrom: story.masteryFrom, masteryTo: story.masteryTo,
      legacy: legacy.points, milestones: legacy.milestones,
    },
  };
}

const ORDER: Grade[] = ['A', 'B', 'C', 'D', 'F'];
export const bestGrade = (c: Career): Grade | undefined =>
  c.grades.length ? c.grades.reduce((a, g) => (ORDER.indexOf(g) < ORDER.indexOf(a) ? g : a)) : undefined;

/** A line for the hall of fame. */
export function legacyTitle(c: Career): string {
  const top = c.topLevel ?? c.level;
  if (c.status === 'fired') return c.films <= 3 ? 'A brief flame' : 'Gone too soon';
  if (c.status === 'retired' && c.films < TUNING.ladder.maxFilms) {
    if (!c.films) return 'Never got started';
    const good = c.grades.filter((g) => g === 'A' || g === 'B').length;
    if (good >= Math.max(2, c.films - 1)) return c.wins ? 'Went out on top, with awards' : 'Went out on top';
    return 'A short, honest career';
  }
  if (top >= TUNING.ladder.maxLevel && c.wins >= 3) return 'Hollywood legend';
  if (top >= TUNING.ladder.maxLevel) return 'Blockbuster royalty';
  if (top >= 7) return 'A household name';
  if (top >= 4) return 'A respected director';
  return 'A working director';
}

/** The career's director: their name, or the profile and number for older saves. */
export const careerName = (c: Career) => c.name ?? directorById(c.directorId).name;
