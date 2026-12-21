// Milestone 8: actor careers across films, and sequels/franchises.
//
// Actor careers: after each film the cast's star power moves with the result (hits and
// awards up, flops down), strong performances sharpen acting a little, and actors you
// cast while still unknown remember you (a fee discount for that director later).
//
// Sequels: a hit (grade B or better and box office at/above target) earns a sequel
// brief on the next board: same studio, genre and topic, a bigger budget, a built-in
// fanbase (buzz + opening), a bonus for bringing back the original lead, and a little
// critics fatigue.

import type { Actor, Contract, Film, Franchise, FranchiseRef, Grade, PosterScale, Profile, SavedCharacter } from './types';
import type { Rng } from './rng';
import { TUNING } from './tuning';
import { generateContract } from './contracts';
import { effectiveBoxOfficeTarget, posterKey } from './marketing';
import { chosenTake } from './shooting';
import { participants } from './script';

const A = () => TUNING.actorCareers;
const Q = () => TUNING.sequel;
const ORDER: Grade[] = ['A', 'B', 'C', 'D', 'F'];

/** Update the actor pool after a delivered film. */
export function updateActorCareers(pool: Actor[], film: Film): Actor[] {
  const grade = (film.grade ?? 'C') as Grade;
  const wins = film.results?.wins ?? [];
  const byId = new Map(film.roles.filter((r) => r.actor).map((r) => [r.actor!.id, r]));
  return pool.map((a) => {
    const role = byId.get(a.id);
    if (!role) return a;
    const share = role.billing === 'lead' ? 1 : A().otherShare;
    const myWins = wins.filter((w) => w.includes(a.name)).length + (role.billing === 'lead' && wins.includes('Best Picture') ? 1 : 0);
    const star = Math.round(A().starByGrade[grade] * share + myWins * A().starPerWin);
    const takes = film.scenes.filter((s) => !s.cut && participants(s).includes(role.id)).map((s) => chosenTake(s)?.score ?? 0);
    const avgTake = takes.length ? takes.reduce((x, y) => x + y, 0) / takes.length : 0;
    const discovered = (role.actor!.starPower < A().discoveredBelow) && !(a.discoveredBy ?? []).includes(film.directorId);
    return {
      ...a,
      starPower: Math.max(1, Math.min(100, a.starPower + star)),
      acting: Math.min(100, a.acting + (avgTake >= A().actingGainAt ? A().actingGain : 0)),
      films: (a.films ?? 0) + 1,
      wins: (a.wins ?? 0) + myWins,
      credits: [{ title: film.title, grade }, ...(a.credits ?? [])].slice(0, A().creditsKept),
      discoveredBy: discovered ? [...(a.discoveredBy ?? []), film.directorId] : a.discoveredBy,
      worked: film.careerId ? {
        ...(a.worked ?? {}),
        [film.careerId]: {
          films: (a.worked?.[film.careerId]?.films ?? 0) + 1,
          good: (a.worked?.[film.careerId]?.good ?? 0) + (grade === 'A' || grade === 'B' ? 1 : 0),
        },
      } : a.worked,
    };
  });
}

/** Past films with this career's director. */
export const workedWith = (actor: Actor, careerId?: string) => (careerId ? actor.worked?.[careerId] : undefined) ?? { films: 0, good: 0 };

/** Fee multiplier: discovery by this director profile, plus working together again in this career. */
export function loyaltyMult(actor: Actor, directorId: string, careerId?: string) {
  const w = workedWith(actor, careerId);
  const rel = Math.min(A().relationMax, w.films * A().relationPerFilm + w.good * A().relationGoodExtra);
  return (actor.discoveredBy?.includes(directorId) ? 1 - A().discoveryDiscount : 1) * (1 - rel);
}

/** Cast bond at the start of shooting from returning collaborators. */
export const returningBond = (film: Film) => Math.min(A().relationBondMax,
  film.roles.filter((r) => r.actor && workedWith(r.actor, film.careerId).films > 0).length * A().relationBond);

