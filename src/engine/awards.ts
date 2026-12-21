// The awards season: ten categories, each judged on its own craft, so a so-so film can still be
// nominated for its script or its effects, and a masterpiece can sweep. Three steps, each with a
// little luck: the favourites (where the film stands before the votes), the nominations (the top
// five of the year's field), and the ceremony (one winner per category).

import { characterReport } from './characters';
import type { Film, FilmResults } from './types';
import type { Rng } from './rng';
import { TUNING } from './tuning';
import { postSummary, isEmotional, sceneScores, type PostSummary } from './post';
import { chosenTake } from './shooting';
import { participants } from './script';
import { setById } from './data/sets';
import { RIVAL_DIRECTORS } from './data/rivals';
import { workingTitle } from './titles';
import { GENRE_IDS, genreName } from './data/genres';
import { marketingLevel, releasePlan } from './marketing';

export type AwardCategoryId = 'picture' | 'director' | 'lead' | 'supporting' | 'screenplay' | 'cinematography' | 'editing' | 'score' | 'vfx' | 'design';
export type AwardOdds = 'favourite' | 'contender' | 'longshot' | 'out';

export const AWARD_CATEGORIES: { id: AwardCategoryId; name: string }[] = [
  { id: 'picture', name: 'Best Picture' },
  { id: 'director', name: 'Best Director' },
  { id: 'lead', name: 'Best Lead Performance' },
  { id: 'supporting', name: 'Best Supporting Performance' },
  { id: 'screenplay', name: 'Best Screenplay' },
  { id: 'cinematography', name: 'Best Cinematography' },
  { id: 'editing', name: 'Best Editing' },
  { id: 'score', name: 'Best Original Score' },
  { id: 'vfx', name: 'Best Visual Effects' },
  { id: 'design', name: 'Best Production Design' },
];

/** One category of the season, from the film's point of view. */
export interface AwardEntry {
  id: AwardCategoryId;
  /** "Best Lead Performance: Ana Ribeiro" (the name used in nominations/wins). */
  name: string;
  person?: string;
  /** How good the film's work is in this category (0–100) and its campaign score. */
  driver: number;
  odds: AwardOdds;
  nominated: boolean;
  won: boolean;
  /** Which show: the genre awards (Golden Reels) or the academy (the default). */
  show?: 'genre' | 'academy';
  /** The five nominees (the film first if nominated) and the winner. */
  nominees: string[];
  winner: string;
}

const A = () => TUNING.awards;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const clamp = (x: number) => Math.max(0, Math.min(100, x));

