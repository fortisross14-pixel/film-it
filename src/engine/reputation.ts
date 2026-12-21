// A director's career story, film by film: genre mastery, three reputations, career titles
// (with perks, a few active at once) and an optional ambition. All of it belongs to one
// career: a new director starts fresh, while the studio's gear and roster carry over.

import type { Career, Film, GenreId, Grade, Profile } from './types';
import { TUNING } from './tuning';
import { GENRE_IDS, genreCloseness, genreName } from './data/genres';
import { effectiveBoxOfficeTarget } from './marketing';

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const M = () => TUNING.mastery;

// ---------------- Genre mastery ----------------

export const masteryOf = (c: Career | undefined, g: GenreId) => Math.round(c?.mastery?.[g] ?? 0);
export const masteryTier = (v: number) => M().tiers.find(([min]) => v >= min)?.[1] ?? 'Newcomer';
/** Quality points a director's mastery adds to a film in this genre. */
export const masteryBonus = (c: Career | undefined, g: GenreId) => Math.round((masteryOf(c, g) / 100) * M().bonusAt100 * 10) / 10;

/** The career's genres, strongest first (only those with some mastery). */
export const topGenres = (c: Career | undefined) =>
  GENRE_IDS.map((g) => ({ g, v: masteryOf(c, g) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);

function gainMastery(c: Career, film: Film): Career['mastery'] {
  const grade = (film.grade ?? 'C') as Grade;
  const gain = M().gain[grade];
  const m = { ...(c.mastery ?? {}) };
  const main = film.contract.genre, second = film.contract.secondaryGenre;
  for (const g of GENRE_IDS) {
    let add = 0;
    if (g === main) add = gain;
    else if (g === second) add = gain * M().secondaryShare;
    else if (genreCloseness(main, g) > 0) add = gain * M().closeShare;
    // Diminishing: the closer to 100, the slower.
    if (add) m[g] = Math.round(clamp((m[g] ?? 0) + add * (1 - (m[g] ?? 0) / 140)) * 10) / 10;
  }
  return m;
}

// ---------------- Reputations ----------------

function filmRep(film: Film) {
  const r = film.results!, rep = film.report!;
  const target = effectiveBoxOfficeTarget(film);
  return {
    commercial: clamp(target > 0 ? (60 * r.boxOffice) / target : 60),
    critical: r.criticsRating ?? 50,
    reliability: clamp(100 - 3 * ((rep.latePenalty ?? 0) + (rep.overBudgetPenalty ?? 0)) - 15 * (rep.missedReqs?.length ?? 0)),
  };
}

// ---------------- Titles ----------------

export interface TitleDef {
  id: string;
  name: string;
  how: string;
  perk: string;
}

const GENRE_TITLE: Record<GenreId, string> = {
  action: 'The Action Maestro', romance: 'Romantic Visionary', thriller: 'Master of Suspense', horror: 'King of Horror',
  comedy: 'Comedy Royalty', drama: 'The Great Dramatist', scifi: 'Sci-Fi Visionary', fantasy: 'Myth Weaver',
};

export const TITLES: TitleDef[] = [
  { id: 'boxOfficeKing', name: 'Box Office King', how: '3 films at 1.5× their box office target', perk: `Budgets +${Math.round((TUNING.titles.boxOfficeKingBudget - 1) * 100)}%` },
  { id: 'festivalDarling', name: 'Festival Darling', how: '2 festival nominations', perk: `Festivals take you with ${TUNING.titles.festivalCut} fewer critics points` },
  { id: 'actorsDirector', name: "Actor's Director", how: '3 films with acting and chemistry above 70', perk: `Cast bond starts at ${TUNING.titles.actorsBond}` },
  { id: 'studioFavorite', name: 'Studio Favorite', how: '4 films on time and on budget', perk: `Late and over-budget penalties −${Math.round((1 - TUNING.titles.favoriteDelivery) * 100)}%` },
  { id: 'auteur', name: 'The Auteur', how: '4 films averaging 78%+ with critics, in 2+ genres', perk: `Critics +${TUNING.titles.auteurCritics}` },
  { id: 'comeback', name: 'The Comeback Kid', how: 'An A or B right after an F', perk: `Flops cost ${Math.round((1 - TUNING.titles.comebackF) * 100)}% less studio confidence` },
  ...GENRE_IDS.map((g) => ({ id: `genre:${g}`, name: GENRE_TITLE[g], how: `${genreName(g)} mastery ${M().landmarkAt - 10}+`, perk: `Landmark ${genreName(g).toLowerCase()} projects on your board` })),
];
export const titleById = (id: string) => TITLES.find((t) => t.id === id);

function earnedTitles(c: Career, films: Film[]): string[] {
  const done = films.filter((f) => f.results && f.report);
  const out: string[] = [];
  const hits = done.filter((f) => f.results!.boxOffice >= effectiveBoxOfficeTarget(f) * 1.5).length;
  if (hits >= 3) out.push('boxOfficeKing');
  if (done.reduce((a, f) => a + f.results!.nominations.filter((n) => n.startsWith('Festival')).length, 0) >= 2) out.push('festivalDarling');
  if (done.filter((f) => (f.results!.factors.acting ?? 0) >= 70 && (f.results!.factors.chemistry ?? 0) >= 70).length >= 3) out.push('actorsDirector');
  if (done.filter((f) => f.report!.latePenalty === 0 && f.report!.overBudgetPenalty === 0).length >= 4) out.push('studioFavorite');
  if (done.length >= 4 && done.reduce((a, f) => a + f.results!.criticsRating, 0) / done.length >= 78 && new Set(done.map((f) => f.contract.genre)).size >= 2) out.push('auteur');
  const g = c.grades;
  if (g.some((x, i) => i > 0 && g[i - 1] === 'F' && (x === 'A' || x === 'B'))) out.push('comeback');
  for (const genre of GENRE_IDS) if (masteryOf(c, genre) >= M().landmarkAt - 10) out.push(`genre:${genre}`);
  return out;
}

/** Perks in force for this career: the active titles (default: the first earned). */
export function activePerks(c: Career | undefined): string[] {
  if (!c?.titles?.length) return [];
  const chosen = (c.activeTitles ?? c.titles).filter((t) => c.titles!.includes(t));
  return chosen.slice(0, TUNING.titles.maxActive);
}

export function setActiveTitles(p: Profile, ids: string[]): Profile {
  if (!p.career) return p;
  const owned = ids.filter((t) => p.career!.titles?.includes(t)).slice(0, TUNING.titles.maxActive);
  return { ...p, career: { ...p.career, activeTitles: owned } };
}

// ---------------- Ambitions ----------------

export interface AmbitionDef {
  id: string;
  name: string;
  text: string;
  progress: (c: Career, films: Film[], p: Profile) => { value: number; goal: number };
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export const AMBITIONS: AmbitionDef[] = [
  { id: 'titan', name: 'Box office titan', text: 'Gross $1B across the career', progress: (c) => ({ value: c.boxOffice, goal: 1_000_000 }) },
  { id: 'awards', name: 'Awards magnet', text: 'Win 3 awards (festivals count)', progress: (c) => ({ value: c.wins, goal: 3 }) },
  { id: 'trilogy', name: 'Trilogy', text: 'Direct the third film of a franchise', progress: (_c, films) => ({ value: Math.max(1, ...films.map((f) => f.franchise?.number ?? 1)), goal: 3 }) },
  { id: 'genres', name: 'Master of three genres', text: 'Reach Specialist (40) in 3 genres', progress: (c) => ({ value: topGenres(c).filter((x) => x.v >= 40).length, goal: 3 }) },
  {
    id: 'starMaker', name: 'Star maker', text: 'Cast 3 unknowns (star power under 35) who become stars (55+)',
    progress: (_c, films, p) => {
      const found = new Set(films.flatMap((f) => f.roles.filter((r) => r.actor && r.actor.starPower < TUNING.actorCareers.discoveredBelow).map((r) => r.actor!.id)));
      return { value: p.actorPool.filter((a) => found.has(a.id) && a.starPower >= 55).length, goal: 3 };
    },
  },
  { id: 'frugal', name: 'Never over budget', text: '6 films, none over budget', progress: (_c, films) => ({ value: films.every((f) => (f.report?.overBudgetPct ?? 0) <= 0) ? films.length : 0, goal: 6 }) },
  { id: 'critics', name: "Critics' darling", text: '5 films averaging 75%+ with critics', progress: (_c, films) => ({ value: films.length >= 5 && avg(films.map((f) => f.results?.criticsRating ?? 0)) >= 75 ? 5 : Math.min(4, films.filter((f) => (f.results?.criticsRating ?? 0) >= 75).length), goal: 5 }) },
];
export const ambitionById = (id?: string) => AMBITIONS.find((a) => a.id === id);

export const careerFilms = (p: Profile, careerId: string) => p.filmography.filter((r) => r.careerId === careerId).map((r) => r.film);

export function ambitionProgress(p: Profile, c: Career) {
  const a = ambitionById(c.ambition);
  if (!a) return undefined;
  const { value, goal } = a.progress(c, careerFilms(p, c.id), p);
  return { def: a, value, goal, done: !!c.ambitionDone || value >= goal };
}

// ---------------- After each film ----------------

export interface StoryUpdate {
  career: Career;
  newTitles: string[];
  ambitionReached: boolean;
  masteryFrom: number;
  masteryTo: number;
}

/**
 * Update the career's story after a delivered film. `p` already holds the film in its
 * filmography (for titles and ambitions).
 */
export function updateStory(p: Profile, c: Career, film: Film): StoryUpdate {
  const n = c.films; // films before this one (recordFilm has not counted it yet)
  const mastery = gainMastery(c, film);
  const fr = film.results && film.report ? filmRep(film) : undefined;
  const prev = c.rep ?? { commercial: 50, critical: 50, reliability: 70 };
  const rep = fr ? {
    commercial: Math.round((prev.commercial * n + fr.commercial) / (n + 1)),
    critical: Math.round((prev.critical * n + fr.critical) / (n + 1)),
    reliability: Math.round((prev.reliability * n + fr.reliability) / (n + 1)),
  } : prev;
  const next: Career = { ...c, mastery, rep };
  const films = careerFilms(p, c.id);
  const had = c.titles ?? [];
  const earned = earnedTitles({ ...next, grades: [...c.grades, (film.grade ?? 'C') as Grade] }, films);
  const newTitles = earned.filter((t) => !had.includes(t));
  const titles = [...had, ...newTitles];
  // New titles join the active set while there is room.
  const active = activePerks(c);
  const activeTitles = [...active, ...newTitles].slice(0, TUNING.titles.maxActive);
  let ambitionReached = false;
  let out: Career = { ...next, titles, activeTitles };
  const amb = ambitionById(c.ambition);
  if (amb && !c.ambitionDone) {
    const { value, goal } = amb.progress({ ...out, boxOffice: c.boxOffice + (film.results?.boxOffice ?? 0), wins: c.wins + (film.results?.wins.length ?? 0) }, films, p);
    if (value >= goal) {
      ambitionReached = true;
      out = { ...out, ambitionDone: true };
    }
  }
  return { career: out, newTitles, ambitionReached, masteryFrom: masteryOf(c, film.contract.genre), masteryTo: masteryOf(out, film.contract.genre) };
}

// ---------------- Career retrospective ----------------

export interface Retrospective {
  films: Film[];
  boxOffice: number;
  critics: number;
  audience: number;
  nominations: number;
  wins: number;
  best?: Film;
  worst?: Film;
  signature?: { genre: GenreId; tier: string; value: number };
  collaborators: { name: string; films: number }[];
  titles: string[];
  ambition?: { name: string; done: boolean };
  /** 1-based rank among all directors by average grade score, and how many there are. */
  rank: number;
  of: number;
}

/** Everything the end-of-career documentary shows, from the filmography. */
export function retrospective(p: Profile, c: Career): Retrospective {
  const films = careerFilms(p, c.id).filter((f) => f.results);
  const score = (f: Film) => f.gradeScore ?? 0;
  const sorted = [...films].sort((a, b) => score(b) - score(a));
  const people = new Map<string, { name: string; films: number }>();
  for (const f of films) {
    for (const id of new Set(f.roles.filter((r) => r.actor).map((r) => r.actor!.id))) {
      const a = f.roles.find((r) => r.actor?.id === id)!.actor!;
      people.set(id, { name: a.name, films: (people.get(id)?.films ?? 0) + 1 });
    }
  }
  const sig = topGenres(c)[0];
  const all = [...p.careers, ...(p.career ? [p.career] : []), ...(p.parked ?? []).map((x) => x.career)]
    .filter((x, i, xs) => xs.findIndex((y) => y.id === x.id) === i)
    .map((x) => ({ id: x.id, s: avg(careerFilms(p, x.id).filter((f) => f.results).map(score)), n: careerFilms(p, x.id).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.s - a.s);
  const amb = ambitionById(c.ambition);
  return {
    films,
    boxOffice: films.reduce((a, f) => a + f.results!.boxOffice, 0),
    critics: Math.round(avg(films.map((f) => f.results!.criticsRating))),
    audience: Math.round(avg(films.map((f) => f.results!.publicRating))),
    nominations: films.reduce((a, f) => a + f.results!.nominations.length, 0),
    wins: films.reduce((a, f) => a + f.results!.wins.length, 0),
    best: sorted[0],
    worst: sorted.length > 1 ? sorted[sorted.length - 1] : undefined,
    signature: sig ? { genre: sig.g, tier: masteryTier(sig.v), value: sig.v } : undefined,
    collaborators: [...people.values()].filter((x) => x.films > 1).sort((a, b) => b.films - a.films).slice(0, 3),
    titles: (c.titles ?? []).map((t) => titleById(t)?.name ?? t),
    ambition: amb ? { name: amb.name, done: !!c.ambitionDone } : undefined,
    rank: Math.max(1, all.findIndex((x) => x.id === c.id) + 1),
    of: Math.max(1, all.length),
  };
}