/**
 * A masterpiece: a B or better plus one standout — critics and audience both loving it, two
 * awards, or box office far past the target. It starts a franchise the studio keeps.
 */
export function isMasterpiece(film: Pick<Film, 'grade' | 'results' | 'contract' | 'marketing'> & Partial<Film>): boolean {
  const r = film.results;
  if (!r || !film.grade || ORDER.indexOf(film.grade) > 1) return false;
  const M = TUNING.legacy.masterpiece;
  // Franchise films (sequels, classics) ride their fans' hype: they need better reviews and can't
  // become masterpieces on box office alone.
  const series = !!film.franchise && ((film.franchise.number ?? 1) > 1 || !!film.franchise.classicId);
  const bar = series ? M.seriesExtra : 0;
  return (r.criticsRating >= M.criticsAt + bar && r.publicRating >= M.audienceAt + bar)
    || r.wins.filter((w) => !w.startsWith('Festival') && !w.startsWith('Golden Reel')).length >= M.winsAt + (series ? M.seriesWins : 0)
    || (!series && r.boxOffice >= effectiveBoxOfficeTarget(film as Film) * M.boxOfficeRatio && r.criticsRating >= M.cultCritics);
}

/** The poster art set for a budget ($K): small, mid-size or big productions. */
export const posterScale = (budget: number): PosterScale =>
  budget < TUNING.posters.lowBelow ? 'low' : budget < TUNING.posters.midBelow ? 'mid' : 'high';

/** The lasting franchise a delivered film belongs to, if any: its own, or a new one for a masterpiece. */
export function franchiseOf(film: Film): FranchiseRef | undefined {
  if (film.franchise?.id) return film.franchise as FranchiseRef;
  if (!isMasterpiece(film)) return undefined;
  return { id: `fr:${film.id}`, name: film.franchise?.name ?? film.title, number: film.franchise?.number ?? 1, artSeed: posterKey(film), artScale: posterScale(film.contract.budget) };
}

/** The characters a sequel brings back: everyone but the villains (each film needs a new threat). */
export const returningCharacters = (film: Film): SavedCharacter[] =>
  film.roles.filter((r) => r.type !== 'villain' && r.type !== 'coVillain').map((r) => ({ name: r.name, type: r.type, persona: r.persona }));

/** Add a delivered film to the studio's lasting franchises (creating one for a classic or a masterpiece). */
export function recordFranchise(list: Franchise[], film: Film): Franchise[] {
  const ref = franchiseOf(film);
  if (!ref) return list;
  const entry = {
    filmId: film.id, title: film.title, number: ref.number, careerId: film.careerId, directorName: film.directorName,
    grade: film.grade, boxOffice: film.results?.boxOffice ?? 0, critics: film.results?.criticsRating ?? 0,
    audience: film.results?.publicRating ?? 0, masterpiece: isMasterpiece(film),
  };
  const lead = film.roles.find((r) => r.type === 'main')?.actor?.id;
  const old = list.find((f) => f.id === ref.id);
  if (old) {
    if (old.films.some((f) => f.filmId === film.id)) return list;
    return list.map((f) => (f === old ? { ...f, leadActorId: f.leadActorId ?? lead, characters: returningCharacters(film), films: [...f.films, entry] } : f));
  }
  const fresh: Franchise = {
    id: ref.id, name: ref.name, genre: film.contract.genre, origin: ref.classicId ? 'classic' : 'masterpiece', classicId: ref.classicId,
    artSeed: ref.artSeed ?? film.id, artScale: ref.artScale ?? posterScale(film.contract.budget), studio: film.contract.studio, archetype: film.contract.archetype,
    secondaryGenre: film.contract.secondaryGenre, rating: film.contract.rating, runtime: film.runtime, topicId: film.topicId,
    leadActorId: lead, characters: returningCharacters(film), baseTarget: film.contract.boxOfficeTarget, baseBudget: film.contract.budget, films: [entry],
  };
  return [...list, fresh];
}

