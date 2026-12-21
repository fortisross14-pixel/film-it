// The universe: your studio's films and directors side by side with the rest of the (fictional)
// industry, the all-time charts, and the milestones that make a director's legacy: the biggest
// film of their career, a genre record, a place in the all-time top ten, the all-time record.

import type { Career, Film, FilmRecord, GenreId, Profile } from './types';
import { createRng } from './rng';
import { TUNING } from './tuning';
import { GENRE_IDS, genreName } from './data/genres';
import { RIVAL_DIRECTORS } from './data/rivals';
import { workingTitle } from './titles';
import { careerName, runningCareers } from './career';

export interface UniverseFilm {
  id: string;
  title: string;
  director: string;
  genre: GenreId;
  /** $K */
  boxOffice: number;
  critics: number;
  audience: number;
  wins: number;
  nominations: number;
  /** Made by your studio (else: the rest of the industry). */
  ours: boolean;
  careerId?: string;
  grade?: string;
}

export interface UniverseDirector {
  name: string;
  ours: boolean;
  careerId?: string;
  films: number;
  boxOffice: number;
  wins: number;
  nominations: number;
  critics: number;
  audience: number;
  /** Legacy points (your directors) or an estimate from their films (the industry). */
  legacy: number;
  best?: string;
}

const U = () => TUNING.universe;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** The rest of the industry's all-time films: fixed for a universe (seeded by its creation time). */
export function industryFilms(p: Pick<Profile, 'createdAt'>): UniverseFilm[] {
  const rng = createRng((p.createdAt % 2147483647) ^ 0x5eed);
  const out: UniverseFilm[] = [];
  const N = U().filmsPerGenre;
  for (const genre of GENRE_IDS) {
    const top = U().genreRecord[genre] * (1 - U().recordJitter + rng.next() * U().recordJitter * 2);
    const floor = U().genreFloor[genre];
    const bos = Array.from({ length: N }, (_, i) => floor * Math.pow(top / floor, Math.pow(1 - i / (N - 1), 1.6)) * (0.94 + rng.next() * 0.12))
      .sort((x, y) => y - x);
    bos[0] = top;
    for (let i = 0; i < N; i++) {
      const critics = Math.round(52 + rng.next() * 42);
      const wins = critics > 84 ? rng.int(1, 8) : critics > 74 ? rng.int(0, 3) : 0;
      out.push({
        id: `ind-${genre}-${i}`, title: workingTitle(rng, genre), director: rng.pick(RIVAL_DIRECTORS), genre,
        boxOffice: Math.round(bos[i]), critics, audience: Math.round(55 + rng.next() * 38),
        wins, nominations: wins + rng.int(0, 4), ours: false,
      });
    }
  }
  return out;
}

const ourFilm = (r: FilmRecord, p: Profile): UniverseFilm => {
  const f = r.film;
  const career = [...p.careers, ...runningCareers(p).map((x) => x.career)].find((c) => c.id === r.careerId);
  return {
    id: f.id, title: f.title, director: career ? careerName(career) : 'Studio', genre: f.contract.genre,
    boxOffice: f.results!.boxOffice, critics: f.results!.criticsRating, audience: f.results!.publicRating,
    wins: f.results!.wins.length, nominations: f.results!.nominations.length, ours: true, careerId: r.careerId, grade: f.grade,
  };
};

/** Every film in the universe: yours and the industry's. */
export function universeFilms(p: Profile, exceptId?: string): UniverseFilm[] {
  return [...p.filmography.filter((r) => r.film.results && r.film.id !== exceptId).map((r) => ourFilm(r, p)), ...industryFilms(p)];
}

