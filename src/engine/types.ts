// Core entity types for Film it!. Pure data, no logic.

export type GenreId =
  | 'action'
  | 'drama'
  | 'romance'
  | 'comedy'
  | 'thriller'
  | 'horror'
  | 'scifi'
  | 'fantasy';

export type AgeRating = 'G' | 'PG' | 'PG-13' | 'R';

/** A value per genre, e.g. genre fit or genre range (0–100 unless noted). */
export type GenreMap = Record<GenreId, number>;

export type Archetype = 'blockbuster' | 'award' | 'crowd' | 'indie' | 'tightship';

/** Weighted components of studio satisfaction. */
export type GradeComponent = 'boxOffice' | 'public' | 'critics' | 'awards';

/** Weights for studio satisfaction. Sum to 1. */
export type ExpectationWeights = Record<GradeComponent, number>;

/**
 * On time and on budget are not weighted components: they are effects applied
 * after weighting. A 90-satisfaction film delivered slightly late drops to ~88,
 * a bit more late ~85, very late can fall to single digits.
 * Severity multiplies the penalty curves in tuning.ts.
 */
export interface DeliveryStrictness {
  late: number;
  overBudget: number;
}

export type RoleType =
  | 'main'
  | 'villain'
  | 'coVillain'
  | 'romanticInterest'
  | 'comicRelief'
  | 'supporting';

export type Billing = 'lead' | 'second' | 'support' | 'minor';

/** A scene's tone. */
export type Tone = 'happy' | 'sad' | 'thrill' | 'calm' | 'romantic' | 'scary';

/** Script profile axes, each 0–100: action (calm→thrill), humor (sad→happy), romance, fear. */
export type Axis = 'action' | 'humor' | 'romance' | 'fear';
export type AxisVector = Record<Axis, number>;

export type SceneDuration = 'short' | 'medium' | 'long';

/** Actor skills. An action beat uses one skill. */
export type Skill = 'action' | 'comedy' | 'drama' | 'romance' | 'menace';
export type SkillMap = Record<Skill, number>;

/** Named (famous) actors are always epic or legendary; everyone else is common, uncommon or rare. */
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

/** Talent packs add new actors to your roster. */
export type TalentPackId = 'casting' | 'star';

export type AgeBracket = 'young' | 'adult' | 'veteran';

export type ActorTrait = 'method' | 'diva' | 'charming' | 'oneTake';

export type Specialty = 'script' | 'casting' | 'shooting' | 'post' | 'genre' | 'budget' | 'schedule' | 'festival' | 'crowd';

/** Equipment tier: what you start with, what you buy early, what you buy late. */
export type GearTier = 'basic' | 'advanced' | 'premium';

// ---------- Content (static catalogue) ----------

export interface Studio {
  id: string;
  name: string;
  tier: number; // 1–5
  /** Genres this studio usually makes (offers lean towards them). */
  likes?: GenreId[];
  /** The strictest rating it makes (family studios: PG). */
  maxRating?: AgeRating;
}

/** An action a character can do in a scene ("fights and wins", "declares love"). */
export interface ActionDef {
  id: string;
  verb: string;
  /** Whether the beat names a target, and the word shown before it ("To", "With", "From"). */
  target: 'none' | 'optional' | 'required';
  prep: string;
  skill: Skill;
  /** Dramatic weight 0–3. 0 = passive (e.g. "watches"). */
  impact: number;
  /** Can end the story: a climax beat. */
  climax?: boolean;
  /** Tones this action sits naturally in. */
  tones: Tone[];
  /** Where this action pushes the script profile. */
  vec: AxisVector;
  /** Writing cost $K, and whether it needs stunts when shooting. */
  cost: number;
  stunt?: boolean;
  minRating: AgeRating;
  /** Topic that adds this action; undefined = always available. */
  topicId?: string;
}

