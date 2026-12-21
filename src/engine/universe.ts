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
  for (const genre of GENRE_IDS) {
    let bo = U().genreRecord[genre] * (1 - U().recordJitter + rng.next() * U().recordJitter * 2);
    for (let i = 0; i < U().filmsPerGenre; i++) {
      const critics = Math.round(52 + rng.next() * 42);
      out.push({
        id: `ind-${genre}-${i}`, title: workingTitle(rng, genre), director: rng.pick(RIVAL_DIRECTORS), genre,
        boxOffice: Math.round(bo), critics, audience: Math.round(55 + rng.next() * 38),
        wins: critics > 80 ? rng.int(0, 6) : rng.int(0, 1), nominations: 0, ours: false,
      });
      out[out.length - 1].nominations = out[out.length - 1].wins + rng.int(0, 4);
      bo *= U().decay * (0.85 + rng.next() * 0.3);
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

export type MilestoneKind = 'allTime' | 'topTen' | 'genreRecord' | 'careerBest' | 'criticsRecord' | 'audienceRecord';
export interface Milestone { kind: MilestoneKind; text: string; legacy: number }

/** Base legacy for a film: its grade, awards, and whether it became a masterpiece. */
export function filmLegacy(film: Film, masterpiece: boolean): number {
  const L = U().legacy;
  return (L.grade[film.grade ?? 'F'] ?? 0) + (film.results?.wins.length ?? 0) * L.win + (film.results?.nominations.length ?? 0) * L.nomination + (masterpiece ? L.masterpiece : 0);
}

/** The universe records this film breaks, compared with every film made before it. */
export function milestonesFor(p: Profile, film: Film, careerId?: string): Milestone[] {
  const r = film.results;
  if (!r) return [];
  const L = U().legacy;
  const before = universeFilms(p, film.id);
  const out: Milestone[] = [];
  const bo = r.boxOffice;
  const allTime = sortUniverse(before, 'boxOffice');
  if (bo > (allTime[0]?.boxOffice ?? 0)) out.push({ kind: 'allTime', text: `The biggest film of all time: "${film.title}" passes "${allTime[0]?.title}".`, legacy: L.allTime });
  else if (bo > (allTime[U().topN - 1]?.boxOffice ?? 0)) out.push({ kind: 'topTen', text: `"${film.title}" enters the all-time top ${U().topN} at #${allTime.findIndex((f) => bo > f.boxOffice) + 1}.`, legacy: L.topTen });
  const genre = film.contract.genre;
  const inGenre = before.filter((f) => f.genre === genre);
  if (!out.length && bo > Math.max(0, ...inGenre.map((f) => f.boxOffice))) out.push({ kind: 'genreRecord', text: `The biggest ${genreName(genre).toLowerCase()} film ever made.`, legacy: L.genreRecord });
  const mine = before.filter((f) => f.ours && careerId && f.careerId === careerId);
  if (mine.length >= 2 && bo > Math.max(...mine.map((f) => f.boxOffice))) out.push({ kind: 'careerBest', text: 'The biggest hit of this director\'s career.', legacy: L.careerBest });
  if (r.criticsRating > Math.max(0, ...before.map((f) => f.critics))) out.push({ kind: 'criticsRecord', text: 'The best-reviewed film in history.', legacy: L.ratingRecord });
  if (r.publicRating > Math.max(0, ...before.map((f) => f.audience))) out.push({ kind: 'audienceRecord', text: 'The most loved film in history (audiences).', legacy: L.ratingRecord });
  return out;
}

/** Where a film or director stands in the universe, 1-based. */
export const rankOf = <T extends { id?: string; name?: string }>(rows: T[], match: (x: T) => boolean) => rows.findIndex(match) + 1;