/** Every director in the universe: yours (one per career) and the industry's. */
export function universeDirectors(p: Profile): UniverseDirector[] {
  const films = universeFilms(p);
  const careers: Career[] = [...runningCareers(p).map((x) => x.career), ...p.careers];
  const ours = careers.map((c): UniverseDirector => {
    const mine = films.filter((f) => f.ours && f.careerId === c.id);
    return {
      name: careerName(c), ours: true, careerId: c.id, films: mine.length, boxOffice: mine.reduce((a, f) => a + f.boxOffice, 0),
      wins: mine.reduce((a, f) => a + f.wins, 0), nominations: mine.reduce((a, f) => a + f.nominations, 0),
      critics: Math.round(avg(mine.map((f) => f.critics))), audience: Math.round(avg(mine.map((f) => f.audience))),
      legacy: c.legacy ?? 0, best: [...mine].sort((a, b) => b.boxOffice - a.boxOffice)[0]?.title,
    };
  }).filter((d) => d.films > 0);
  const rivals = RIVAL_DIRECTORS.map((name): UniverseDirector => {
    const mine = films.filter((f) => !f.ours && f.director === name);
    const boxOffice = mine.reduce((a, f) => a + f.boxOffice, 0);
    const wins = mine.reduce((a, f) => a + f.wins, 0);
    return {
      name, ours: false, films: mine.length, boxOffice, wins, nominations: mine.reduce((a, f) => a + f.nominations, 0),
      critics: Math.round(avg(mine.map((f) => f.critics))), audience: Math.round(avg(mine.map((f) => f.audience))),
      legacy: Math.round(mine.length * 8 + wins * U().legacy.win + boxOffice / 100_000), best: [...mine].sort((a, b) => b.boxOffice - a.boxOffice)[0]?.title,
    };
  }).filter((d) => d.films > 0);
  return [...ours, ...rivals];
}

export type UniverseSort = 'boxOffice' | 'awards' | 'critics' | 'audience' | 'films' | 'legacy';
export const UNIVERSE_SORT_LABEL: Record<UniverseSort, string> = {
  boxOffice: 'Box office', awards: 'Awards', critics: 'Critics', audience: 'Audience', films: 'Films', legacy: 'Legacy',
};

const sortValue = (x: { boxOffice: number; wins: number; nominations: number; critics: number; audience: number; films?: number; legacy?: number }, k: UniverseSort): number[] =>
  k === 'boxOffice' ? [x.boxOffice] : k === 'awards' ? [x.wins, x.nominations] : k === 'critics' ? [x.critics, x.boxOffice] : k === 'audience' ? [x.audience, x.boxOffice]
    : k === 'films' ? [x.films ?? 1, x.boxOffice] : [x.legacy ?? 0, x.boxOffice];

export function sortUniverse<T extends Parameters<typeof sortValue>[0]>(rows: T[], k: UniverseSort): T[] {
  return [...rows].sort((a, b) => {
    const va = sortValue(a, k), vb = sortValue(b, k);
    for (let i = 0; i < va.length; i++) if (va[i] !== vb[i]) return vb[i] - va[i];
    return 0;
  });
}

export type MilestoneKind = 'allTime' | 'topTen' | 'genreTop20' | 'genreTop10' | 'genreTop3' | 'genreRecord' | 'careerBest' | 'criticsRecord' | 'audienceRecord' | 'awardsRecord';
export interface Milestone { kind: MilestoneKind; text: string; legacy: number; /** The ultimate achievement it unlocks (see FEATS). */ feat?: string }

/** Base legacy for a film: its grade, awards, and whether it became a masterpiece. */
export function filmLegacy(film: Film, masterpiece: boolean): number {
  const L = U().legacy;
  return (L.grade[film.grade ?? 'F'] ?? 0) + (film.results?.wins.length ?? 0) * L.win + (film.results?.nominations.length ?? 0) * L.nomination + (masterpiece ? L.masterpiece : 0);
}

/** A film's place in a chart: 1 + the films above it. */
const placeIn = (rows: UniverseFilm[], bo: number) => rows.filter((f) => f.boxOffice >= bo).length + 1;

