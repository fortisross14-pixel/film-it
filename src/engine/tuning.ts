// All balance numbers live here. Values are first guesses; tune at the end.
// Money is in $K (thousands of dollars) everywhere in the engine.

import type { Archetype, DeliveryStrictness, ExpectationWeights, GenreId, Grade, Rarity, TalentPackId } from './types';

export interface PostFx { theme?: number; moments?: number; fx?: number; sound?: number; cost?: number; weeks?: number; buzz?: number; critics?: number }
export interface EventFx { cost?: number; weeks?: number; money?: number; bond?: number; fatigue?: number; buzz?: number; critics?: number }

export const TUNING = {
  /** The universe: the industry's all-time films (per genre) and legacy points. */
  universe: {
    /** The industry's biggest film per genre ($K, ± jitter); each next one is `decay` × the previous. */
    genreRecord: { action: 2_600_000, scifi: 2_300_000, fantasy: 2_000_000, comedy: 1_300_000, thriller: 1_200_000, horror: 1_100_000, romance: 1_100_000, drama: 1_000_000 } as Record<string, number>,
    /** The 20th film of each genre ($K): the bar to enter a genre's chart. */
    genreFloor: { action: 650_000, scifi: 580_000, fantasy: 520_000, comedy: 300_000, thriller: 280_000, horror: 230_000, romance: 300_000, drama: 280_000 } as Record<string, number>,
    recordJitter: 0.15, filmsPerGenre: 20, topN: 10,
    legacy: {
      grade: { A: 12, B: 7, C: 3, D: 1, F: 0 } as Record<string, number>,
      win: 4, nomination: 1, masterpiece: 20,
      allTime: 100, topTen: 40, genreRecord: 35, genreTop3: 22, genreTop10: 12, genreTop20: 5, careerBest: 3, ratingRecord: 25,
    },
  },
  /** Portrait art: the strongest skill picks the expression when at least this high, else calm. */
  portraits: { expressiveSkill: 70 },
  /** Minimum final score for each letter grade. */
  gradeThresholds: { A: 90, B: 75, C: 48, D: 34, F: 0 },
  saveVersion: 9,

  contracts: {
    /** Box-office targets follow the genre's market size: target × (genreMarket / marketNorm). */
    marketNorm: 0.85,
    runtimeOptions: [85, 90, 95, 100, 105, 110, 120, 130],
    runtimeTolerance: 5,
    /** Chance an offer is in one of the studio's favourite genres. */
    studioTaste: 0.7,
    /** Budget tiers in $K. Index = budget tier (0 = micro). */
    budgetTiers: [3_000, 10_000, 25_000, 60_000, 150_000],
    /** Deadline weeks per minute of runtime, before archetype modifiers. */
    weeksPerMinute: 0.16,
    minDeadlineWeeks: 10,
    /** Box office target as a multiple of budget, per archetype. */
    boxOfficeMultiple: {
      blockbuster: 2.5,
      award: 1.5,
      crowd: 2.5,
      indie: 2.0,
      tightship: 2.0,
    } satisfies Record<Archetype, number>,
    deadlineModifier: {
      blockbuster: 1.1,
      award: 1.1,
      crowd: 1.0,
      indie: 0.9,
      tightship: 0.8,
    } satisfies Record<Archetype, number>,
    leadStarPowerMin: [35, 45, 55, 65, 72], // by budget tier
    /** Director's fee at a C grade, $K: base + perLevel × level, × (1 + perDifficulty × (difficulty − 1)). */
    feeBase: 18,
    feePerLevel: 4,
    feePerDifficulty: 0.15,
  },

  /** Expectation profiles: weights for studio satisfaction. Each sums to 1. */
  weights: {
    blockbuster: { boxOffice: 0.5, public: 0.35, critics: 0.1, awards: 0.05 },
    award: { boxOffice: 0.3, public: 0.15, critics: 0.3, awards: 0.25 },
    crowd: { boxOffice: 0.35, public: 0.5, critics: 0.1, awards: 0.05 },
    indie: { boxOffice: 0.1, public: 0.1, critics: 0.45, awards: 0.35 },
    tightship: { boxOffice: 0.3, public: 0.3, critics: 0.2, awards: 0.2 },
  } satisfies Record<Archetype, ExpectationWeights>,

  /** How harshly each archetype applies the delivery penalties (× the curves below). */
  delivery: {
    blockbuster: { late: 1.0, overBudget: 0.8 },
    award: { late: 0.8, overBudget: 0.8 },
    crowd: { late: 1.0, overBudget: 1.0 },
    indie: { late: 1.0, overBudget: 1.3 },
    tightship: { late: 1.6, overBudget: 1.6 },
  } satisfies Record<Archetype, DeliveryStrictness>,

  /**
   * Penalty curves: [x, points off satisfaction], linearly interpolated, capped at the last point.
   * Late: x = weeks late. Over budget: x = % over budget.
   */
  latePenalty: [[0, 0], [1, 2], [2, 5], [3, 10], [4, 18], [6, 35], [8, 60], [10, 82]] as [number, number][],
  overBudgetPenalty: [[0, 0], [5, 2], [10, 5], [20, 12], [35, 30], [50, 60], [75, 82]] as [number, number][],

  /** Archetypes offered by the generator (MVP: 3; set to all 5 later if wanted). */
  generatorArchetypes: ['blockbuster', 'award', 'indie', 'crowd', 'tightship'] as Archetype[],

  /**
   * The career ladder. A career makes up to maxFilms films; each grade moves the level
   * (an F drops two levels). The level picks the studio tier and budget tier of the board.
   */
  ladder: {
    maxLevel: 10,
    maxFilms: 10,
    climb: { A: 2, B: 1, C: 1, D: 0, F: -2 } satisfies Record<Grade, number>,
    /** Index = level − 1. */
    studioTier: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5],
    budgetTier: [0, 0, 1, 1, 2, 2, 3, 3, 4, 4],
    /** Board: two briefs at your level, one safe (level − 1) or a stretch (level + 1 after an A), and a locked teaser this far up. */
    teaserAhead: 2,
  },

  /** Genres open from the start, and the level a career must reach to open the others for good. */
  genres: {
    start: ['drama', 'romance', 'comedy', 'action', 'thriller'] as GenreId[],
    unlockAtLevel: { horror: 3, scifi: 5, fantasy: 7 } as Partial<Record<GenreId, number>>,
  },

  /** Money ($K) a new studio starts with. */
  startingMoney: 100,

  actors: {
    /** Starting roster: commons and uncommons only. */
    startRoster: { common: 16, uncommon: 10 } satisfies Partial<Record<Rarity, number>>,
    /** Fresh faces who turn up when the roster runs dry in a casting session. */
    freshFaceOdds: { common: 0.7, uncommon: 0.3 } satisfies Partial<Record<Rarity, number>>,
    /** Star power range by rarity. Rarity is the biggest single lever on a film: keep the bands apart. */
    starPower: {
      common: [8, 32],
      uncommon: [22, 48],
      rare: [38, 64],
      epic: [58, 84],
      legendary: [80, 100],
    } satisfies Record<Rarity, [number, number]>,
    acting: {
      common: [22, 52],
      uncommon: [32, 62],
      rare: [46, 74],
      epic: [62, 88],
      legendary: [80, 99],
    } satisfies Record<Rarity, [number, number]>,
    /** How many of the named stars (in FAMOUS order, alternating) are legendary; the rest are epic. */
    legendaryFamous: 12,
    /** A duplicate named star from a pack makes yours more famous instead. */
    duplicateStar: 5,
    duplicateActing: 2,
    /** Chance a common/uncommon/rare card is a hidden gem (low star, high acting). */
    hiddenGemChance: 0.12,
    hiddenGemActing: [64, 84] as [number, number],
    traitChance: 0.35,
  },

  /**
   * Talent packs: 3 new actors each. Odds by agency level (0 = none, 1 = Talent agency,
   * 2 = Star agency). Star packs need the Talent agency. Epic cards are unnamed until the
   * Star agency, which also brings legendary cards: always named stars.
   */
  talentPacks: {
    casting: { name: 'Casting call', cards: 3, price: 100, requires: undefined, odds: [
      { common: 0.45, uncommon: 0.55 },
      { uncommon: 0.35, rare: 0.5, epic: 0.15 },
      { rare: 0.5, epic: 0.35, legendary: 0.15 },
    ] },
    star: { name: 'Star pack', cards: 3, price: 300, requires: 'agency1', guaranteed: 'epic', odds: [
      { rare: 1 },
      { rare: 0.4, epic: 0.6 },
      { epic: 0.55, legendary: 0.45 },
    ] },
  } as Record<TalentPackId, { name: string; cards: number; price: number; requires?: string; guaranteed?: Rarity; odds: Partial<Record<Rarity, number>>[] }>,
  /** Which pack a grade earns (an A earns a Star pack once you have the Talent agency, else a Casting call). */
  packForGrade: { A: 'star', B: 'casting' } as Partial<Record<Grade, TalentPackId>>,

  /** Equipment ceilings: a set's tier caps the takes shot on it (averaged with the director's shooting ceiling). */
  gear: {
    setCeiling: { basic: 72, advanced: 86, premium: 100 },
    /**
     * How hard a ceiling bites: effective ceiling = 100 − (100 − ceiling) × weight. Below 1, a
     * talented young director with basic gear can still make a great film; gear adds reliability.
     */
    ceilingWeight: 0.6,
  },

  /** Genre mastery per career (0–100): gain per film by grade; close genres learn a share. */
  mastery: {
    gain: { A: 24, B: 18, C: 12, D: 6, F: 3 } satisfies Record<Grade, number>,
    secondaryShare: 0.4,
    closeShare: 0.25,
    /** Quality points in that genre at 100 mastery (script and takes). */
    bonusAt100: 8,
    /** Tiers: lower bound and name. */
    tiers: [[80, 'Genre master'], [60, 'Recognized expert'], [40, 'Specialist'], [20, 'Experienced'], [0, 'Newcomer']] as [number, string][],
    /** From this mastery the board offers a tailored brief in the genre; from landmarkAt, a landmark project. */
    tailoredAt: 40,
    landmarkAt: 70,
    tailoredBudget: 1.25,
    tailoredFee: 1.2,
  },

  /** Career titles: at most this many perks active at once. */
  titles: {
    maxActive: 2,
    boxOfficeKingBudget: 1.15,
    festivalCut: 5,
    actorsBond: 20,
    favoriteDelivery: 0.7,
    auteurCritics: 3,
    comebackF: 0.6,
  },

  /** An achieved ambition pays this into the studio money ($K). */
  ambitionReward: 400,

  /**
   * Production events: a small chance each shooting week of a situation with two choices.
   * Option 0 is the active choice, option 1 the default if you ignore it. Effects: cost (share of
   * budget), weeks (each also costs a crew week), money back (share of budget), bond, fatigue
   * (all cast), buzz and critics points at the premiere.
   */
  /**
   * The screenwriter turns your key scenes into the full script, guided by a focus and a style.
   * The script score is mostly the key scenes, plus how well focus and style suit the film.
   */
  writing: {
    keyWeight: 0.4, writerWeight: 0.4, focusWeight: 0.1, styleWeight: 0.1,
    /** How a key scene's writing is scored: writer quality, their feel for the scene's tone, their feel for the style. */
    sceneQuality: 0.6, sceneTone: 0.2, sceneStyle: 0.2,
    /** Quality the studio's assigned writer aims at, by career level 1–10 (closest writer, with a little luck). */
    studioQuality: [40, 45, 50, 55, 60, 64, 68, 72, 76, 80],
    studioJitter: 12,
    /** Writers you can hire: up to this many quality points above the studio's pick. */
    hireReach: 18,
    hireShown: 6,
    /** Hired fee = budget × share × (quality/100)²; writers you worked with this career are cheaper. */
    feeShare: 0.05,
    workedDiscount: 0.25,
    /** Share of a take's dialogue meter that comes from how well the scene was written. */
    dialogueLines: 0.2,
    /** Fit 0–100 of each focus and style per genre. */
    focusFit: {
      dialogue: { drama: 95, romance: 85, comedy: 75, thriller: 65, scifi: 50, fantasy: 45, horror: 40, action: 35 },
      action: { action: 95, scifi: 75, fantasy: 70, thriller: 65, horror: 45, comedy: 40, drama: 25, romance: 20 },
      emotion: { drama: 95, romance: 95, fantasy: 60, scifi: 50, comedy: 45, horror: 40, thriller: 40, action: 40 },
      suspense: { thriller: 95, horror: 95, scifi: 65, action: 60, drama: 50, fantasy: 45, romance: 30, comedy: 25 },
      humor: { comedy: 100, romance: 65, action: 50, fantasy: 50, scifi: 40, horror: 35, drama: 30, thriller: 25 },
      spectacle: { fantasy: 95, scifi: 95, action: 85, thriller: 40, horror: 45, romance: 35, comedy: 35, drama: 25 },
    },
    styleFit: {
      classic: { drama: 85, romance: 80, thriller: 70, fantasy: 70, action: 60, comedy: 60, scifi: 60, horror: 55 },
      naturalistic: { drama: 95, romance: 75, thriller: 60, comedy: 55, horror: 50, scifi: 45, action: 40, fantasy: 30 },
      witty: { comedy: 95, romance: 80, action: 65, thriller: 55, scifi: 55, fantasy: 50, drama: 45, horror: 40 },
      dark: { horror: 95, thriller: 90, drama: 65, scifi: 65, fantasy: 55, action: 55, romance: 25, comedy: 25 },
      lyrical: { romance: 90, fantasy: 90, drama: 80, scifi: 60, horror: 45, thriller: 35, comedy: 30, action: 30 },
      pulpy: { action: 90, horror: 75, scifi: 75, thriller: 70, comedy: 60, fantasy: 60, romance: 30, drama: 25 },
    },
    /** What each kind of studio deal likes in a style (added to the fit). */
    styleArchetype: {
      award: { naturalistic: 10, lyrical: 10, pulpy: -10 },
      blockbuster: { pulpy: 8, witty: 5, naturalistic: -5 },
      crowd: { witty: 8, classic: 5 },
      indie: { naturalistic: 10, dark: 5, pulpy: -5 },
      tightship: { classic: 5 },
    },
    /** Connecting scenes the writer adds: one per this many filler minutes, within the bounds. */
    connectEvery: 7, connectMin: 2, connectMax: 14,
  },
  /** Poster art tier from the premiere: a masterpiece gets its own painting, a flop the plain drawn poster. */
  /** plainBelow: a flop's rating. Budgets ($K) below lowBelow get the small-production poster art, below midBelow the mid-size art. */
  /**
   * The awards season (awards.ts). Each category's driver (0–100) + the film's campaign is set
   * against a field of rival films (bell curve around fieldMean): the top `nominees` are
   * nominated, then a vote with winNoise picks the winner. Odds before the votes come from the
   * margin over fieldMean. Craft categories mix in a little of the critics' rating.
   */
  awards: {
    fieldSize: 8, nominees: 5, fieldMean: 68, fieldSpread: 10,
    nominationNoise: 9, winNoise: 7,
    favouriteAt: 8, contenderAt: 0, longshotAt: -10,
    criticsShare: 0.2, fxPerPoint: 3,
    /** Per-category shift, so every category is equally hard to reach (raw drivers run on different scales). */
    offset: { picture: -14, director: -10, lead: 6, supporting: 6, screenplay: -21, cinematography: 1, editing: -3, score: -6, vfx: -13, design: 4 } as Record<string, number>,
    /** The genre awards (Golden Reels): a field this much weaker than the academy's. */
    genreShow: { fieldShift: -5 },
    /** A much-loved film lifts all its categories (Best Picture driver above `from`). */
    halo: { from: 64, perPoint: 0.6 },
    /** Original score: the music package's bonus. */
    music: { library: -8, composer: 5, star: 12 } as Record<string, number>,
    /** Attention by career level: small early films are noticed less (never shut out). */
    visibility: [-8, -7, -6, -5, -4, -3, -2, -1, 0, 1],
    campaign: { cut: -2, standard: 0, push: 3 } as Record<string, number>,
    /** Release plan's `awards` value × this (awards season +4, streaming −5). */
    releasePoints: 50,
    festivalBoost: 3,
  },
  /** Box-office targets rise with commercial reputation above `from` (60 = on target), by perPoint per point. */
  expectations: { from: 60, perPoint: 0.022 },
  posters: { plainBelow: 45, lowBelow: 7_000, midBelow: 40_000 },
  /**
   * Flagship projects: a top contract offered to a director with a record (films made) and the
   * studios' trust (confidence). Each has one ambition, worth big bonus points, and gets a
   * masterpiece poster.
   */
  /**
   * Lasting franchises. A masterpiece (grade B+ and one of: big critics and audience scores, two
   * awards, or box office far past target) starts a franchise the studio keeps; so does making a
   * classic. Their sequels come back on later boards, in any career, with legacy hype.
   */
  legacy: {
    /**
     * A film becomes a masterpiece (B or better) with acclaim (critics AND audience), several awards,
     * or a runaway hit that critics respect. Sequels and classics need seriesExtra more acclaim, and no box-office route.
     */
    masterpiece: { criticsAt: 87, audienceAt: 84, winsAt: 3, seriesWins: 2, boxOfficeRatio: 4, cultCritics: 72, seriesExtra: 5 },
    offerChance: 0.3, minCareerFilms: 1,
    budgetMult: 1.3, targetMult: 1.15, feeMult: 1.4,
    buzz: 12, openingMult: 1.2, classicBuzz: 6, returningLeadPoints: 5,
  },
  flagship: {
    minFilms: 4, minConfidence: 80, minPastCareers: 2, levelUp: 1, budget: 1.4, fee: 1.6,
    goals: {
      awards: { criticsMin: 80, points: 8 },
      record: { boxOfficeMult: 2, points: 8 },
      cult: { budget: 0.6, criticsMin: 75, points: 8 },
      acclaim: { criticsMin: 86, points: 9 },
    },
  },
  events: {
    chance: 0.22,
    minWeek: 2,
    maxPerFilm: 3,
    tiredAt: 40,
    financingAt: 0.75,
    fx: {
      executive: [{ cost: 0.01, buzz: 4 }, { bond: 4 }],
      storm: [{ weeks: 1 }, { cost: 0.015, critics: -1 }],
      improv: [{ critics: 3, buzz: -2 }, {}],
      supporting: [{ cost: 0.01, critics: 2, bond: 5 }, {}],
      composer: [{ cost: 0.03, critics: 2, buzz: 3 }, {}],
      financing: [{ money: 0.08, critics: -3 }, {}],
      tired: [{ weeks: 1, fatigue: -25 }, { fatigue: 8, bond: -4 }],
      testScreening: [{ weeks: 1, buzz: 4 }, { critics: 2, buzz: -3 }],
      press: [{ buzz: 5, fatigue: 6 }, { bond: 5 }],
    } as Record<string, [EventFx, EventFx]>,
  },

  /** The Showman ('crowd' specialty): buzz and audience. */
  crowd: { buzz: 15, publicBonus: 4 },

  directors: {
    maxLevel: 10,
    /** Genre affinity effect on every phase's quality (points). */
    affinityMatch: 5,
    affinityClose: 0,
    affinityFar: -4,
    /** Genre masters: bonus in their genre, small bonus everywhere else. */
    masterGenreBonus: 12,
    masterOtherBonus: 4,
    /** Specialty bonus grows per level: base × (1 + perLevel × (level - 1)). */
    specialtyPerLevel: 0.08,
    writerQualityBonus: 10,
    writerCostDiscount: 0.12,
    /** Budget Master: crew, set rental and writing cost less. */
    budgetDiscount: 0.2,
    /** Clockwork Director: less fatigue, faster post. */
    scheduleFatigueCut: 0.3,
    schedulePostDaysCut: 0.3,
    /** Festival Darling: critics bonus, lower festival bar. */
    festivalCritics: 6,
    festivalThresholdCut: 5,
  },

  /** Who the characters are (personality, arc, tie to the hero) and whether the key scenes pay it off. */
  characters: {
    points: { shown: 30, suits: 15, arc: 35, bond: 20 },
    /** "Never changes" is easy to pay off: share of the arc points it gives. */
    steadfast: 0.7,
    /** Score of a character nobody has thought about. */
    flat: 30,
    /** Shooting: dialogue points when everyone in the scene scores 100, and the meter a tie lifts. */
    dialogueMax: 4, bondMeter: 3, bondCap: 6,
    /** Casting: share of a part's needs that comes from the personality. */
    skillWeight: 0.3,
    /** Awards: acting points per character point above 50. */
    awardsPer: 0.04,
  },

  script: {
    minRuntime: 60,
    maxRuntime: 180,
    /** One key scene per act: the opening, the middle and the ending. */
    minScenes: 3,
    maxScenes: 3,
    /** Where Act II and Act III start (share of runtime). */
    actBreaks: [0.25, 0.75],
    /** Scene count → pacing score (index = number of scenes; 4+ only in older drafts). */
    sceneCountScore: [0, 30, 70, 100, 100, 100, 85, 65],
    /** Scene length as a share of runtime. Filler fills the rest. */
    durationShare: { short: 0.12, medium: 0.18, long: 0.25 },
    /** Beats per scene → depth score (index = beats; 4+ uses the last). 1 shallow, 2 ideal, 3 good, 4 too complex. */
    depthByBeats: [0, 30, 100, 85, 45],
    /** Passive beats (impact 0, e.g. "watches") count as this much of a beat for depth. */
    passiveBeatWeight: 0.5,
    roleLimits: { main: [1, 1], villain: [0, 1], coVillain: [0, 1], romanticInterest: [0, 1], comicRelief: [0, 1], supporting: [0, 2] },
    /** Coverage (real scenes vs filler) with diminishing returns above the knee. */
    coverageKnee: 0.54,
    coverageKneeScore: 85,
    /** Scene profile: share from the tone vs from its actions. */
    toneWeightInScene: 0.5,
    /** Fit: score = 100 - weighted distance × this. */
    fitDistanceScale: 1.6,
    topicMultMin: 0.75,
    topicMultMax: 1.1,
    noTopicMult: 0.85,
    secondaryGenreWeight: 0.3,
    /** Structure points. */
    openingWithMain: 20,
    climaxEnding: 40,
    escalation: 20,
    toneVariety: 20,
    /** Share of it for two tones across the three acts. */
    twoTones: 0.7,
    /** Under this share of key scenes the notes warn that they are short. */
    thinBelow: 0.45,
    /** Characters. */
    unusedRolePenalty: 20,
    mainPresenceShare: 0.6,
    purposePenalty: 10,
    /** Weights of the quality components. */
    qualityWeights: { fit: 0.18, depth: 0.25, structure: 0.17, characters: 0.25, coherence: 0.06, pacing: 0.09 },
    /** Share of the characters score from who they are (the rest: everyone is used and does their job). */
    personaShare: 0.5,
    /** Writing cost, $K: per scene, per beat, plus the action's own cost. Scaled by duration. */
    sceneBaseCost: 120,
    beatCost: 40,
    durationCostMult: { short: 0.8, medium: 1, long: 1.3 },
    /** Writing costs × budget / referenceBudget, clamped. */
    referenceBudget: 25_000,
    budgetScaleMin: 0.15,
    budgetScaleMax: 3,
  },

  casting: {
    cardsPerDraw: 3,
    /** Redraw fee = baseFeeShare × budget × 2^(paid redraws so far): 1×, 2×, 4×… */
    redrawFeeShare: 0.004,
    redrawFeeMin: 15,
    /** Rarity weights per billing tier (lead draws lean to stars). */
    rarityWeights: {
      lead: { common: 1, uncommon: 2, rare: 4, epic: 8, legendary: 14 },
      second: { common: 1, uncommon: 2, rare: 3, epic: 5, legendary: 6 },
      support: { common: 2, uncommon: 2, rare: 2, epic: 2, legendary: 1.5 },
      minor: { common: 4, uncommon: 3, rare: 2, epic: 0.5, legendary: 0.2 },
    },
    scoutGemWeight: 2.5,
    scoutFeeDiscount: 0.4,
    /** Draw: a card is "affordable" when its pay ≤ budget × share for that billing. Others are drawn less often,
     *  and every draw holds at least one affordable card. */
    affordShare: { lead: 0.35, second: 0.2, support: 0.12, minor: 0.06 },
    overBudgetDrawWeight: 0.25,
    /** Pay: baseFee = budget × (min + (starPower/100)^exp × (max − min)) × billing mult, floor feeMin. */
    feeShareMin: 0.004,
    feeShareMax: 0.16,
    feeShareExponent: 2.4,
    feeReferenceBudget: 25_000,
    feeMin: 10,
    billingFeeMult: { lead: 1, second: 0.7, support: 0.45, minor: 0.3 },
    /** Per-minute rate as a share of base fee. */
    perMinuteShare: 0.012,
    divaFeeMult: 1.25,
    /** Fit = skill × skillWeight + acting × (1 - skillWeight). */
    skillWeight: 0.65,
    /** Expected top star power per budget tier, for the casting star score. */
    expectedStar: [25, 40, 55, 70, 80],
    billingScoreWeight: { lead: 3, second: 2, support: 1, minor: 0.5 },
    starShare: 0.3,
    /** Default skill needs per role type before any beats. */
    roleDefaultSkill: { main: 'drama', villain: 'menace', coVillain: 'menace', romanticInterest: 'romance', comicRelief: 'comedy', supporting: 'drama' },
    roleDefaultWeight: 0.3,
    targetSkill: 'drama',
    targetWeight: 0.3,
  },
  shooting: {
    /** Crew cost per production week = budget × share (min). Runs every week. */
    crewWeekShare: 0.016,
    crewWeekMin: 20,
    /** Set rental: dayCost × days per shoot week. */
    shootDaysPerWeek: 5,
    /** Extra per stunt beat on a shoot week, × budget. */
    stuntShare: 0.004,
    /** Fatigue. */
    shootFatigue: 25,
    methodExtraFatigue: 10,
    practiceFatigue: 8,
    clubFatigue: 5,
    relaxRecovery: 60,
    fatiguePenalty: 0.5, // at 100 fatigue a meter loses half
    /** Practice per week on one scene (diminishing towards 100). */
    practiceGain: 35,
    /** Relax: fresh boost on next shoot's pace & chemistry; practiced dialogue fades. */
    relaxFresh: 0.12,
    relaxDialogueKeep: 0.6,
    clubBond: 25,
    /** Hidden pair chemistry range, added around 50. */
    pairChemistry: [-25, 35] as [number, number],
    /** Learning curve: + per previous shoot of the scene, capped. */
    retakeBonus: 6,
    retakeBonusCap: 2,
    cinematographerBase: 12,
    cinematographerRetake: 1.5,
    /** Multipliers. */
    starBubbleBase: 0.85,
    starBubbleRange: 0.3,
    sceneFitBase: 0.75,
    sceneFitRange: 0.5,
    setFitBase: 0.7,
    setFitRange: 0.6,
    focusBoost: 1.2,
    focusOther: 0.92,
    /** "Inspired that day": per-meter noise ± this share. */
    noise: 0.08,
    /** Meters ease towards 100 above the knee. */
    softCapKnee: 70,
    softCapScale: 40,
    /** Bubbles are roughly this many points each. */
    bubbleSize: 5,
    /** Version shaping. */
    versionShape: {
      take: { pace: 1, chemistry: 1, dialogue: 1 },
      pace: { pace: 1.15, chemistry: 0.88, dialogue: 0.95 },
      chemistry: { pace: 0.88, chemistry: 1.15, dialogue: 0.95 },
      rough: { pace: 0.7, chemistry: 0.72, dialogue: 0.7 },
    },
    /** How each tone values the three meters for the take score. */
    toneWeights: {
      thrill: { pace: 0.5, chemistry: 0.2, dialogue: 0.3 },
      scary: { pace: 0.45, chemistry: 0.15, dialogue: 0.4 },
      romantic: { pace: 0.15, chemistry: 0.55, dialogue: 0.3 },
      happy: { pace: 0.3, chemistry: 0.35, dialogue: 0.35 },
      sad: { pace: 0.15, chemistry: 0.35, dialogue: 0.5 },
      calm: { pace: 0.2, chemistry: 0.3, dialogue: 0.5 },
    },
    /** The scenes between the key scenes, shot in one block at wrap: as good as the script lets them be. */
    fillerScore: 25,
    fillerPerScript: 0.35,
  },
  post: {
    /** Editing the cut always takes this many post days. */
    baseEditDays: 5,
    daysPerWeek: 5,
    /** Post crew per week, as a share of the shooting crew cost. */
    crewShare: 0.5,
    /** Music: cost $K at the reference budget (scaled like writing), days, bonuses. */
    music: {
      none: { cost: 0, days: 0, flat: 0, emotional: 0 },
      library: { cost: 100, days: 2, flat: 3, emotional: 0 },
      composer: { cost: 500, days: 5, flat: 3, emotional: 8 },
      star: { cost: 1500, days: 8, flat: 6, emotional: 12 },
    },
    /** VFX / SFX per scene slot. */
    tiers: {
      vfx: { none: [0, 0, 0], basic: [150, 1, 4], pro: [400, 2, 8], premium: [900, 4, 13] }, // [cost, days, points]
      sfx: { none: [0, 0, 0], basic: [60, 1, 4], pro: [150, 2, 8], premium: [350, 3, 13] },
    },
    /** How much each genre cares about VFX / SFX (0–1). */
    vfxWeight: { action: 0.9, drama: 0.15, romance: 0.15, comedy: 0.3, thriller: 0.4, horror: 0.5, scifi: 1, fantasy: 1 },
    sfxWeight: { action: 1, drama: 0.3, romance: 0.25, comedy: 0.4, thriller: 0.9, horror: 1, scifi: 0.7, fantasy: 0.6 },
    /** Scenes with stunts get more out of VFX/SFX. */
    stuntSceneMult: 1.25,
    /** Diminishing returns: the nth best slot of a kind counts decay^(n-1). */
    decay: 0.85,
    /** Overproduction: VFX points in low-weight genres cost critics points. */
    overproductionBelowWeight: 0.5,
    overproductionPerPoint: 0.5,
    overproductionCap: 30,
    /** The Editor: cheaper and stronger polish. */
    editorDiscount: 0.25,
    editorBoost: 0.5,
    /** Cutting a scene returns its minutes to filler; keep at least this many. */
    minScenesAfterCut: 2,
  },
  /** Post-production week by week: music, effects and sound move toward what each crew can do. */
  postwork: {
    /** The studio's crews by career level (upgrades still cap what is available), and hiring. */
    studioQuality: [40, 45, 50, 55, 60, 65, 70, 75, 80, 84],
    studioJitter: 8,
    hireReach: 22,
    hireShown: 6,
    composerFee: 0.03,
    houseFee: 0.035,
    workedDiscount: 0.25,
    /** Crew quality below these needs no upgrade / the first one; above, the second. */
    tierAt: [56, 80],
    /** How good the work can get: quality, direction suits the film, direction suits the crew. */
    ceiling: { base: 1, quality: 0.6, fit: 0.2, affinity: 0.14 },
    affinity: { first: 100, second: 80, other: 50, weak: 15 },
    /** In-house sound team's ceiling by studio gear. */
    soundCeiling: { basic: 50, pro: 72, premium: 90 },
    /** Share of the gap to the ceiling closed in a week. */
    rate: { steady: 0.42, rush: 0.62 },
    /** Spreading work over all scenes: total effort shared out. */
    spreadTotal: 1.7,
    rushCost: 2,
    rushTroubleChance: 0.2,
    troubleMult: 0.4,
    inspiredChance: 0.12,
    inspiredMult: 1.5,
    swing: 0.2,
    /** $K a steady week at the reference budget, by crew tier (scales with the film's budget). */
    weekCost: { music: { library: 130, composer: 300, star: 620 }, fx: { basic: 260, pro: 500, premium: 880 }, sound: { basic: 110, pro: 190, premium: 320 } },
    /** Scene points at 100. */
    points: { theme: 6.5, moments: 9, vfx: 14, sfx: 11 },
    /** Big moments count this much on thrill and scary scenes (1 on emotional ones). */
    tenseShare: 0.5,
    approach: {
      practical: { rate: 0.9, points: 1, over: 0.4, swing: 1 },
      digital: { rate: 1.15, points: 1, over: 1.3, swing: 1 },
      invisible: { rate: 1, points: 0.8, over: 0, swing: 1 },
      stylised: { rate: 1, points: 1.05, over: 0.8, swing: 2.2 },
    },
    /** VFX points a finished effect counts for overproduction. */
    overAt100: 13,
    /** New direction or crew mid-way: this much of the work survives. */
    keepOnChange: 0.6,
    musicFit: {
      orchestral: { action: 90, drama: 65, romance: 65, comedy: 35, thriller: 60, horror: 50, scifi: 80, fantasy: 100 },
      electronic: { action: 80, drama: 25, romance: 35, comedy: 45, thriller: 90, horror: 65, scifi: 100, fantasy: 30 },
      intimate: { action: 20, drama: 100, romance: 95, comedy: 50, thriller: 45, horror: 40, scifi: 45, fantasy: 50 },
      jazz: { action: 45, drama: 55, romance: 70, comedy: 100, thriller: 60, horror: 15, scifi: 20, fantasy: 30 },
      ambient: { action: 40, drama: 50, romance: 15, comedy: 10, thriller: 85, horror: 100, scifi: 80, fantasy: 45 },
      songs: { action: 65, drama: 45, romance: 85, comedy: 90, thriller: 30, horror: 25, scifi: 35, fantasy: 35 },
    },
    fxFit: {
      practical: { action: 85, drama: 65, romance: 55, comedy: 75, thriller: 80, horror: 100, scifi: 60, fantasy: 75 },
      digital: { action: 90, drama: 20, romance: 20, comedy: 45, thriller: 50, horror: 50, scifi: 100, fantasy: 95 },
      invisible: { action: 60, drama: 100, romance: 95, comedy: 70, thriller: 90, horror: 60, scifi: 55, fantasy: 50 },
      stylised: { action: 65, drama: 45, romance: 60, comedy: 90, thriller: 60, horror: 80, scifi: 75, fantasy: 90 },
    },
    awardScore: { base: -8, per100: 32 },
    /** Best Visual Effects judges the finished work itself: the best scenes' effects, less where the genre hardly uses them. */
    awardFx: { base: 18, scenes: 3, weightBase: 0.4 },
    eventChance: 0.4,
    maxEvents: 2,
    /** Automatic hand-over stops when a week adds less than this to the final cut. */
    autoMinGain: 0.8,
    /** Event effects per option: work points, cost (share of budget), weeks, buzz, critics. */
    events: {
      boldTheme: [{ moments: 14, critics: 1 }, { theme: 12 }],
      renderFarm: [{ cost: 0.01 }, { fx: -10 }],
      popStar: [{ cost: 0.015, buzz: 8 }, {}],
      silence: [{ moments: 12, theme: -5 }, { sound: 8 }],
      foley: [{ weeks: 1, sound: 22 }, {}],
      leak: [{ buzz: 6, critics: -1 }, { cost: 0.005 }],
      moreFx: [{ fx: 14, buzz: 3, critics: -2 }, { critics: 1 }],
      orchestra: [{ cost: 0.012, theme: 14, moments: 8 }, {}],
    } as Record<string, [PostFx, PostFx]>,
  },
  premiere: {
    /** Rating factor weights (High 3 / Medium 2 / Low 1, per the requirements table). */
    publicWeights: { characters: 1, script: 4, star: 3, worst: 3, peak: 1, acting: 2, chemistry: 2, fx: 3, originality: 1, execution: 2 },
    criticsWeights: { characters: 1, script: 3, star: 1, worst: 2, peak: 3, acting: 3, chemistry: 3, fx: 1, originality: 2, execution: 2 },
    /** FX matter to the public only as much as the genre cares (vfx/sfx weight); below this they count as Low. */
    fxPublicMinWeight: 0.3,
    /** Boredom: (filler share − free share) × this, off each rating. Some filler is normal. */
    boredomFreeShare: 0.34,
    /** Originality before tones, actions and topic. */
    originalityBase: 40,
    boredomPublic: 60,
    boredomCritics: 40,
    /** "On the night" noise, ± points. */
    ratingNoise: 3,
    /** Buzz = star power, topic hype, charming cast. */
    buzzStar: 0.6,
    buzzTopic: 0.25,
    buzzCharming: 5,
    buzzBase: 10,
    /** Market size multipliers. */
    genreMarket: { action: 1.0, scifi: 0.95, fantasy: 0.9, comedy: 0.85, horror: 0.75, thriller: 0.8, romance: 0.65, drama: 0.55 },
    ratingMarket: { G: 0.9, PG: 1.0, 'PG-13': 1.05, R: 0.85 },
    /** Opening weekend = budget × openingShare × genre × rating × (buzzBase + buzz/100) × critics effect. */
    openingShare: 0.5,
    openingBuzzBase: 0.4,
    criticsEffectBase: 0.9,
    criticsEffectPer: 1 / 500,
    /** Weekly retention from the public rating, over runWeeks. */
    runWeeks: 8,
    retentionBase: 0.35,
    retentionPerPublic: 1 / 200,
    /** Sleeper hit: small films with a great public rating hold longer. */
    sleeperBudgetMax: 12_000,
    sleeperPublicMin: 75,
    sleeperBonus: 0.08,
    /** Word of mouth: a rare surprise hit (chance per film with at least minPublic audience). */
    /** Box office eases off above `knee` and never passes `cap` ($K): records stay records. */
    boxOfficeCap: { knee: 900_000, cap: 2_900_000 },
    wordOfMouth: { chance: 0.05, minPublic: 62, audience: 9, critics: 5, legs: 0.08 },
    /**
     * Breakouts: luck at release, apart from the film's overall quality.
     * standout: one outstanding strength (acting, script, chemistry ≥ at) wins over audiences;
     * critics: a bold or brilliantly made film wins over critics; phenomenon: a viral moment
     * fills cinemas; buried: a rival blockbuster steals the opening.
     */
    breakouts: {
      standout: { at: 80, chance: 0.3, maxPublic: 76, audience: 9 },
      critics: { originalityAt: 78, executionAt: 84, chance: 0.25, maxCritics: 80, critics: 9 },
      phenomenon: { chance: 0.04, opening: 1.8, legs: 0.06 },
      buried: { chance: 0.04, opening: 0.6 },
    },
    /** Box office score: 100 × (gross / target)^exp × atTarget/100, capped. */
    boxOfficeAtTarget: 80,
    boxOfficeExp: 0.6,
    /** Awards. */
    festivalBudgetMax: 12_000,
    festivalNomCritics: 75,
    festivalNomChance: 0.3,
    bigFilmFestivalChance: 0.3,
    festivalWinCritics: 92,
    bigFilmFestivalCritics: 85,
    nominationBase: 0.15,
    nominationPerPoint: 1 / 15,
    rivalRange: [86, 99] as [number, number],
    /**
     * Award prestige by career level (index = level − 1): multiplies the main-ceremony nomination
     * chance, and the awards weight in the studio's grade (the rest goes to critics). Small films
     * don't get Oscars-style attention; the big contracts do.
     */
    awardPrestige: [0, 0, 0, 0.1, 0.2, 0.3, 0.45, 0.6, 0.8, 1],
    winNoise: 5,
    /** Award points: nomination / win; festival counts the same. Expected points per archetype. */
    nominationPoints: 1,
    winPoints: 2.5,
    expectedAwardPoints: { blockbuster: 1, award: 3, crowd: 1, indie: 3, tightship: 1.5 },
    /** Rating curve: rating = center + (raw - center) × spread + lift. Spreads good from bad. */
    ratingCenter: 50,
    ratingSpread: 1.25,
    ratingLift: 19.4,
    /** Above the knee ratings ease toward 100: 100 − (100 − knee) × e^(−(x − knee) / scale). */
    ratingKnee: 88,
    ratingTopScale: 22,
    /** The audience leans on stars and spectacle: an earlier knee keeps a star-studded film from an automatic 10. */
    publicKnee: 74,
    publicTopScale: 44,
    /** Award drivers. */
    directorCutWeight: 0.7,
    scriptAwardThreshold: 95,
    directorAwardThreshold: 80,
    scoreAwardThreshold: 87,
    fxAwardThreshold: 90,
    /** Visual effects and sound awards: share of the driver that comes from the critics rating. */
    craftCriticsWeight: 0.35,
    fxAwardPerPoint: 3,
    soundAwardThreshold: 92,
    soundAwardPerPoint: 2,
    pictureAwardThreshold: 80,
    leadAwardThreshold: 78,
    supportAwardThreshold: 75,
  },

  /**
   * What a film pays the studio ($K). Nothing for an F (the career is over). Otherwise:
   * fee × grade, + box office bonus (fee × the share the gross beats its target by, capped),
   * + ratings bonus (fee × the points the average of audience and critics is above ratingFloor / 100),
   * + awards (per nomination and win, × (1 + awardPerLevel × (level − 1))).
   */
  rewards: {
    gradeMult: { A: 1.4, B: 1.15, C: 1, D: 0.6, F: 0 },
    boxOfficeBonusCap: 0.5,
    ratingFloor: 60,
    nominationBonus: 3,
    winBonus: 14,
    awardPerLevel: 0.1,
    bonusGoalPoints: 1,
  },
  career: {
    /** Careers that can run side by side. */
    maxCareers: 3,
  },

  /**
   * Contract requirements by severity. A missed requirement costs studio-score points (not a
   * whole letter). Essential ones (age rating) also cap the grade.
   */
  requirements: {
    severity: { runtime: 'preferred', tone: 'major', action: 'major', role: 'major', leadStarPower: 'major', maxRating: 'essential' } as Record<string, 'essential' | 'major' | 'preferred'>,
    penalty: { essential: 20, major: 7, preferred: 3 },
    essentialCap: 'C' as Grade,
  },

  /**
   * Studio confidence (0–100): how much the industry trusts this director. It replaces the old
   * rule that one F ended a career. A bad film costs confidence (and the studio that made it
   * stops calling); only a run of failures ends a career.
   */
  confidence: {
    start: 50,
    byGrade: { A: 15, B: 9, C: 3, D: -8, F: -18 } satisfies Record<Grade, number>,
    /** Box office at least this × target: a commercial hit the industry notices. */
    hitRatio: 1.5,
    hitBonus: 5,
    /** Box office under this × target: a flop the trade papers write about. */
    flopRatio: 0.5,
    flopPenalty: 4,
    awardWin: 3,
    /** After a D or an F with confidence below this, nobody hires the director: the career ends. */
    endBelow: 15,
    /** Bands for the UI (lower bound, label). */
    bands: [[90, 'Preferred director'], [75, 'In demand'], [55, 'Trusted'], [35, 'Under watch'], [15, 'On probation'], [0, 'Out of work']] as [number, string][],
    /** A big commercial hit is never graded below this. */
    commercialFloorRatio: 1.5,
    commercialFloor: 'D' as Grade,
  },
  poster: {
    /** Regenerating the background costs budget × share × 2^n. */
    regenFeeShare: 0.003,
    regenFeeMin: 10,
    /** Score weights (sum 1). */
    weights: { style: 0.3, title: 0.2, billing: 0.25, faces: 0.15, director: 0.1 },
    /** Star power that counts as a star (bill big) / a superstar (face worth showing). */
    starAt: 60,
    superstarAt: 80,
    nobodyBelow: 35,
    maxFaces: 4,
    /** Director "known" after this many films in the career. */
    knownDirectorFilms: 3,
    /** Poster score → buzz points and opening multiplier. */
    buzzAt100: 12,
    openingMin: 0.85,
    openingMax: 1.2,
  },
  marketing: {
    /** Studio marketing budget as a share of the production budget. */
    shareOfBudget: 0.35,
    /** Asking for a change takes this many post weeks. */
    changeWeeks: 1,
    spendMult: { cut: 0.6, standard: 1, push: 1.6 },
    /** Opening weekend multiplier and box office target multiplier per level. */
    openingMult: { cut: 0.72, standard: 1, push: 1.4 },
    targetMult: { cut: 0.75, standard: 1, push: 1.3 },
    /** Awards campaign: nomination chance bonus. */
    nominationBonus: { cut: -0.03, standard: 0, push: 0.06 },
  },

  /**
   * Release plans, picked during the edit (free). opening ×, legs (weekly retention +), studio
   * box office target ×, critics points, festival chance ×, award nomination chance +. Plans with
   * `fits` open bigger in those genres (fitOpening) and a little smaller elsewhere (offOpening).
   */
  release: {
    fitOpening: 1.15,
    offOpening: 0.9,
    plans: {
      wide: { opening: 1, legs: 0, target: 1, critics: 0, festival: 1, awards: 0 },
      summer: { opening: 1.12, legs: -0.02, target: 1.12, critics: 0, festival: 1, awards: -0.02, fits: ['action', 'scifi', 'fantasy', 'comedy'] },
      holiday: { opening: 1.08, legs: 0.02, target: 1.1, critics: 0, festival: 1, awards: 0, fits: ['comedy', 'romance', 'fantasy', 'drama'] },
      awards: { opening: 0.85, legs: 0.02, target: 0.85, critics: 2, festival: 1.4, awards: 0.08 },
      limited: { opening: 0.55, legs: 0.06, target: 0.62, critics: 1, festival: 1.3, awards: 0.02 },
      streaming: { opening: 0.5, legs: 0, target: 0.48, critics: -1, festival: 0.5, awards: -0.1 },
    } as Record<string, { opening: number; legs: number; target: number; critics: number; festival: number; awards: number; fits?: string[] }>,
  },
  actorCareers: {
    /** Star power change after a film, by grade (lead billing; others × otherShare). */
    starByGrade: { A: 8, B: 5, C: 2, D: -1, F: -3 },
    starPerWin: 4,
    otherShare: 0.6,
    /** Acting improves a little after a strong performance. */
    actingGainAt: 70,
    actingGain: 1,
    /** Actors cast while below this star power "remember you": fee discount for that director. */
    discoveredBelow: 35,
    discoveryDiscount: 0.15,
    /** Working together again (same career): fee discount per past film, more for good ones, capped. */
    relationPerFilm: 0.05,
    relationGoodExtra: 0.03,
    relationMax: 0.2,
    /** Each returning actor adds cast bond at the start of shooting (capped). */
    relationBond: 5,
    relationBondMax: 15,
    creditsKept: 5,
  },
  sequel: {
    /** A hit (this grade or better and box office ≥ target) earns a sequel brief. */
    minGrade: 'B',
    budgetMult: 1.4,
    rewardMult: 1.3,
    /** Franchise effects at the premiere. */
    buzzBonus: 8,
    openingMult: 1.15,
    /** Box office must beat the target by this much to earn a sequel. */
    minBoxOfficeRatio: 1.2,
    criticsFatiguePer: 3,
    criticsFatigueMax: 9,
    returningLeadPoints: 4,
  },
  rivals: {
    nomineesPerCategory: 5,
  },
} as const;

export type Tuning = typeof TUNING;