export interface Topic {
  id: string;
  name: string;
  genreFit: GenreMap; // multiplier input, 0–100
  actions: string[]; // topic-specific actions it adds
  setIds: string[]; // sets it unlocks
  packId: string; // 'starter' for starter topics
}

export interface TopicPack {
  id: string;
  name: string;
  topicIds: string[];
  cost: number; // $K of studio money
}

/** How a set looks as a low-poly isometric diorama. */
export type SetStyle = 'interior' | 'exterior' | 'chroma';

export interface FilmSet {
  id: string;
  name: string;
  tags: string[]; // topic ids, mood, interior/exterior
  style: SetStyle;
  /** Grid footprint in iso cubes: width × depth (e.g. 2×2 house room, 4×10 war field). */
  footprint: { w: number; d: number };
  /** How many crowd extras the set can hold (for the Special: extras parameter). */
  extrasCapacity: number;
  /** Floor / wall colours for the diorama. */
  palette: { floor: string; wall?: string; accent: string };
  /** Fit per tone, 0–100. */
  toneFit: Record<Tone, number>;
  /** Fit for specific actions (e.g. the Colosseum for arena battles). Missing = stunt/default fit. */
  actionFit?: Record<string, number>;
  dayCost: number; // $K per shooting day
  /** basic (the 3 starters), advanced (bought basics), premium (topic and showpiece sets): caps the takes shot on it. */
  tier: GearTier;
  /** How the set is unlocked. */
  unlock: { kind: 'start' } | { kind: 'topic'; topicId: string } | { kind: 'buy'; cost: number };
}

export interface DirectorDef {
  id: string;
  name: string;
  genreAffinity: GenreId[]; // empty = Any
  specialties: Specialty[];
  /** Genre masters: their one strong genre. */
  masterGenre?: GenreId;
  /** basic (starters), advanced (specialists and styles), premium (masters). */
  tier: GearTier;
  /**
   * The best script and the best takes this director can get out of a film (0–100). Skill gets
   * you to the ceiling; better directors raise it. Genre masters reach 100 in their genre.
   */
  ceiling: { script: number; shooting: number };
  unlock:
    | { kind: 'start' }
    | { kind: 'buy'; cost: number };
  blurb: string;
}

export interface Actor {
  id: string;
  name: string;
  starPower: number; // 0–100
  acting: number; // 0–100, general craft
  skills: SkillMap; // 0–100 each
  rarity: Rarity;
  traits: ActorTrait[];
  age: AgeBracket;
  /** Parody of a famous name ("Leonardo DiBario"). */
  famous?: boolean;
  /** For matching portrait art. */
  gender?: 'f' | 'm';
  /** Career across films: films made, awards won, recent credits. */
  films?: number;
  wins?: number;
  credits?: { title: string; grade: string }[];
  /** Portrait cell, "<sheet>:<0–35>" (see portraits.ts); undefined = best match by gender, age and skills. */
  portrait?: string;
  /** Directors who discovered this actor (fee discount later). */
  discoveredBy?: string[];
  /** Films made with each career's director: how many, and how many graded A or B. */
  worked?: Record<string, { films: number; good: number }>;
}

// ---------- Contract ----------

export type HardRequirement =
  | { kind: 'runtime'; target: number; tolerance: number }
  | { kind: 'tone'; tone: Tone; count: number }
  | { kind: 'action'; actionId: string }
  | { kind: 'leadStarPower'; min: number }
  | { kind: 'role'; roleType: RoleType }
  | { kind: 'maxRating'; rating: AgeRating };

/** Points a film at a lasting franchise. */
export interface FranchiseRef {
  /** Franchise id: 'classic:<id>' for a classic, 'fr:<filmId>' for a masterpiece's series. */
  id: string;
  name: string;
  number: number;
  classicId?: string;
  /** Poster seed of the first film: every installment keeps its look. */
  artSeed?: string;
  /** Poster art set of the first film (by its budget): every installment keeps it. */
  artScale?: PosterScale;
  /** Returning from an earlier career: legacy hype at the premiere. */
  legacy?: boolean;
}