/** The universe records this film breaks, compared with every film made before it. */
export function milestonesFor(p: Profile, film: Film, careerId?: string): Milestone[] {
  const r = film.results;
  if (!r) return [];
  const L = U().legacy;
  const before = universeFilms(p, film.id);
  const out: Milestone[] = [];
  const bo = r.boxOffice;
  const g = film.contract.genre, gn = genreName(g);
  const overall = placeIn(before, bo);
  const inGenre = placeIn(before.filter((f) => f.genre === g), bo);
  if (overall === 1) out.push({ kind: 'allTime', text: `The biggest film of all time: "${film.title}" is #1 at the box office, ever.`, legacy: L.allTime, feat: 'all-1' });
  else if (overall <= U().topN) out.push({ kind: 'topTen', text: `"${film.title}" enters the all-time top ${U().topN} at #${overall}.`, legacy: L.topTen, feat: 'all-10' });
  if (overall > 1) {
    if (inGenre === 1) out.push({ kind: 'genreRecord', text: `The biggest ${gn.toLowerCase()} film ever made.`, legacy: L.genreRecord, feat: `${g}-1` });
    else if (inGenre <= 3) out.push({ kind: 'genreTop3', text: `#${inGenre} on the all-time ${gn.toLowerCase()} chart.`, legacy: L.genreTop3, feat: `${g}-3` });
    else if (inGenre <= 10) out.push({ kind: 'genreTop10', text: `#${inGenre} on the all-time ${gn.toLowerCase()} chart: a top 10!`, legacy: L.genreTop10, feat: `${g}-10` });
    else if (inGenre <= 20) out.push({ kind: 'genreTop20', text: `#${inGenre} on the all-time ${gn.toLowerCase()} chart.`, legacy: L.genreTop20 });
  }
  const mine = before.filter((f) => f.ours && careerId && f.careerId === careerId);
  if (mine.length >= 2 && bo > Math.max(...mine.map((f) => f.boxOffice))) out.push({ kind: 'careerBest', text: 'The biggest hit of this director\'s career.', legacy: L.careerBest });
  const wins = r.wins.filter((w) => !w.startsWith('Festival') && !w.startsWith('Golden Reel')).length;
  if (wins > Math.max(0, ...before.map((f) => f.wins))) out.push({ kind: 'awardsRecord', text: `${wins} awards: the most ever won by a single film.`, legacy: L.ratingRecord, feat: 'awards' });
  if (r.criticsRating > Math.max(0, ...before.map((f) => f.critics))) out.push({ kind: 'criticsRecord', text: 'The best-reviewed film in history.', legacy: L.ratingRecord, feat: 'critics' });
  if (r.publicRating > Math.max(0, ...before.map((f) => f.audience))) out.push({ kind: 'audienceRecord', text: 'The most loved film in history (audiences).', legacy: L.ratingRecord, feat: 'audience' });
  return out;
}

/** The ultimate achievements of a universe: chart places per genre and overall, and the records. */
export interface FeatDef { id: string; name: string; group: string }
export const FEATS: FeatDef[] = [
  { id: 'all-1', name: 'The #1 film of all time', group: 'All time' },
  { id: 'all-10', name: 'A film in the all-time top 10', group: 'All time' },
  { id: 'awards', name: 'Most awards ever won by a film', group: 'Records' },
  { id: 'critics', name: 'Best-reviewed film in history', group: 'Records' },
  { id: 'audience', name: 'Most loved film in history', group: 'Records' },
  ...GENRE_IDS.flatMap((g) => [
    { id: `${g}-10`, name: `Top 10 ${genreName(g).toLowerCase()} film`, group: genreName(g) },
    { id: `${g}-3`, name: `Top 3 ${genreName(g).toLowerCase()} film`, group: genreName(g) },
    { id: `${g}-1`, name: `The biggest ${genreName(g).toLowerCase()} film ever`, group: genreName(g) },
  ]),
];

/** A better chart place also earns the lesser feats of the same chart (a #1 is also a top 3 and a top 10). */
export function featsEarned(ms: Milestone[]): string[] {
  const ids = new Set<string>();
  for (const m of ms) {
    if (!m.feat) continue;
    ids.add(m.feat);
    const [chart, place] = m.feat.split('-');
    if (place === '1' && chart !== 'all') { ids.add(`${chart}-3`); ids.add(`${chart}-10`); }
    if (place === '3') ids.add(`${chart}-10`);
    if (m.feat === 'all-1') ids.add('all-10');
  }
  return [...ids];
}

/** Add newly earned feats to the universe (the first holder keeps each). */
export function recordFeats(p: Profile, ids: string[], film: string, director: string, at: number): Profile {
  const have = new Set((p.feats ?? []).map((f) => f.id));
  const add = ids.filter((id) => !have.has(id)).map((id) => ({ id, film, director, at }));
  return add.length ? { ...p, feats: [...(p.feats ?? []), ...add] } : p;
}

/** Where a film or director stands in the universe, 1-based. */
export const rankOf = <T extends { id?: string; name?: string }>(rows: T[], match: (x: T) => boolean) => rows.findIndex(match) + 1;
