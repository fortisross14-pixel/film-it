// Contract (studio brief) generation.
// Contracts are generated from genre × runtime × budget tier × archetype. The career level
// (1–10) picks the studio tier and the budget tier: higher up, bigger studios and budgets.

import type { Archetype, BonusGoal, Contract, FlagshipGoal, Franchise, GenreId, Grade, HardRequirement } from './types';
import type { Rng } from './rng';
import { makeId } from './rng';
import { TUNING } from './tuning';
import { GENRE_IDS, GENRE_RATINGS, GENRE_REQUIRED_ROLES, genreCloseness, ratingIndex } from './data/genres';
import { actionById, GENRE_SIGNATURE_ACTIONS } from './data/actions';
import { GENRE_TONE } from './data/tones';
import { STUDIOS } from './data/studios';
import { TOPICS } from './data/topics';
import { workingTitle } from './titles';
import { CONTRACT_KINDS, sourceFor } from './data/kinds';
import { genreName } from './data/genres';
import { classicsFor } from './data/classics';

export const ARCHETYPE_NAMES: Record<Archetype, string> = {
  blockbuster: 'Blockbuster',
  award: 'Award-oriented',
  crowd: 'Crowd-pleaser',
  indie: 'Indie',
  tightship: 'Tight ship',
};

function pickBudgetTier(rng: Rng, archetype: Archetype, levelTier: number): number {
  switch (archetype) {
    case 'indie':
      return Math.max(0, levelTier - 2);
    case 'blockbuster':
      return levelTier;
    default:
      return Math.max(0, levelTier - rng.int(0, 1));
  }
}

const clampLevel = (level: number) => Math.max(1, Math.min(TUNING.ladder.maxLevel, Math.round(level)));

/** The archetype's grade weights, with the awards share moved to critics where awards are out of reach. */
export function levelWeights(archetype: Archetype, level: number): Contract['weights'] {
  const w = TUNING.weights[archetype];
  const prestige = TUNING.premiere.awardPrestige[clampLevel(level) - 1];
  const awards = w.awards * prestige;
  return { ...w, awards, critics: w.critics + (w.awards - awards) };
}

/** Director's fee at a C for a brief of this level and difficulty, $K. */
export function feeFor(level: number, difficulty: number): number {
  const T = TUNING.contracts;
  return Math.round(((T.feeBase + T.feePerLevel * level) * (1 + T.feePerDifficulty * (difficulty - 1))) / 5) * 5;
}