/** One film of a franchise, as the studio remembers it. */
/** Which painted poster set a film draws from: small, mid-size or big productions. */
export type PosterScale = 'low' | 'mid' | 'high';

export interface FranchiseFilm {
  filmId: string; title: string; number: number; careerId?: string; directorName?: string;
  grade?: Grade; boxOffice: number; critics: number; audience: number; masterpiece?: boolean;
}

/** A lasting franchise of the studio: classic properties and masterpieces that return in later careers. */
export interface Franchise {
  id: string;
  name: string;
  genre: GenreId;
  origin: 'classic' | 'masterpiece';
  classicId?: string;
  artSeed: string;
  artScale?: PosterScale;
  studio: Studio;
  archetype: Archetype;
  secondaryGenre?: GenreId;
  rating?: AgeRating;
  runtime: number;
  topicId?: string;
  leadActorId?: string;
  /** The heroes of the series: they return in the next film. */
  characters?: SavedCharacter[];
  /** Box office target of the first film, $K: sequels scale from it. */
  baseTarget: number;
  baseBudget: number;
  films: FranchiseFilm[];
}

export type WritingFocus = 'dialogue' | 'action' | 'emotion' | 'suspense' | 'humor' | 'spectacle';
export type WritingStyle = 'classic' | 'naturalistic' | 'witty' | 'dark' | 'lyrical' | 'pulpy';

/** The full script the screenwriter wrote from your key scenes. */
export interface FullScript {
  focus: WritingFocus;
  style: WritingStyle;
  /** Fingerprint of the key scenes it was written from: changing them makes it out of date. */
  basis: string;
  scenes: { heading: string; lines: string[]; /** Index of the key scene, for key scenes. */ key?: number }[];
}

export type FlagshipGoal = 'awards' | 'record' | 'cult' | 'acclaim';

export type BonusGoal =
  | { kind: 'topic'; topicId: string; points: number }
  | { kind: 'festivalNomination'; points: number }
  | { kind: 'underBudget'; pct: number; points: number }
  | { kind: 'boxOffice'; min: number; points: number }
  | { kind: 'criticsAtLeast'; min: number; points: number }
  | { kind: 'returningLead'; actorId: string; name: string; points: number };

export interface Contract {
  id: string;
  /** Working title of the film the studio wants ("The Last Signal"). */
  title?: string;
  studio: Studio;
  archetype: Archetype;
  genre: GenreId;
  secondaryGenre?: GenreId;
  runtime: number; // target minutes
  runtimeTolerance: number;
  budget: number; // $K
  deadlineWeeks: number;
  rating: AgeRating;
  hardReqs: HardRequirement[];
  bonusGoals: BonusGoal[];
  weights: ExpectationWeights;
  delivery: DeliveryStrictness;
  /** Box office the studio expects, $K. */
  boxOfficeTarget: number;
  /** Marketing budget the studio puts behind the film, $K (studio money, not ours). */
  marketing?: number;
  /** What kind of project this is (adaptation, holiday release, streaming…), see data/kinds.ts. */
  kind?: string;
  /** Why the studio is making it, and why it wants you. */
  pitch?: { why: string; you: string };
  /** Set when this brief is a sequel to one of your hits. */
  sequelOf?: { filmId: string; franchise: string; number: number; topicId?: string; leadActorId?: string; characters?: SavedCharacter[] };
  /** A studio franchise this film belongs to (kept across careers): a classic property or a past masterpiece. */
  franchiseRef?: FranchiseRef;
  difficulty: number; // 1–5 stars
  /** Career level this brief belongs to (1–10). Bigger studios and budgets higher up. */
  level: number;
  /** Where it sits on the board: at your level, a safe step down, a stretch up, or a locked teaser. */
  tag?: 'match' | 'safe' | 'stretch' | 'teaser' | 'tailored' | 'landmark' | 'flagship';
  /** A flagship project's ambition. */
  flagship?: FlagshipGoal;
  /** Teasers show what a good grade opens up; they can't be accepted. */
  locked?: boolean;
  /** Director's fee at a C, $K. Scaled by the grade. */
  rewards: { fee: number };
}