/** How good the film is in each category (0–100). `undefined` = not eligible. */
export function awardDrivers(film: Film, ratings: { critics: number; audience: number }, level = 1, post: PostSummary = postSummary(film, level)): Partial<Record<AwardCategoryId, { v: number; person?: string }>> {
  const cut = film.scenes.filter((s) => !s.cut);
  const live = sceneScores(film, level);
  const craft = (points: number) => clamp(points) * (1 - A().criticsShare) + ratings.critics * A().criticsShare;
  const perf = film.roles.filter((r) => r.actor).map((r) => {
    const mine = cut.filter((s) => participants(s).includes(r.id)).map((s) => chosenTake(s)?.score ?? 0);
    const part = r.persona ? (characterReport(film, r).score - 50) * TUNING.characters.awardsPer : 0; // a great part wins prizes
    return { r, v: avg(mine) * 0.6 + r.actor!.acting * 0.4 + part };
  });
  const lead = perf.find((x) => x.r.type === 'main');
  const support = perf.filter((x) => x.r.type !== 'main').sort((a, b) => b.v - a.v)[0];
  const takes = cut.map((s) => chosenTake(s)).filter((t): t is NonNullable<typeof t> => !!t);
  const setTier = (id: string) => ({ basic: 50, advanced: 70, premium: 88 } as Record<string, number>)[setById(id).tier] ?? 60;
  const work = film.postwork;
  const music = work ? TUNING.postwork.awardScore.base + (TUNING.postwork.awardScore.per100 * Math.max(work.theme, work.moments)) / 100 : A().music[film.music] ?? 0;
  const emo = live.filter((s) => isEmotional(cut.find((x) => x.id === s.sceneId)!));
  const fxPoints = live.reduce((a, s) => a + s.vfx, 0);
  const out: Partial<Record<AwardCategoryId, { v: number; person?: string }>> = {
    picture: { v: ratings.critics * 0.5 + ratings.audience * 0.25 + post.cutQuality * 0.25 },
    director: { v: post.cutQuality * 0.5 + (film.scriptQuality ?? 0) * 0.2 + ratings.critics * 0.3 },
    screenplay: { v: craft(film.scriptQuality ?? 0) },
    cinematography: { v: craft(avg(takes.map((t) => t.score)) * 0.6 + post.best * 0.4) },
    editing: { v: craft(post.cutQuality + (post.cutQuality - post.worst) * -0.2) },
    design: { v: craft(avg(takes.map((t) => setTier(t.setId))) * 0.6 + avg(takes.map((t) => t.score)) * 0.4) },
  };
  if (lead) out.lead = { v: lead.v, person: lead.r.actor!.name };
  if (support) out.supporting = { v: support.v, person: support.r.actor!.name };
  if (film.music !== 'none') out.score = { v: craft(avg((emo.length ? emo : live).map((s) => s.total)) * 0.7 + 30 * 0.3 + music) };
  if (fxPoints > 0) {
    const F = TUNING.postwork.awardFx;
    const best = work ? cut.map((s) => work.fx[s.id] ?? 0).sort((a, b) => b - a).slice(0, F.scenes) : [];
    out.vfx = { v: craft(work ? F.base + avg(best) * Math.min(1, F.weightBase + TUNING.post.vfxWeight[film.contract.genre]) : fxPoints * A().fxPerPoint) };
  }
  return out;
}

/** The film's campaign: how much attention it gets this season (points added to every category). */
export function awardCampaign(film: Film, festivalWin: boolean): number {
  const lv = Math.max(1, Math.min(10, film.contract.level ?? 1));
  const rel = releasePlan(film);
  return A().visibility[lv - 1] + A().campaign[marketingLevel(film)] + rel.awards * A().releasePoints + (festivalWin ? A().festivalBoost : 0);
}

const oddsOf = (margin: number): AwardOdds => (margin >= A().favouriteAt ? 'favourite' : margin >= A().contenderAt ? 'contender' : margin >= A().longshotAt ? 'longshot' : 'out');

/** Play the season: favourites, nominations, winners. */
export function awardSeason(rng: Rng, film: Film, ratings: { critics: number; audience: number }, festivalWin: boolean, level = 1, post?: PostSummary): AwardEntry[] {
  const drivers = awardDrivers(film, ratings, level, post);
  const campaign = awardCampaign(film, festivalWin);
  // The sweep: a film everyone loves lifts every one of its categories.
  const pic = drivers.picture ? drivers.picture.v + (A().offset.picture ?? 0) : 0;
  const halo = Math.max(0, pic - A().halo.from) * A().halo.perPoint;
  const season = Array.from({ length: 10 }, () => {
    const g = rng.pick(GENRE_IDS);
    return `${workingTitle(rng, g)} (${rng.pick(RIVAL_DIRECTORS)})`;
  });
  const out: AwardEntry[] = [];
  for (const cat of AWARD_CATEGORIES) {
    const d = drivers[cat.id];
    // The year's field: rival films, a bell curve around the field's mean.
    const field = rng.shuffle(season).slice(0, A().fieldSize).map((name) => ({
      name, score: A().fieldMean + (rng.next() + rng.next() + rng.next() - 1.5) * A().fieldSpread,
    }));
    if (!d) continue;
    const name = d.person ? `${cat.name}: ${d.person}` : cat.name;
    const score = d.v + (A().offset[cat.id] ?? 0) + campaign + halo;
    const odds = oddsOf(score - A().fieldMean);
    const ours = score + (rng.next() * 2 - 1) * A().nominationNoise;
    const ranked = [...field].sort((a, b) => b.score - a.score);
    const fifth = ranked[A().nominees - 1]?.score ?? 0;
    const nominated = odds !== 'out' && ours > fifth;
    const nominees = nominated ? [film.title, ...ranked.slice(0, A().nominees - 1).map((r) => r.name)] : ranked.slice(0, A().nominees).map((r) => r.name);
    // The ceremony: the votes, with a little luck for everyone.
    const votes = (nominated ? [{ name: film.title, score: ours }, ...ranked.slice(0, A().nominees - 1)] : ranked.slice(0, A().nominees))
      .map((n) => ({ ...n, vote: n.score + (rng.next() * 2 - 1) * A().winNoise }));
    const top = votes.reduce((a, b) => (b.vote > a.vote ? b : a));
    out.push({ id: cat.id, name, person: d.person, driver: Math.round(score), odds, nominated, won: nominated && top.name === film.title, nominees, winner: top.name });
  }
  return out;
}