export function isHit(film: Film): boolean {
  if (!film.grade || !film.results) return false;
  return ORDER.indexOf(film.grade) <= ORDER.indexOf(Q().minGrade as Grade) && film.results.boxOffice >= effectiveBoxOfficeTarget(film) * Q().minBoxOfficeRatio;
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

/** The sequel brief for a hit film. */
export function sequelContract(rng: Rng, film: Film, level: number): Contract {
  const franchise = film.franchise?.name ?? film.title;
  const number = (film.franchise?.number ?? 1) + 1;
  const base = generateContract(rng, level, { archetype: film.contract.archetype, genre: film.contract.genre, kind: 'original' });
  const lead = film.roles.find((r) => r.type === 'main')?.actor;
  const budget = roundTo(film.contract.budget * Q().budgetMult, 500);
  const bonusGoals: Contract['bonusGoals'] = [
    ...(lead ? [{ kind: 'returningLead' as const, actorId: lead.id, name: lead.name, points: Q().returningLeadPoints }] : []),
    ...(film.topicId ? [{ kind: 'topic' as const, topicId: film.topicId, points: 3 }] : []),
  ];
  return {
    ...base,
    title: `${franchise} ${number}`,
    studio: film.contract.studio,
    genre: film.contract.genre,
    secondaryGenre: film.contract.secondaryGenre,
    rating: film.contract.rating,
    runtime: film.runtime,
    hardReqs: base.hardReqs.map((r) => (r.kind === 'runtime' ? { ...r, target: film.runtime } : r)),
    budget,
    boxOfficeTarget: roundTo(film.contract.boxOfficeTarget * Q().budgetMult, 500),
    marketing: roundTo(budget * TUNING.marketing.shareOfBudget, 100),
    bonusGoals,
    rewards: { fee: Math.round((base.rewards.fee * Q().rewardMult) / 5) * 5 },
    kind: undefined,
    pitch: {
      why: `"${film.title}" made ${film.contract.studio.name} money, and audiences want more.`,
      you: number >= 3 ? `You built this franchise. Only you can take it further.` : `You made the first one. ${film.contract.studio.name} wants you back.`,
    },
    sequelOf: { filmId: film.id, franchise, number, topicId: film.topicId, leadActorId: lead?.id, characters: returningCharacters(film) },
  };
}

/** Premiere effects of being a sequel: fanbase buzz and opening, critics fatigue. */
export function franchiseEffect(film: Film) {
  const n = film.franchise?.number ?? 1;
  const G = TUNING.legacy;
  if (n < 2) return { buzz: film.franchise?.classicId ? G.classicBuzz : 0, opening: 1, critics: 0 };
  const legacy = film.franchise?.legacy;
  return {
    buzz: Q().buzzBonus + (legacy ? G.buzz : 0),
    opening: Q().openingMult * (legacy ? G.openingMult : 1),
    critics: -Math.min(Q().criticsFatigueMax, Q().criticsFatiguePer * (n - 1)),
  };
}

/** After delivery: update actors, and put a sequel brief on the board for a hit. */
export function afterDelivery(p: Profile, film: Film, rng: Rng): Profile {
  const actorPool = updateActorCareers(p.actorPool, film);
  const franchises = recordFranchise(p.franchises ?? [], film);
  const ref = franchiseOf(film);
  // The sequel takes the place of one of the briefs at your level (and a legacy offer of the same series).
  const sequel = p.career && isHit(film) ? sequelContract(rng, film, p.career.level) : undefined;
  const board = sequel
    ? [{ ...sequel, tag: 'match' as const, ...(ref ? { franchiseRef: { ...ref, number: sequel.sequelOf!.number, legacy: false } } : {}) },
      ...p.contractBoard.filter((c, i) => i !== 1 && !(ref && c.franchiseRef?.id === ref.id))]
    : p.contractBoard;
  return { ...p, actorPool, contractBoard: board, franchises };
}