// ---------- Film in production ----------

export type FilmPhase = 'script' | 'casting' | 'shooting' | 'post' | 'premiere' | 'done';

export type TraitId = 'brave' | 'ruthless' | 'tormented' | 'tender' | 'witty' | 'cunning' | 'dreamer' | 'proud';
export type ArcId = 'grows' | 'falls' | 'redeemed' | 'revenge' | 'steadfast';
/** What ties a character to the hero. */
export type BondId = 'lover' | 'rival' | 'family' | 'friend' | 'mentor' | 'nemesis';
export interface Persona { trait?: TraitId; arc?: ArcId; bond?: BondId }
/** A character a franchise remembers. */
export interface SavedCharacter { name: string; type: RoleType; persona?: Persona }

export interface Role {
  id: string;
  name: string;
  type: RoleType;
  billing: Billing;
  /** Who they are. Older films have none. */
  persona?: Persona;
  /** Snapshot of the cast actor (films keep their cast even as actors change later). */
  actor?: Actor;
  /** Agreed pay for this role, $K. */
  pay?: number;
}

/** One action beat: "<role> <does action> <prep> <target>". */
export interface Beat {
  roleId: string;
  actionId: string;
  targetId?: string;
}

export type Meter = 'pace' | 'chemistry' | 'dialogue';
export type MeterMap = Record<Meter, number>;

/** Which cut of a shoot: favouring pace, favouring chemistry, or the rough one. */
/** 'take' is the single take a shoot gives now; the others are from older saves (three versions per shoot). */
export type TakeVersion = 'take' | 'pace' | 'chemistry' | 'rough';

export interface Take {
  id: string;
  sceneId: string;
  setId: string;
  focus: Meter;
  version: TakeVersion;
  meters: MeterMap;
  score: number;
  week: number;
  feedback: string;
}

/** One bubble popping during a shoot (for the animation). t is 0–1 through the shoot. */
export interface Bubble {
  t: number;
  meter: Meter;
  value: number;
  roleId?: string;
}

/** A shoot waiting for the player to pick a version or try again. */
export interface PendingShoot {
  sceneId: string;
  setId: string;
  focus: Meter;
  bubbles: Bubble[];
  meters: MeterMap;
  versions: Take[];
  /** Pairs whose hidden chemistry this shoot revealed. */
  revealed: string[];
}

export interface ShootingState {
  /** Fatigue per role, 0–100. */
  fatigue: Record<string, number>;
  /** Cast bond from club meetups, 0–100. */
  bond: number;
  /** Fresh boost from relaxing, consumed by the next shoot (0–1). */
  fresh: number;
  /** Practice per scene, 0–100 each. */
  practice: Record<string, { pace: number; dialogue: number }>;
  /** Number of shoots per scene (learning curve). */
  shoots: Record<string, number>;
  /** Revealed hidden chemistry per actor pair key. */
  revealedPairs: Record<string, number>;
  /** A production event waiting for a decision (see events.ts). */
  event?: { id: string; week: number };
  /** Events that already happened on this film. */
  eventsSeen?: string[];
  pending?: PendingShoot;
  log: { week: number; text: string }[];
}

export type PolishTier = 'none' | 'basic' | 'pro' | 'premium';

export interface Scene {
  id: string;
  duration: SceneDuration;
  /** Minute the scene starts on the timeline (snapped to whole minutes). */
  startMin?: number;
  tone: Tone;
  beats: Beat[];
  /** Others involved: present, no action of their own. */
  others: string[];
  setId?: string;
  takes: Take[];
  chosenTakeId?: string;
  cut?: boolean;
  vfx: PolishTier;
  sfx: PolishTier;
}