function pickRuntime(rng: Rng, archetype: Archetype): number {
  const opts = TUNING.contracts.runtimeOptions;
  if (archetype === 'blockbuster') return rng.pick(opts.slice(3));
  if (archetype === 'indie') return rng.pick(opts.slice(0, 5));
  return rng.pick(opts);
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

export interface GenerateOptions {
  /** Force fields (useful for tests and scripted tutorials). */
  archetype?: Archetype;
  genre?: GenreId;
  /** Genres the board may offer (default: all). */
  genres?: GenreId[];
  /** Studios that won't make an offer (they stopped working with you). */
  avoidStudios?: string[];
  /** Force a project kind (see data/kinds.ts). */
  kind?: string;
}

export function generateContract(rng: Rng, levelArg: number, opts: GenerateOptions = {}): Contract {
  const T = TUNING.contracts;
  const level = clampLevel(levelArg);
  const studioTier = TUNING.ladder.studioTier[level - 1];

  const willing = STUDIOS.filter((s) => !opts.avoidStudios?.includes(s.id));
  const pool = willing.length ? willing : STUDIOS;
  const studios = pool.filter((s) => s.tier === studioTier);
  const studio = rng.pick(studios.length ? studios : pool.filter((s) => s.tier <= studioTier).length ? pool.filter((s) => s.tier <= studioTier) : pool);
  const archetype = opts.archetype ?? rng.pick(TUNING.generatorArchetypes);
  const open = opts.genres?.length ? GENRE_IDS.filter((g) => opts.genres!.includes(g)) : GENRE_IDS;
  // Studios lean towards the genres they like.
  const liked = open.filter((g) => studio.likes?.includes(g));
  const genre = opts.genre ?? (liked.length && rng.chance(TUNING.contracts.studioTaste) ? rng.pick(liked) : rng.pick(open));
  const secondaryCandidates = open.filter((g) => g !== genre && genreCloseness(genre, g) > 0);
  const secondaryGenre = secondaryCandidates.length && rng.chance(0.3) ? rng.pick(secondaryCandidates) : undefined;

  const budgetTier = pickBudgetTier(rng, archetype, TUNING.ladder.budgetTier[level - 1]);
  const budget = roundTo(T.budgetTiers[budgetTier] * (0.8 + rng.next() * 0.4), 500);

  const runtime = pickRuntime(rng, archetype);
  const deadlineWeeks = Math.max(
    T.minDeadlineWeeks,
    Math.round(runtime * T.weeksPerMinute * T.deadlineModifier[archetype]) + budgetTier,
  );
  const ratings = GENRE_RATINGS[genre].filter((r) => !studio.maxRating || ratingIndex(r) <= ratingIndex(studio.maxRating));
  const rating = rng.pick(ratings.length ? ratings : ['PG' as const]);

  // ---- Hard requirements ----
  const hardReqs: HardRequirement[] = [{ kind: 'runtime', target: runtime, tolerance: T.runtimeTolerance }];
  for (const roleType of GENRE_REQUIRED_ROLES[genre] ?? []) hardReqs.push({ kind: 'role', roleType });

  const signature = GENRE_SIGNATURE_ACTIONS[genre].filter((id) => ratingIndex(actionById(id).minRating) <= ratingIndex(rating));
  if (signature.length && rng.chance(0.7)) hardReqs.push({ kind: 'action', actionId: rng.pick(signature) });
  else hardReqs.push({ kind: 'tone', tone: GENRE_TONE[genre], count: 1 });
  if (archetype === 'blockbuster' || archetype === 'crowd' || (budgetTier >= 2 && rng.chance(0.5))) {
    hardReqs.push({ kind: 'leadStarPower', min: T.leadStarPowerMin[budgetTier] });
  }
  if (rating !== 'G' && rng.chance(0.25)) hardReqs.push({ kind: 'maxRating', rating });

  // ---- Bonus goals ----
  const bonusGoals: BonusGoal[] = [];
  const topicCandidates = TOPICS.filter((t) => t.genreFit[genre] >= 80);
  if (topicCandidates.length && rng.chance(0.6)) {
    bonusGoals.push({ kind: 'topic', topicId: rng.pick(topicCandidates).id, points: 3 });
  }
  // Targets follow the genre's market: a drama isn't held to an action film's numbers.
  const market = TUNING.premiere.genreMarket[genre] / T.marketNorm;
  const baseTarget = budget * T.boxOfficeMultiple[archetype] * market;
  const boxOfficeTarget = roundTo(baseTarget, 500);
  switch (archetype) {
    case 'award':
    case 'indie':
      bonusGoals.push({ kind: 'festivalNomination', points: 4 });
      if (rng.chance(0.5)) bonusGoals.push({ kind: 'criticsAtLeast', min: 75, points: 3 });
      break;
    case 'tightship':
      bonusGoals.push({ kind: 'underBudget', pct: 10, points: 4 });
      break;
    default:
      bonusGoals.push({ kind: 'boxOffice', min: roundTo(boxOfficeTarget * 1.5, 500), points: 4 });
  }

  // ---- Difficulty & rewards ----
  const tightness = deadlineWeeks / Math.max(1, runtime * T.weeksPerMinute); // <1 = tight
  let difficulty = 1 + budgetTier * 0.6 + (studio.tier - 1) * 0.4 + (hardReqs.length - 1) * 0.35;
  if (tightness < 0.95) difficulty += 0.8;
  difficulty = Math.max(1, Math.min(5, Math.round(difficulty)));

  // ---- Project kind: why the studio makes it (drawn last so earlier draws stay stable) ----
  const kinds = CONTRACT_KINDS.filter((k) => k.archetypes.includes(archetype) && (!k.genres || k.genres.includes(genre)) && (k.minLevel ?? 1) <= level);
  const kind = (opts.kind && CONTRACT_KINDS.find((k) => k.id === opts.kind)) || (kinds.length ? rng.pick(kinds) : CONTRACT_KINDS[0]);
  const why = rng.pick(kind.why)
    .replace('{source}', sourceFor(genre, rng.int(0, 2)))
    .replace('{n}', String(rng.int(2, 12)))
    .replace('{studio}', studio.name)
    .replace('{genre}', genreName(genre).toLowerCase());
  const target = kind.fx.target ? roundTo(boxOfficeTarget * kind.fx.target, 500) : boxOfficeTarget;
  if (kind.fx.target) {
    const bo = bonusGoals.find((b) => b.kind === 'boxOffice');
    if (bo && bo.kind === 'boxOffice') bo.min = roundTo(target * 1.5, 500);
  }

  const rewards = { fee: Math.round((feeFor(level, difficulty) * (kind.fx.fee ?? 1)) / 5) * 5 };

  return {
    id: makeId('con', rng),
    title: workingTitle(rng, genre),
    studio,
    archetype,
    genre,
    secondaryGenre,
    runtime,
    runtimeTolerance: T.runtimeTolerance,
    budget,
    deadlineWeeks,
    rating,
    hardReqs,
    bonusGoals,
    weights: levelWeights(archetype, level),
    delivery: { ...TUNING.delivery[archetype] },
    boxOfficeTarget: target,
    kind: kind.id,
    pitch: { why, you: level <= 2 ? `${studio.name} is giving a new director a chance.` : `${studio.name} has been following your work.` },
    marketing: roundTo(budget * TUNING.marketing.shareOfBudget, 100),
    difficulty,
    level,
    rewards,
  };
}

export interface BoardOptions {
  level: number;
  lastGrade?: Grade;
  genres?: GenreId[];
  avoidStudios?: string[];
  /** The career's genre mastery (0–100): opens tailored and landmark briefs. */
  mastery?: Partial<Record<GenreId, number>>;
  /** Active title perks (Box Office King raises budgets). */
  perks?: string[];
  /** Title of the career's last film, for the pitch. */
  lastTitle?: string;
  /** Films made in this career and studio confidence: open flagship projects. */
  films?: number;
  confidence?: number;
  /** Commercial reputation 0–100 (60 = hits its targets): proven hit-makers face higher box-office targets. */
  commercialRep?: number;
  /** Careers finished before this one: flagships only open once the studio has some history. */
  pastCareers?: number;
  /** The last film was a flagship: the next board doesn't offer another straight away. */
  lastFlagship?: boolean;
  /** The studio's lasting franchises: flagships continue classics already made. */
  franchises?: Franchise[];
}

/**
 * The next film of a lasting franchise: its studio, genre and look, a bigger budget, legacy hype
 * at the premiere, and a bonus for bringing back its lead.
 */
export function franchiseSequel(rng: Rng, fr: Franchise, level: number): Contract {
  const G = TUNING.legacy;
  const last = fr.films[fr.films.length - 1];
  const number = (last?.number ?? 0) + 1;
  const base = generateContract(rng, level, { archetype: fr.archetype, genre: fr.genre, kind: 'original' });
  const budget = roundTo(Math.max(base.budget, fr.baseBudget) * G.budgetMult, 500);
  const best = [...fr.films].sort((a, b) => b.boxOffice - a.boxOffice)[0];
  return {
    ...base,
    title: `${fr.name} ${number}`,
    studio: fr.studio,
    genre: fr.genre,
    secondaryGenre: fr.secondaryGenre,
    rating: fr.rating ?? base.rating,
    runtime: fr.runtime,
    hardReqs: base.hardReqs.map((r) => (r.kind === 'runtime' ? { ...r, target: fr.runtime } : r)),
    budget,
    boxOfficeTarget: roundTo(Math.max(base.boxOfficeTarget * (budget / base.budget), fr.baseTarget) * G.targetMult, 500),
    marketing: roundTo(budget * TUNING.marketing.shareOfBudget, 100),
    bonusGoals: [
      ...(fr.leadActorId && last ? [{ kind: 'returningLead' as const, actorId: fr.leadActorId, name: 'the original lead', points: G.returningLeadPoints }] : []),
      ...(fr.topicId ? [{ kind: 'topic' as const, topicId: fr.topicId, points: 3 }] : []),
    ],
    rewards: { fee: Math.round((base.rewards.fee * G.feeMult) / 5) * 5 },
    kind: undefined,
    pitch: {
      why: `"${fr.name}" is back. ${fr.films.length} film${fr.films.length > 1 ? 's' : ''} so far; the best, "${best?.title ?? fr.name}", made ${Math.round((best?.boxOffice ?? 0) / 100) / 10}M. Fans are waiting.`,
      you: last?.directorName ? `${last.directorName} made the last one. ${fr.studio.name} wants a new chapter.` : '',
    },
    sequelOf: { filmId: last?.filmId ?? fr.id, franchise: fr.name, number, topicId: fr.topicId, leadActorId: fr.leadActorId, characters: fr.characters },
    franchiseRef: { id: fr.id, name: fr.name, number, classicId: fr.classicId, artSeed: fr.artSeed, artScale: fr.artScale ?? 'high', legacy: true },
  };
}

export const FLAGSHIP_GOALS: Record<FlagshipGoal, { name: string; why: string }> = {
  awards: { name: 'Awards contender', why: 'The studio wants the trophies this season: festival recognition and strong reviews.' },
  record: { name: 'Record breaker', why: 'The studio is betting big on the biggest opening of the year. Break the box office.' },
  cult: { name: 'Cult classic', why: 'A smaller, daring film the critics will still be talking about in twenty years.' },
  acclaim: { name: 'Masterpiece', why: 'No compromises: the studio wants the best-reviewed film of your career.' },
};

/** A top contract for a director the industry trusts, with one big ambition. */
function flagshipContract(rng: Rng, level: number, o: BoardOptions): Contract {
  const F = TUNING.flagship;
  const best = Object.entries(o.mastery ?? {}).filter(([g]) => !o.genres || o.genres.includes(g as GenreId))
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0]?.[0] as GenreId | undefined;
  const goal = rng.pick(['awards', 'record', 'cult', 'acclaim'] as FlagshipGoal[]);
  const lvl = Math.min(TUNING.ladder.maxLevel, level + F.levelUp);
  const c = generateContract(rng, lvl, { genre: best ?? (o.genres ? rng.pick(o.genres) : undefined), avoidStudios: o.avoidStudios, genres: o.genres });
  const G = F.goals;
  const scale = F.budget * (goal === 'cult' ? G.cult.budget : 1);
  const budget = roundTo(c.budget * scale, 500);
  const boxOfficeTarget = roundTo(c.boxOfficeTarget * (budget / c.budget), 500);
  const bonus: BonusGoal[] =
    goal === 'awards' ? [{ kind: 'festivalNomination', points: G.awards.points }, { kind: 'criticsAtLeast', min: G.awards.criticsMin, points: G.awards.points / 2 }]
    : goal === 'record' ? [{ kind: 'boxOffice', min: roundTo(boxOfficeTarget * G.record.boxOfficeMult, 500), points: G.record.points }]
    : goal === 'cult' ? [{ kind: 'criticsAtLeast', min: G.cult.criticsMin, points: G.cult.points }]
    : [{ kind: 'criticsAtLeast', min: G.acclaim.criticsMin, points: G.acclaim.points }];
  return {
    ...c,
    tag: 'flagship',
    flagship: goal,
    budget,
    boxOfficeTarget,
    marketing: roundTo((c.marketing ?? 0) * (budget / c.budget), 100),
    bonusGoals: [...bonus, ...c.bonusGoals.filter((b) => !bonus.some((x) => x.kind === b.kind))],
    rewards: { fee: Math.round((c.rewards.fee * F.fee) / 5) * 5 },
    pitch: { why: FLAGSHIP_GOALS[goal].why, you: '' },
  };
}

