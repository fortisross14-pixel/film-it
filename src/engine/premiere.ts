// Premiere: buzz, public & critics ratings, box office run, festivals and awards.
// Then the grade (grade.ts) and delivering the film back to the base (rewards).

import { charactersScore, hasPersonas } from './characters';
import type { Actor, Breakout, Film, FilmRecord, FilmResults, Profile, Role } from './types';
import type { Rng } from './rng';
import { TUNING } from './tuning';
import { actionById } from './data/actions';
import { topicById } from './data/topics';
import { postSummary, sceneScores } from './post';
import { chosenTake, weeksUsed } from './shooting';
import { spent } from './script';
import { withRng } from './profile';
import { gradeFilm } from './grade';
import { careerName, recordFilm, type FilmOutcome } from './career';
import { afterDelivery, franchiseEffect, isMasterpiece } from './franchise';
import { featsEarned, filmLegacy, milestonesFor, recordFeats } from './universe';
import { marketingLevel, posterEffect, posterScore, releasePlan } from './marketing';
import { directorById } from './data/directors';
import { specialtyScale } from './director';
import { kindById } from './data/kinds';
import { awardSeason, seasonResults, genreAwards } from './awards';

const P = () => TUNING.premiere;
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export type PremiereResult = { ok: true; profile: Profile; fired?: boolean; outcome?: FilmOutcome } | { ok: false; reason: string };
const fail = (reason: string): PremiereResult => ({ ok: false, reason });

export const FESTIVALS = ['Sunvale Film Festival', 'Golden Lantern Fest', 'Northlight Independent', 'Harbour Lights Festival'];

const billingW = (r: Role) => TUNING.casting.billingScoreWeight[r.billing];
function weighted(film: Film, f: (a: Actor) => number): number {
  const cast = film.roles.filter((r) => r.actor);
  const w = cast.reduce((a, r) => a + billingW(r), 0);
  return w ? cast.reduce((a, r) => a + f(r.actor!) * billingW(r), 0) / w : 0;
}

/** The film as it appears in the final cut (cut scenes removed). */
export const finalCut = (film: Film): Film => ({ ...film, scenes: film.scenes.filter((s) => !s.cut) });

/** Rating factors 0–100. */
/** The director's level for this film (snapshot taken when it started; older films: level 1). */
export const filmLevel = (film: Film) => film.directorLevel ?? 1;

export function ratingFactors(film: Film, history: FilmRecord[] = []): Record<string, number> {
  const cut = finalCut(film);
  const post = postSummary(film, filmLevel(film));
  const live = sceneScores(film, filmLevel(film));
  const fxPts = avg(live.map((s) => s.vfx + s.sfx));
  const tones = new Set(cut.scenes.map((s) => s.tone)).size;
  const actions = new Set(cut.scenes.flatMap((s) => s.beats.map((b) => b.actionId))).size;
  const topicFit = film.topicId ? topicById(film.topicId).genreFit[film.contract.genre] : 0;
  const last = history[history.length - 1]?.film;
  const repeat = last && last.contract.genre === film.contract.genre && last.topicId === film.topicId;
  return {
    characters: hasPersonas(film) ? charactersScore(film) : film.scriptQuality ?? 0,
    script: film.scriptQuality ?? 0,
    star: weighted(film, (a) => a.starPower),
    worst: post.worst,
    peak: post.best,
    acting: weighted(film, (a) => a.acting + (a.traits.includes('method') ? 5 : 0)),
    chemistry: avg(cut.scenes.map((s) => chosenTake(s)?.meters.chemistry ?? 0)),
    fx: clamp(fxPts * 4),
    originality: clamp(P().originalityBase + tones * 8 + actions * 2 + (topicFit >= 40 && topicFit < 80 ? 10 : 0) - (repeat ? 15 : 0)),
    execution: post.cutQuality,
  };
}

function rate(factors: Record<string, number>, weights: Record<string, number>): number {
  const keys = Object.keys(weights);
  const w = keys.reduce((a, k) => a + weights[k], 0);
  return keys.reduce((a, k) => a + (factors[k] ?? 0) * weights[k], 0) / w;
}