// ---------- Post-production work (weeks of music, effects and sound) ----------

export type MusicStyle = 'orchestral' | 'electronic' | 'intimate' | 'jazz' | 'ambient' | 'songs';
export type FxApproach = 'practical' | 'digital' | 'invisible' | 'stylised';
export type Dept = 'music' | 'fx' | 'sound';
export type Effort = 'off' | 'steady' | 'rush';
/** What the composer writes this week: the main theme (every scene) or the big moments. */
export type MusicFocus = 'theme' | 'moments';
/** One week's plan. Effects and sound work on one scene, or spread over all ('all'). */
export interface PostPlan {
  music: { effort: Effort; focus: MusicFocus };
  fx: { effort: Effort; target: string };
  sound: { effort: Effort; target: string };
}
export interface PostWork {
  /** Hired crews (undefined = the studio's pick) and the direction you gave (undefined = their favourite). */
  composerId?: string;
  houseId?: string;
  musicStyle?: MusicStyle;
  fxApproach?: FxApproach;
  /** How far each piece of work has come, 0–100. */
  theme: number;
  moments: number;
  fx: Record<string, number>;
  sound: Record<string, number>;
  weeks: number;
  event?: string;
  eventsSeen: string[];
  log: { week: number; text: string }[];
}

export type MusicTier = 'none' | 'library' | 'composer' | 'star';

// ---------- Poster & marketing ----------

export type PosterStyle = 'moon' | 'skyline' | 'sunset' | 'haunted' | 'confetti' | 'castle' | 'blast' | 'portrait';
export type PosterFont = 'classic' | 'bold' | 'elegant' | 'scratch' | 'playful' | 'future' | 'epic';
export type PosterSize = 'hidden' | 's' | 'm' | 'l';

export interface PosterDesign {
  /** Background variant: style + seed. Regenerating rolls new ones. */
  style: PosterStyle;
  seed: number;
  regenerations: number;
  titleFont: PosterFont;
  titleSize: Exclude<PosterSize, 'hidden'>;
  directorSize: PosterSize;
  /** Billing size per role id. */
  billing: Record<string, PosterSize>;
  /** Role ids whose faces appear on the poster. */
  faces: string[];
  frame: 'none' | 'gold' | 'film' | 'neon';
}

export type MarketingLevel = 'cut' | 'standard' | 'push';
export interface MarketingState {
  level: MarketingLevel;
  changes: number;
}

export interface RoleCasting {
  draws: number; // 0 = never drawn; the first draw is free
  offered: Actor[];
}

export interface LedgerEntry {
  label: string;
  amount: number; // $K, positive = spend
  phase: FilmPhase;
}

/** Production weeks used (shoot + post share the contract deadline). */
export interface Calendar {
  shootWeeks: number;
  postWeeks: number;
}

export interface FilmResults {
  buzz: number;
  publicRating: number;
  criticsRating: number;
  /** Factor scores (0–100) that fed the ratings, for the breakdown. */
  factors: Record<string, number>;
  boredom: number;
  overproduction: number;
  openingWeekend: number;
  /** Gross per week of the run, $K. */
  weekly: number[];
  boxOffice: number;
  /** "Best Picture", "Festival: Sunvale Film Festival", … */
  nominations: string[];
  wins: string[];
  /** Award category → the film's driver value, for the breakdown. */
  awardDrivers: Record<string, number>;
  posterScore?: number;
  marketing?: MarketingLevel;
  /** Per award: who was nominated and who won (rival films included). */
  awardDetails?: { category: string; nominees: string[]; winner: string }[];
  /** The awards season, category by category (newer films). */
  awardSeason?: import('./awards').AwardEntry[];
  /** Word of mouth turned it into a surprise hit. */
  wordOfMouth?: boolean;
  /** Twists of fate at release: a standout strength, a viral moment, a rival blockbuster… */
  breakouts?: Breakout[];
}