/** A flagship is a classic: a new one in the genre, or the next film of one the studio already made. */
function withClassic(rng: Rng, c: Contract, lvl: number, o: BoardOptions): Contract {
  const made = (o.franchises ?? []).filter((f) => f.origin === 'classic' && f.genre === c.genre);
  const fresh = classicsFor(c.genre).filter((k) => !made.some((f) => f.classicId === k.id));
  if (made.length && (!fresh.length || rng.chance(0.5))) {
    const seq = franchiseSequel(rng, rng.pick(made), lvl);
    return { ...c, studio: seq.studio, title: seq.title, runtime: seq.runtime, hardReqs: seq.hardReqs, secondaryGenre: seq.secondaryGenre,
      bonusGoals: [...c.bonusGoals, ...seq.bonusGoals.filter((b) => !c.bonusGoals.some((x) => x.kind === b.kind))],
      kind: undefined, sequelOf: seq.sequelOf, franchiseRef: seq.franchiseRef, pitch: { why: `${seq.pitch!.why} ${c.pitch?.why ?? ''}`, you: '' } };
  }
  if (!fresh.length) return c;
  const k = rng.pick(fresh);
  return { ...c, kind: undefined, title: k.name, franchiseRef: { id: `classic:${k.id}`, name: k.name, number: 1, classicId: k.id, artSeed: c.id },
    pitch: { why: `${k.pitch} ${c.pitch?.why ?? ''}`, you: '' } };
}