export function computeResults(rng: Rng, film: Film, history: FilmRecord[] = []): FilmResults {
  const T = P();
  const post = postSummary(film, filmLevel(film));
  const factors = ratingFactors(film, history);
  const fx = franchiseEffect(film);
  const fillerShare = post.fillerMinutes / film.runtime;
  const boredom = Math.max(0, fillerShare - T.boredomFreeShare);
  const noise = () => (rng.next() * 2 - 1) * T.ratingNoise;

  // FX only matter to the public as much as the genre cares.
  const fxGenre = Math.max(TUNING.post.vfxWeight[film.contract.genre], TUNING.post.sfxWeight[film.contract.genre]);
  const publicWeights = { ...T.publicWeights, fx: fxGenre < T.fxPublicMinWeight ? 1 : T.publicWeights.fx * fxGenre };
  const charming = film.roles.filter((r) => r.actor?.traits.includes('charming')).length;
  // Spread good films from bad, then ease toward 100 above the knee: masterpieces are rare.
  const top = (x: number, knee: number, scale: number) => (x <= knee ? x : 100 - (100 - knee) * Math.exp(-(x - knee) / scale));
  const curve = (raw: number, audience = false) => {
    const x = T.ratingCenter + (raw - T.ratingCenter) * T.ratingSpread + T.ratingLift;
    return audience ? top(x, T.publicKnee, T.publicTopScale) : top(x, T.ratingKnee, T.ratingTopScale);
  };
  const showman = specialtyScale(directorById(film.directorId), 'crowd', 1);
  let publicRating = Math.round(clamp(curve(rate(factors, publicWeights), true) - boredom * T.boredomPublic + charming * 2 + showman * TUNING.crowd.publicBonus + noise()));
  const rel = releasePlan(film);
  const darling = specialtyScale(directorById(film.directorId), 'festival', 1);
  const kind = kindById(film.contract.kind)?.fx ?? {};
  const perks = film.perks ?? [];
  let criticsRating = Math.round(clamp(curve(rate(factors, T.criticsWeights)) - boredom * T.boredomCritics - post.overproduction + noise()
    + darling * TUNING.directors.festivalCritics + fx.critics + (kind.critics ?? 0) + (perks.includes('auteur') ? TUNING.titles.auteurCritics : 0) + (film.eventFx?.critics ?? 0) + rel.critics));
  // Word of mouth: now and then a decent film catches fire. Audiences adore it, critics take
  // another look, and it plays for weeks. A rare, happy surprise at any stage of a career.
  const W = T.wordOfMouth;
  const surprise = publicRating >= W.minPublic && rng.chance(W.chance);
  if (surprise) {
    publicRating = Math.round(clamp(publicRating + W.audience));
    criticsRating = Math.round(clamp(criticsRating + W.critics));
  }
  // Breakouts: one outstanding strength can carry a so-so film with audiences or critics.
  const B = T.breakouts;
  const breakouts: Breakout[] = [];
  const strengths: [string, number][] = [['acting', factors.acting], ['script', factors.script], ['chemistry', factors.chemistry]];
  const [bestKey, bestVal] = strengths.reduce((a, b) => (b[1] > a[1] ? b : a));
  if (bestVal >= B.standout.at && publicRating <= B.standout.maxPublic && rng.chance(B.standout.chance)) {
    publicRating = Math.round(clamp(publicRating + B.standout.audience));
    const star = [...film.roles].filter((r) => r.actor).sort((a, b) => (b.actor!.acting - a.actor!.acting))[0]?.actor?.name;
    breakouts.push({ kind: 'standout', text: bestKey === 'acting' && star ? `Audiences fall for ${star}'s performance: people go back to see it twice.`
      : bestKey === 'script' ? 'Audiences quote the dialogue everywhere: the script carries the film.' : 'The chemistry between the leads is the talk of the summer.' });
  }
  if ((factors.originality >= B.critics.originalityAt || factors.execution >= B.critics.executionAt) && criticsRating <= B.critics.maxCritics && rng.chance(B.critics.chance)) {
    criticsRating = Math.round(clamp(criticsRating + B.critics.critics));
    breakouts.push({ kind: 'critics', text: factors.originality >= B.critics.originalityAt ? 'Critics champion its originality: "unlike anything else this year".' : 'Critics single out the craft: "a lesson in filmmaking".' });
  }
  const festivalCut = darling * TUNING.directors.festivalThresholdCut + (perks.includes('festivalDarling') ? TUNING.titles.festivalCut : 0);
  const festivalOdds = (kind.festival ?? 1) * rel.festival;

  // Buzz: stars, topic hype, charm.
  const topStar = Math.max(0, ...film.roles.map((r) => r.actor?.starPower ?? 0));
  const hype = film.topicId ? topicById(film.topicId).genreFit[film.contract.genre] : 40;
  const poster = posterScore(film, history);
  const pe = posterEffect(poster.total);
  const level = marketingLevel(film);
  const buzz = Math.round(clamp(T.buzzBase + topStar * T.buzzStar + hype * T.buzzTopic + charming * T.buzzCharming + pe.buzz + fx.buzz + showman * TUNING.crowd.buzz + (kind.buzz ?? 0) + (film.eventFx?.buzz ?? 0)));

  // Box office: opening from market × buzz (× a little critics), legs from the public.
  const c = film.contract;
  const opening = c.budget * T.openingShare * T.genreMarket[c.genre] * T.ratingMarket[c.rating]
    * (T.openingBuzzBase + buzz / 100) * (T.criticsEffectBase + criticsRating * T.criticsEffectPer)
    * pe.opening * TUNING.marketing.openingMult[level] * fx.opening * (kind.opening ?? 1) * rel.opening * fate();
  function fate(): number {
    if (rng.chance(B.phenomenon.chance)) {
      breakouts.push({ kind: 'phenomenon', text: rng.pick(['A scene goes viral overnight: everyone has to see it.', 'A trend on social media sends crowds to the cinema.', 'A talk-show rant about the film backfires: sold-out screenings.', 'The trailer becomes the most-watched of the year.']) });
      return B.phenomenon.opening;
    }
    if (rng.chance(B.buried.chance)) {
      breakouts.push({ kind: 'buried', text: rng.pick(['A monster blockbuster opened the same weekend and took every screen.', 'A heatwave kept audiences away from cinemas on opening weekend.', 'A big sports final emptied the cinemas on opening night.']) });
      return B.buried.opening;
    }
    return 1;
  }
  let retention = T.retentionBase + publicRating * T.retentionPerPublic + rel.legs;
  if (c.budget <= T.sleeperBudgetMax && publicRating >= T.sleeperPublicMin) retention += T.sleeperBonus;
  if (surprise) retention += W.legs;
  if (breakouts.some((b) => b.kind === 'phenomenon')) retention += B.phenomenon.legs;
  const weekly: number[] = [];
  let week = opening * 1.5;
  for (let i = 0; i < T.runWeeks; i++) {
    weekly.push(Math.round(week));
    week *= Math.min(0.95, retention);
  }
  const raw = weekly.reduce((a, b) => a + b, 0);
  const { knee, cap } = T.boxOfficeCap;
  const capped = raw <= knee ? raw : knee + (cap - knee) * (1 - Math.exp(-(raw - knee) / (cap - knee)));
  if (capped < raw) for (let i = 0; i < weekly.length; i++) weekly[i] = Math.round(weekly[i] * capped / raw);
  const boxOffice = weekly.reduce((a, b) => a + b, 0);

  // ---- Awards ----
  const nominations: string[] = [];
  const wins: string[] = [];
  // Festivals: reachable early for small films with strong critics.
  if (c.budget <= T.festivalBudgetMax ? criticsRating >= T.festivalNomCritics - festivalCut && rng.chance(Math.min(0.9, T.festivalNomChance * festivalOdds)) : criticsRating >= T.bigFilmFestivalCritics - festivalCut && rng.chance(Math.min(0.9, T.bigFilmFestivalChance * festivalOdds))) {
    const name = `Festival: ${rng.pick(FESTIVALS)}`;
    nominations.push(name);
    if (criticsRating >= T.festivalWinCritics - festivalCut && rng.chance(0.5 + (criticsRating - T.festivalWinCritics) / 40)) wins.push(name);
  }

  // The awards season: favourites, nominations, winners (awards.ts).
  const season = awardSeason(rng, film, { critics: criticsRating, audience: publicRating }, wins.some((w) => w.startsWith('Festival:')), filmLevel(film), post);
  // …and the genre awards (rolled after the academy so its results don't shift).
  const reels = genreAwards(rng, film, { critics: criticsRating, audience: publicRating }, wins.some((w) => w.startsWith('Festival:')), filmLevel(film), post);
  const sr = seasonResults([...reels, ...season]);
  nominations.push(...sr.nominations);
  wins.push(...sr.wins);
  const { awardDrivers, awardDetails } = sr;

  return {
    buzz, publicRating, criticsRating, factors, boredom: Math.round(fillerShare * 100), overproduction: post.overproduction,
    openingWeekend: Math.round(opening * (raw > 0 ? capped / raw : 1)), weekly, boxOffice, nominations, wins, awardDrivers, posterScore: poster.total, marketing: level, awardDetails, awardSeason: [...reels, ...season],
    ...(surprise ? { wordOfMouth: true } : {}),
    ...(breakouts.length ? { breakouts } : {}),
  };
}