export interface Feat { id: string; film: string; director: string; at: number }

export type BreakoutKind = 'standout' | 'critics' | 'phenomenon' | 'buried';
export interface Breakout { kind: BreakoutKind; text: string }

export interface GradeReport {
  components: Record<GradeComponent, number>;
  satisfaction: number;
  bonusPoints: number;
  bonusMet: string[];
  weeksLate: number;
  overBudgetPct: number;
  latePenalty: number;
  overBudgetPenalty: number;
  score: number;
  letterBeforeCaps: Grade;
  missedReqs: string[];
  /** Each missed requirement with its severity and the points it cost (newer films). */
  reqPenalties?: { text: string; severity: ReqSeverity; points: number }[];
  /** The film judged on separate axes (newer films). */
  assessments?: Assessment[];
  /** A grade raised to the commercial floor (a big hit is never an F). */
  commercialFloor?: boolean;
  grade: Grade;
  /** Money for the studio ($K) and a talent pack for a good grade. */
  rewards: { fee: number; boxOfficeBonus: number; ratingBonus: number; awardBonus: number; total: number; pack?: TalentPackId };
}

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

export type ReqSeverity = 'essential' | 'major' | 'preferred';
export type AssessmentKey = 'commercial' | 'audience' | 'critics' | 'production' | 'contract';
export type AssessmentLevel = 'Outstanding' | 'Good' | 'Satisfactory' | 'Weak' | 'Poor';
export interface Assessment { key: AssessmentKey; label: string; level: AssessmentLevel; detail: string; /** Share of the studio's verdict (0–1), when it is weighted. */ weight?: number }

export interface Film {
  id: string;
  title: string;
  contract: Contract;
  directorId: string;
  /** Display name for credits ("A film by …"). */
  directorName?: string;
  /** The director's level when the film started: every preview and the final result use it. */
  directorLevel?: number;
  /** Genre mastery bonus (quality points) the director brought to this film. */
  masteryBonus?: number;
  /** Title perks active when the film started. */
  perks?: string[];
  /** The career that made it (for actor relationships). */
  careerId?: string;
  /** Release plan picked during the edit (see marketing.ts RELEASES); default wide. */
  release?: string;
  /** Premiere effects of production events and the release plan: buzz and critics points. */
  eventFx?: { buzz: number; critics: number };
  phase: FilmPhase;
  runtime: number;
  topicId?: string;
  roles: Role[];
  scenes: Scene[];
  music: MusicTier;
  /** Weekly post-production work (undefined on films edited before it existed). */
  postwork?: PostWork;
  ledger: LedgerEntry[];
  calendar: Calendar;
  /** Casting state per role: draws made, cards on the table, rejected actor ids. */
  casting: Record<string, RoleCasting>;
  /** Actor ids rejected anywhere in this film: gone for this film. */
  rejected: string[];
  fillerShot: boolean;
  poster?: PosterDesign;
  /** What picks the poster's painting and look: the contract's id, so it matches the contract card (undefined on older films). */
  posterKey?: string;
  marketing?: MarketingState;
  /** Studio upgrades in place when the film started (undefined on older films: everything allowed). */
  upgrades?: string[];
  /** Franchise this film belongs to (number 2+ = sequel). */
  franchise?: { name: string; number: number } & Partial<FranchiseRef>;
  shooting?: ShootingState;
  /** Script quality locked in when the script is finished. */
  scriptQuality?: number;
  /** The screenwriter's full script (from the key scenes, a focus and a style). */
  fullScript?: FullScript;
  /** The screenwriter (studio's pick unless you hired your own) and what you paid them ($K, 0 = studio's). */
  writerId?: string;
  writerFee?: number;
  castingScore?: number;
  results?: FilmResults;
  report?: GradeReport;
  grade?: Grade;
  gradeScore?: number;
}