/** Why the studio wants you, from your record. */
function youLine(c: Contract, o: BoardOptions): string {
  const m = o.mastery?.[c.genre] ?? 0;
  const g = genreName(c.genre).toLowerCase();
  if (c.tag === 'flagship') return `After ${o.films ?? 'several'} films the studios trust you completely. This is a top project, and it's yours if you want it.`;
  if (c.tag === 'landmark') return `You're one of the best ${g} directors working. This is the film people will remember you for.`;
  if (m >= TUNING.mastery.tailoredAt) return `${c.studio.name} wants a ${g} specialist, and your ${g} films got noticed.`;
  if (o.lastTitle && c.level > 1) return `${c.studio.name} saw "${o.lastTitle}" and wants to work with you.`;
  return c.pitch?.you ?? '';
}

/**
 * The board for a career: two briefs at your level, then a safe one a level down — or a
 * stretch a level up after an A — and a locked teaser of what climbing opens up.
 */
export function generateBoard(rng: Rng, o: BoardOptions): Contract[] {
  const L = TUNING.ladder;
  const level = clampLevel(o.level);
  const board: Contract[] = [];
  const usedGenres = new Set<GenreId>();
  const add = (lvl: number, tag: Contract['tag'], locked = false) => {
    // Prefer variety in genre across the board.
    const g = { genres: o.genres, avoidStudios: o.avoidStudios };
    let c = generateContract(rng, lvl, g);
    for (let tries = 0; tries < 5 && usedGenres.has(c.genre); tries++) c = generateContract(rng, lvl, g);
    usedGenres.add(c.genre);
    board.push(locked ? { ...c, tag, locked } : { ...c, tag });
  };
  add(level, 'match');
  add(level, 'match');
  if (o.lastGrade === 'A' && level < L.maxLevel) add(level + 1, 'stretch');
  else if (level > 1) add(level - 1, 'safe');
  else add(level, 'match');
  if (level + L.teaserAhead <= L.maxLevel) add(level + L.teaserAhead, 'teaser', true);

  // Specialists get offers made for them: a tailored brief in their best genre, and from a
  // higher mastery a landmark project a level up. They replace the second 'match'.
  const M = TUNING.mastery;
  const best = Object.entries(o.mastery ?? {}).filter(([g]) => !o.genres || o.genres.includes(g as GenreId))
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0] as [GenreId, number] | undefined;
  if (best && best[1] >= M.tailoredAt) {
    const landmark = best[1] >= M.landmarkAt;
    const lvl = landmark ? Math.min(L.maxLevel, level + 1) : level;
    const epicOk = ['drama', 'action', 'fantasy', 'romance'].includes(best[0]);
    const kind = landmark ? (lvl >= 5 && epicOk ? 'epic' : 'adaptation') : undefined;
    const c = generateContract(rng, lvl, { genre: best[0], avoidStudios: o.avoidStudios, kind });
    const budget = roundTo(c.budget * M.tailoredBudget, 500);
    const scale = budget / c.budget;
    const special: Contract = {
      ...c,
      tag: landmark ? 'landmark' : 'tailored',
      budget,
      boxOfficeTarget: roundTo(c.boxOfficeTarget * scale, 500),
      marketing: roundTo((c.marketing ?? 0) * scale, 100),
      rewards: { fee: Math.round((c.rewards.fee * M.tailoredFee) / 5) * 5 },
    };
    const i = board.findIndex((x, k) => k > 0 && x.tag === 'match');
    board[i >= 0 ? i : 1] = special;
  }

  // Flagship: a director with a record and the studios' trust gets a top project, on top of the rest.
  const F = TUNING.flagship;
  if ((o.films ?? 0) >= F.minFilms && (o.confidence ?? 0) >= F.minConfidence && (o.pastCareers ?? 0) >= F.minPastCareers && !o.lastFlagship) {
    const f = flagshipContract(rng, level, o);
    board.splice(1, 0, withClassic(rng, f, f.level, o));
  }

  // Box Office King: studios trust you with more money.
  const kingMult = o.perks?.includes('boxOfficeKing') ? TUNING.titles.boxOfficeKingBudget : 1;
  // Studios expect more from a director who keeps beating their numbers.
  const E = TUNING.expectations;
  const expect = 1 + Math.max(0, (o.commercialRep ?? E.from) - E.from) * E.perPoint;
  return board.map((c) => {
    const scaled = (kingMult === 1 && expect === 1) || c.locked ? c : {
      ...c,
      budget: roundTo(c.budget * kingMult, 500),
      boxOfficeTarget: roundTo(c.boxOfficeTarget * kingMult * expect, 500),
      marketing: roundTo((c.marketing ?? 0) * kingMult, 100),
    };
    return { ...scaled, pitch: { why: scaled.pitch?.why ?? '', you: youLine(scaled, o) } };
  });
}

/**
 * Sometimes a board brings back one of the studio's lasting franchises, in any career: its next
 * film, at this career's level. Not when it's already on the board or being made.
 */
export function legacyOffer(rng: Rng, franchises: Franchise[], level: number, exclude: string[]): Contract | undefined {
  const open = franchises.filter((f) => !exclude.includes(f.id));
  if (!open.length || !rng.chance(TUNING.legacy.offerChance)) return undefined;
  return { ...franchiseSequel(rng, rng.pick(open), level), tag: 'match' };
}