/** Roll the premiere: compute results and the grade, stored on the film. */
export function runPremiere(p: Profile): PremiereResult {
  const started = p.activeFilm;
  if (!started || started.phase !== 'premiere') return fail('Not ready for the premiere');
  if (started.results) return fail('The premiere already happened');
  // Films started before the level snapshot take the director's level now.
  const film = started.directorLevel ? started : { ...started, directorLevel: p.directors[started.directorId]?.level ?? 1 };
  const { profile, value: results } = withRng(p, (rng) => computeResults(rng, film, p.filmography));
  const report = gradeFilm(film, results, p.filmography);
  return { ok: true, profile: { ...profile, activeFilm: { ...film, results, report, grade: report.grade, gradeScore: report.score } } };
}

/**
 * Deliver the film: the fee and award bonus to the studio's money, the career moves up or
 * down the ladder (or ends), the film into the filmography, and a fresh contract board.
 */
export function deliverFilm(p: Profile, now = Date.now()): PremiereResult {
  const film = p.activeFilm;
  if (!film?.results || !film.report) return fail('Premiere first');
  const r = film.report.rewards;
  const earned = r.total;
  const base: Profile = {
    ...p,
    money: p.money + earned,
    filmography: [...p.filmography, { film: { ...film, phase: 'done' }, careerId: p.career?.id, completedAt: now }],
    activeFilm: undefined,
  };
  const ms = milestonesFor(base, film, p.career?.id);
  const points = filmLegacy(film, isMasterpiece(film)) + ms.reduce((a, m) => a + m.legacy, 0);
  const director = p.career ? careerName(p.career) : 'Studio';
  const featured = recordFeats(base, featsEarned(ms), film.title, director, now);
  const { profile, outcome } = recordFilm(featured, film, earned, now, { points, milestones: ms.map((m) => m.text) });
  const done = withRng(profile, (rng) => afterDelivery(profile, film, rng));
  return { ok: true, profile: { ...done.value, seed: done.profile.seed }, fired: outcome.fired, outcome };
}

/** Facts for the red carpet moment. */
export function redCarpet(film: Film) {
  return {
    arrivals: film.roles.filter((r) => r.actor).map((r) => ({ role: r.name, actor: r.actor!, star: r.actor!.starPower })),
    weeks: weeksUsed(film),
    spent: spent(film),
    climax: film.scenes.flatMap((s) => s.beats).filter((b) => actionById(b.actionId).climax).length,
  };
}

export type PosterTier = 'plain' | 'standard' | 'masterpiece';
/**
 * Which poster a film gets: flagship projects, classics and masterpieces get the gold-framed
 * masterpiece poster (a classic its own painting); a flop, after its premiere, the plain drawn one.
 */
export function posterTier(film: Pick<Film, 'contract'> & Partial<Pick<Film, 'franchise' | 'grade' | 'marketing'>> & { results?: FilmResults }): PosterTier {
  if (film.contract.tag === 'flagship' || film.franchise?.classicId || isMasterpiece(film as Film)) return 'masterpiece';
  const r = film.results;
  if (r && (r.criticsRating + r.publicRating) / 2 < TUNING.posters.plainBelow) return 'plain';
  return 'standard';
}