// ---------- Profile ----------

export interface DirectorState {
  id: string;
  level: number;
  films: number;
}

export interface FilmRecord {
  film: Film;
  careerId?: string;
  completedAt: number; // ms timestamp
}

/**
 * A career: one run with a director profile, up to 10 films. The level (1–10) climbs with good
 * grades and sets which studios and budgets the board offers. A run of failures (studio confidence running out) ends it.
 */
export interface Career {
  id: string;
  /** The director you created for this career ("Ana Ribeiro"). Older saves have none. */
  name?: string;
  /** The profile they play with ("The Heartbreaker"). */
  directorId: string;
  startedAt: number;
  endedAt?: number;
  /** wrapped = all 10 films made; fired = the industry stopped hiring (confidence ran out); retired = stopped early. */
  status: 'active' | 'wrapped' | 'retired' | 'fired';
  /** Studio confidence 0–100 (older saves: start value). */
  confidence?: number;
  /** Studios that stopped working with this director after a flop. */
  burnedStudios?: string[];
  /** Genre mastery 0–100, earned by making films in a genre (close genres learn a little). */
  mastery?: Partial<Record<GenreId, number>>;
  /** Reputation built film by film: box office, reviews, delivering on time and on spec (0–100 each). */
  rep?: { commercial: number; critical: number; reliability: number };
  /** Career titles in the order earned (see reputation.ts). */
  titles?: string[];
  /** Titles whose perks are active (at most TUNING.titles.maxActive). */
  activeTitles?: string[];
  /** An optional ambition chosen at the start (see reputation.ts), and whether it was achieved. */
  ambition?: string;
  ambitionDone?: boolean;
  level: number;
  /** Highest level reached. */
  topLevel: number;
  /** Legacy points: grades, awards, masterpieces and universe records (see universe.ts). */
  legacy?: number;
  /** Universe records this director set ("The biggest film of all time: …"). */
  milestones?: string[];
  films: number;
  /** Money this career has earned for the studio, $K. */
  earnings: number;
  grades: Grade[];
  lastGrade?: Grade;
  nominations: number;
  wins: number;
  boxOffice: number;
  /** Talent packs this career has earned. */
  packsEarned: number;
}

/** A career on hold: everything that belongs to it while another career (or the studio) is open. */
export interface ParkedCareer {
  career: Career;
  contractBoard: Contract[];
  activeFilm?: Film;
}

export interface Profile {
  version: number;
  /** Save revision: goes up by one every time the studio is saved. Detects a newer save from another tab. */
  rev?: number;
  name: string;
  createdAt: number;
  /** Ultimate achievements in this universe (top 10 in a genre, #1 of all time…), first holder kept. */
  feats?: Feat[];
  seed: number; // advances as content is generated
  /** Studio money, $K: every career's fees go here; it buys directors, sets, topics and talent packs. */
  money: number;
  /** The career being played (loaded), if any. */
  career?: Career;
  /** Other careers on hold, each with its own board and film in production (up to 3 careers in all). */
  parked: ParkedCareer[];
  /** Finished careers. */
  careers: Career[];
  unlocks: {
    directors: string[];
    topics: string[];
    packs: string[];
    sets: string[];
    /** Genres the boards offer. More open as careers climb. */
    genres: GenreId[];
    /** Studio upgrades (data/upgrades.ts): agencies, post house, composers, marketing. */
    upgrades: string[];
  };
  /** Unopened talent packs. */
  talentPacks: Record<TalentPackId, number>;
  /** Lifetime stats per director profile. */
  directors: Record<string, DirectorState>;
  /** Your roster: every actor you can cast. Starts with commons and uncommons; talent packs add more. */
  actorPool: Actor[];
  contractBoard: Contract[];
  activeFilm?: Film;
  filmography: FilmRecord[];
  /** Lasting franchises (classics made and masterpieces), offered again in later careers. */
  franchises?: Franchise[];
}