/**
 * The Golden Reels: the genre awards. Only films of your genre compete, against a weaker field,
 * so a good genre film has a real shot long before the academy notices it.
 */
export const GENRE_SHOW = 'Golden Reel';
export function genreAwards(rng: Rng, film: Film, ratings: { critics: number; audience: number }, festivalWin: boolean, level = 1, post?: PostSummary): AwardEntry[] {
  const drivers = awardDrivers(film, ratings, level, post);
  const campaign = awardCampaign(film, festivalWin);
  const g = film.contract.genre;
  const gn = genreName(g);
  const cats: { id: AwardCategoryId; name: string }[] = [
    { id: 'picture', name: `Best ${gn} Film` },
    { id: 'lead', name: `Best Performance in a ${gn}` },
    { id: 'screenplay', name: `Best ${gn} Screenplay` },
  ];
  const rivals = Array.from({ length: 8 }, () => `${workingTitle(rng, g)} (${rng.pick(RIVAL_DIRECTORS)})`);
  const mean = A().fieldMean + A().genreShow.fieldShift;
  const out: AwardEntry[] = [];
  for (const cat of cats) {
    const d = drivers[cat.id];
    const field = rng.shuffle(rivals).slice(0, A().fieldSize).map((name) => ({ name, score: mean + (rng.next() + rng.next() + rng.next() - 1.5) * A().fieldSpread }));
    if (!d) continue;
    const name = `${GENRE_SHOW}: ${cat.name}${d.person ? `: ${d.person}` : ''}`;
    const score = d.v + (A().offset[cat.id] ?? 0) + campaign;
    const ours = score + (rng.next() * 2 - 1) * A().nominationNoise;
    const ranked = [...field].sort((a, b) => b.score - a.score);
    const nominated = ours > (ranked[A().nominees - 1]?.score ?? 0);
    const pool = nominated ? [{ name: film.title, score: ours }, ...ranked.slice(0, A().nominees - 1)] : ranked.slice(0, A().nominees);
    const votes = pool.map((n) => ({ ...n, vote: n.score + (rng.next() * 2 - 1) * A().winNoise }));
    const top = votes.reduce((a, b) => (b.vote > a.vote ? b : a));
    out.push({ id: cat.id, name, person: d.person, driver: Math.round(score), odds: oddsOf(score - mean), nominated, won: nominated && top.name === film.title, nominees: pool.map((x) => x.name), winner: top.name, show: 'genre' });
  }
  return out;
}

/** Results fields derived from the season (names lists, details), merged with festivals. */
export function seasonResults(entries: AwardEntry[]): Pick<FilmResults, 'awardDrivers' | 'awardDetails' | 'awardSeason'> & { nominations: string[]; wins: string[] } {
  return {
    nominations: entries.filter((e) => e.nominated).map((e) => e.name),
    wins: entries.filter((e) => e.won).map((e) => e.name),
    awardDrivers: Object.fromEntries(entries.map((e) => [e.name, e.driver])),
    awardDetails: entries.filter((e) => e.nominated).map((e) => ({ category: e.name, nominees: e.nominees, winner: e.winner })),
    awardSeason: entries,
  };
}
