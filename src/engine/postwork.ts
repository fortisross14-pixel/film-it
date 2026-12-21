// Post-production week by week. Music, effects and sound are three departments: each week you
// decide who works, how hard, and on what. Working side by side saves weeks but costs more at
// once; one at a time is cheaper but eats the deadline. Every week closes part of the gap to
// what the crew can do, so the first weeks matter most and somebody has to say "it's done".
// Rolls come from the film id and week, so they don't disturb the profile's random sequence.

import type { Dept, Effort, Film, FxApproach, MusicStyle, PostPlan, PostWork, Scene } from './types';
import { TUNING, type PostFx } from './tuning';
import { createRng } from './rng';
import { directorById } from './data/directors';
import { specialtyScale } from './director';
import { crewWeekCost } from './shooting';
import { costMult, finishPost, postSummary, fxApproachOf, type PostResult } from './post';
import {
  composerOf, crewAvailable, crewFee, fxCeiling, houseOf, musicCeiling, musicTierOf, polishTierOf, soundCeiling, soundTier, studioCrew, type CrewKind,
} from './postCrews';
import { composerById, houseById } from './data/postCrew';

const W = () => TUNING.postwork;
const fail = (reason: string): PostResult => ({ ok: false, reason });
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const lvl = (film: Film) => film.directorLevel ?? 1;
const live = (film: Film) => film.scenes.filter((s) => !s.cut);

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const DEPTS: Dept[] = ['music', 'fx', 'sound'];
export const emptyWork = (): PostWork => ({ theme: 0, moments: 0, fx: {}, sound: {}, weeks: 0, eventsSeen: [], log: [] });
export const IDLE: PostPlan = { music: { effort: 'off', focus: 'theme' }, fx: { effort: 'off', target: 'all' }, sound: { effort: 'off', target: 'all' } };

/** Everyone at work at a normal pace: what a full week of post looks like. */
export const FULL_WEEK: PostPlan = { music: { effort: 'steady', focus: 'theme' }, fx: { effort: 'steady', target: 'all' }, sound: { effort: 'steady', target: 'all' } };

/** Open the edit. Older saves in the edit swap their unpaid package picks for weekly work. */
export function openPost(film: Film): Film {
  if (film.postwork || film.phase !== 'post') return film;
  return { ...film, music: 'none', scenes: film.scenes.map((s) => ({ ...s, vfx: 'none', sfx: 'none' })), postwork: emptyWork() };
}

// ---------------- Crew and direction ----------------

const keep = (n: number) => Math.round(n * W().keepOnChange);
const keepAll = (m: Record<string, number>) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, keep(v)]));
const work = (film: Film) => film.postwork ?? emptyWork();

/** Bring your own composer or effects house (the fee is paid now), or go back to the studio's. */
export function hireCrew(film0: Film, kind: CrewKind, id: string, known = false): PostResult {
  if (film0.phase !== 'post') return fail('Crews are hired during the edit');
  const film = openPost(film0);
  const c = kind === 'composer' ? composerById(id) : houseById(id);
  if (!c) return fail('Unknown crew');
  if (!crewAvailable(film, kind, c)) return fail('Needs a studio upgrade');
  const cur = kind === 'composer' ? composerOf(film) : houseOf(film);
  if (cur.id === id) return { ok: true, film };
  const w = work(film);
  const own = studioCrew(film, kind).id === id;
  const fee = own ? 0 : crewFee(film, kind, c, known);
  const next: PostWork = kind === 'composer'
    ? { ...w, composerId: own ? undefined : id, theme: keep(w.theme), moments: keep(w.moments) }
    : { ...w, houseId: own ? undefined : id, fx: keepAll(w.fx) };
  return { ok: true, film: { ...film, postwork: next, ledger: fee ? [...film.ledger, { label: `Hired: ${c.name}`, amount: fee, phase: 'post' }] : film.ledger } };
}

export function directMusic(film0: Film, style: MusicStyle): PostResult {
  if (film0.phase !== 'post') return fail('Not in post');
  const film = openPost(film0), w = work(film);
  if ((w.musicStyle ?? composerOf(film).best[0]) === style) return { ok: true, film: { ...film, postwork: { ...w, musicStyle: style } } };
  return { ok: true, film: { ...film, postwork: { ...w, musicStyle: style, theme: keep(w.theme), moments: keep(w.moments) } } };
}
export function directFx(film0: Film, approach: FxApproach): PostResult {
  if (film0.phase !== 'post') return fail('Not in post');
  const film = openPost(film0), w = work(film);
  if (fxApproachOf(film) === approach) return { ok: true, film: { ...film, postwork: { ...w, fxApproach: approach } } };
  return { ok: true, film: { ...film, postwork: { ...w, fxApproach: approach, fx: keepAll(w.fx) } } };
}

// ---------------- Cost ----------------

/** What a department costs for one week, $K. */
export function deptCost(film: Film, dept: Dept, effort: Effort): number {
  if (effort === 'off') return 0;
  const base = dept === 'music' ? W().weekCost.music[musicTierOf(composerOf(film))]
    : dept === 'fx' ? W().weekCost.fx[polishTierOf(houseOf(film))]
    : W().weekCost.sound[soundTier(film)];
  return Math.round(base * costMult(film, lvl(film)) * (effort === 'rush' ? W().rushCost : 1));
}
/** The editing crew, paid every week whatever is going on. */
export const editCrewCost = (film: Film) => Math.round(crewWeekCost(film) * TUNING.post.crewShare);
export const planCost = (film: Film, plan: PostPlan) => editCrewCost(film) + DEPTS.reduce((a, d) => a + deptCost(film, d, plan[d].effort), 0);

// ---------------- A week ----------------

type Roll = (dept: Dept, effort: Effort) => { mult: number; mood?: 'inspired' | 'trouble' };
const EXPECTED: Roll = (_d, e) => ({ mult: e === 'rush' ? 1 - W().rushTroubleChance * (1 - W().troubleMult) : 1 });

/** Move one piece of work toward its ceiling. Work already above it (a lucky event) stays. */
const toward = (now: number, top: number, share: number) => (now >= top ? now : Math.round(Math.min(clamp(top), now + (top - now) * share)));

function advance(film: Film, plan: PostPlan, roll: Roll): { film: Film; moods: Partial<Record<Dept, 'inspired' | 'trouble'>> } {
  const w = { ...work(film) };
  const moods: Partial<Record<Dept, 'inspired' | 'trouble'>> = {};
  const tidy = 1 + TUNING.directors.schedulePostDaysCut * specialtyScale(directorById(film.directorId), 'schedule', lvl(film));
  const share = (d: Dept) => {
    const e = plan[d].effort;
    if (e === 'off') return 0;
    const r = roll(d, e);
    if (r.mood) moods[d] = r.mood;
    return W().rate[e] * tidy * r.mult;
  };
  const m = share('music');
  if (m) w[plan.music.focus] = toward(w[plan.music.focus], musicCeiling(film), Math.min(1, m));
  const scenes = live(film);
  const spread = (map: Record<string, number>, target: string, top: number, s: number) => {
    const on = scenes.filter((x) => target === 'all' || x.id === target);
    const each = Math.min(1, s * (target === 'all' ? Math.min(1, W().spreadTotal / Math.max(1, on.length)) : 1));
    return { ...map, ...Object.fromEntries(on.map((x) => [x.id, toward(map[x.id] ?? 0, top, each)])) };
  };
  const f = share('fx') * W().approach[fxApproachOf(film)].rate;
  if (f) w.fx = spread(w.fx, plan.fx.target, fxCeiling(film), f);
  const s = share('sound');
  if (s) w.sound = spread(w.sound, plan.sound.target, soundCeiling(film), s);
  return { film: label({ ...film, postwork: w }), moods };
}

/** Keep the old tier labels in step (timeline clips, playback and records read them). */
function label(film: Film): Film {
  const w = film.postwork!;
  const vt = polishTierOf(houseOf(film)), st = soundTier(film);
  return {
    ...film,
    music: w.theme + w.moments > 0 ? musicTierOf(composerOf(film)) : 'none',
    scenes: film.scenes.map((x) => ({ ...x, vfx: w.fx[x.id] ? vt : 'none', sfx: w.sound[x.id] ? st : 'none' })),
  };
}

export interface WeekPreview { cost: number; cut: number; scenes: Record<string, number> }
/** What a week like this should bring: cost, change in the final cut and in each scene. */
export function previewWeek(film0: Film, plan: PostPlan): WeekPreview {
  const film = openPost(film0);
  const a = postSummary(film, lvl(film)), b = postSummary(advance(film, plan, EXPECTED).film, lvl(film));
  const before = Object.fromEntries(a.scores.map((s) => [s.sceneId, s.total]));
  return { cost: planCost(film, plan), cut: b.cutQuality - a.cutQuality, scenes: Object.fromEntries(b.scores.map((s) => [s.sceneId, s.total - before[s.sceneId]])) };
}

const MOOD_TEXT: Record<Dept, Record<'inspired' | 'trouble' | 'ok', string>> = {
  music: { inspired: 'The composer found something special', ok: 'New music came in', trouble: 'The rushed cues had to be thrown out' },
  fx: { inspired: 'The effects team outdid itself', ok: 'New effects shots came in', trouble: 'The rushed shots came back broken' },
  sound: { inspired: 'The sound mix came alive', ok: 'The sound was mixed', trouble: 'The rushed mix had to be redone' },
};

/** Play one week of post: pay everyone, roll the results, maybe bring an event. */
export function workWeek(film0: Film, plan: PostPlan): PostResult {
  if (film0.phase !== 'post') return fail('Not in post');
  if (DEPTS.every((d) => plan[d].effort === 'off')) return fail('Give at least one department work');
  let film = openPost(film0);
  if (film.postwork!.event) film = decidePostEvent(film, 1);
  const n = film.postwork!.weeks + 1;
  const rng = createRng(hash(`${film.id}:post:${n}`));
  // One roll per department whatever the plan, so a week's luck doesn't depend on the choices.
  const luck = Object.fromEntries(DEPTS.map((d) => [d, { swing: rng.next() * 2 - 1, mood: rng.next() }]));
  const cost = planCost(film, plan);
  const { film: done, moods } = advance(film, plan, (d, e) => {
    const { swing, mood } = luck[d];
    const wide = d === 'fx' ? W().approach[fxApproachOf(film)].swing : 1;
    const mult = 1 + swing * W().swing * wide;
    if (e === 'rush' && mood < W().rushTroubleChance) return { mult: mult * W().troubleMult, mood: 'trouble' };
    if (mood > 1 - W().inspiredChance) return { mult: mult * W().inspiredMult, mood: 'inspired' };
    return { mult };
  });
  const text = DEPTS.filter((d) => plan[d].effort !== 'off').map((d) => MOOD_TEXT[d][moods[d] ?? 'ok']).join('. ') + '.';
  let w: PostWork = { ...done.postwork!, weeks: n, log: [...done.postwork!.log, { week: n, text }] };
  if (w.eventsSeen.length < W().maxEvents && rng.chance(W().eventChance)) {
    const open = POST_EVENTS.filter((e) => !w.eventsSeen.includes(e.id) && (!e.when || e.when(done)));
    if (open.length) w = { ...w, event: rng.pick(open).id };
  }
  return {
    ok: true,
    film: {
      ...done, postwork: w,
      ledger: [...done.ledger, { label: `Post week ${n}`, amount: cost, phase: 'post' }],
      calendar: { ...done.calendar, postWeeks: done.calendar.postWeeks + 1 },
    },
  };
}

// ---------------- Events ----------------

export interface PostEventDef { id: string; title: string; text: string; options: [string, string]; when?: (f: Film) => boolean }
const hasFx = (f: Film) => Object.values(f.postwork?.fx ?? {}).some((x) => x > 0);
const hasMusic = (f: Film) => (f.postwork?.theme ?? 0) + (f.postwork?.moments ?? 0) > 0;
export const POST_EVENTS: PostEventDef[] = [
  { id: 'boldTheme', title: 'The composer goes bold', text: 'They play you a strange, daring piece for the big scenes. It could be unforgettable.', options: ['Use it', 'Ask for something people can hum'], when: hasMusic },
  { id: 'renderFarm', title: 'The effects computers crash', text: 'Days of finished shots are gone unless someone works through the night.', options: ['Pay for the night shift', 'Accept the loss'], when: hasFx },
  { id: 'popStar', title: 'A pop star wants in', text: 'They will record a song for the end credits. Their fans would come running.', options: ['Pay for the song', 'No thanks'] },
  { id: 'silence', title: 'The scene works without music', text: 'Your editor muted a scene by mistake, and the room went quiet.', options: ['Let it breathe', 'Fill it with sound'], when: hasMusic },
  { id: 'foley', title: 'The sound team has an idea', text: 'They want one more week to record everything for real: footsteps, doors, rain.', options: ['Give them the week', 'Use the library'] },
  { id: 'leak', title: 'An unfinished shot leaks', text: 'A rough effects shot is all over the internet.', options: ['Laugh along and post more', 'Pay to take it down'], when: hasFx },
  { id: 'moreFx', title: 'The studio wants more effects', text: 'An executive saw the cut and asked for “more of everything”.', options: ['Give them more', 'Defend your cut'], when: hasFx },
  { id: 'orchestra', title: 'A full orchestra is free', text: 'A cancelled concert leaves eighty musicians with nothing to play.', options: ['Book them', 'Stay with the plan'], when: hasMusic },
];
export const postEventById = (id?: string) => POST_EVENTS.find((e) => e.id === id);
export const postEventFx = (id: string, choice: 0 | 1): PostFx => W().events[id]?.[choice] ?? {};

const eventCost = (film: Film, fx: PostFx) => Math.round((fx.cost ?? 0) * film.contract.budget) + (fx.weeks ?? 0) * editCrewCost(film);

export function describePostFx(film: Film, fx: PostFx, money: (n: number) => string): string[] {
  const s = (n: number, what: string) => `${n > 0 ? '+' : ''}${n} ${what}`;
  const out: string[] = [];
  if (fx.weeks) out.push(s(fx.weeks, 'week'));
  const cost = eventCost(film, fx);
  if (cost) out.push(`−${money(cost)}`);
  if (fx.theme) out.push(s(fx.theme, 'main theme'));
  if (fx.moments) out.push(s(fx.moments, 'big moments'));
  if (fx.fx) out.push(s(fx.fx, 'effects'));
  if (fx.sound) out.push(s(fx.sound, 'sound'));
  if (fx.buzz) out.push(s(fx.buzz, 'buzz'));
  if (fx.critics) out.push(s(fx.critics, 'critics'));
  return out.length ? out : ['No change'];
}

/** Settle the waiting event (ignoring it counts as the second option). */
export function decidePostEvent(film: Film, choice: 0 | 1): Film {
  const w = film.postwork;
  if (!w?.event) return film;
  const def = postEventById(w.event);
  const fx = postEventFx(w.event, choice);
  const bump = (m: Record<string, number>, d = 0) => (d ? { ...m, ...Object.fromEntries(live(film).map((s) => [s.id, clamp((m[s.id] ?? 0) + d)])) } : m);
  const prev = film.eventFx ?? { buzz: 0, critics: 0 };
  const cost = eventCost(film, fx);
  return label({
    ...film,
    postwork: {
      ...w, event: undefined, eventsSeen: [...w.eventsSeen, w.event],
      theme: clamp(w.theme + (fx.theme ?? 0)), moments: clamp(w.moments + (fx.moments ?? 0)), fx: bump(w.fx, fx.fx), sound: bump(w.sound, fx.sound),
      weeks: w.weeks + (fx.weeks ?? 0),
      log: [...w.log, { week: w.weeks, text: `${def?.title ?? 'Event'}: ${def?.options[choice] ?? ''}` }],
    },
    ledger: cost ? [...film.ledger, { label: `Post: ${def?.title.toLowerCase() ?? 'event'}`, amount: cost, phase: 'post' }] : film.ledger,
    calendar: { ...film.calendar, postWeeks: film.calendar.postWeeks + (fx.weeks ?? 0) },
    eventFx: { buzz: prev.buzz + (fx.buzz ?? 0), critics: prev.critics + (fx.critics ?? 0) },
  });
}

/** Lock the final cut and go to the premiere. */
export const lockCut = (film: Film): PostResult => finishPost(decidePostEvent(openPost(film), 1), lvl(film));

// ---------------- Letting the team decide ----------------

/** The plan the team would suggest: the best focus per department, leaving out work that isn't worth its price. */
export function suggestPlan(film0: Film, money = Infinity): PostPlan {
  const film = openPost(film0);
  const level = lvl(film);
  const worth = (f: Film) => { const s = postSummary(f, level); return s.scores.reduce((a, x) => a + x.total, 0) - s.overproduction * 2; };
  const now = worth(film);
  const options: { [D in Dept]: PostPlan[D][] } = {
    music: (['theme', 'moments'] as const).map((focus) => ({ effort: 'steady', focus })),
    fx: ['all', ...live(film).map((s: Scene) => s.id)].map((target) => ({ effort: 'steady', target })),
    sound: ['all', ...live(film).map((s) => s.id)].map((target) => ({ effort: 'steady', target })),
  };
  const picks = DEPTS.map((d) => {
    const best = (options[d] as PostPlan[Dept][]).map((o) => {
      const plan = { ...IDLE, [d]: o } as PostPlan;
      return { d, o, gain: worth(advance(film, plan, EXPECTED).film) - now };
    }).sort((a, b) => b.gain - a.gain)[0];
    return { ...best, cost: deptCost(film, d, 'steady') };
  }).filter((x) => x.gain >= 1).sort((a, b) => b.gain / b.cost - a.gain / a.cost);
  let left = money - editCrewCost(film);
  let plan = IDLE;
  for (const x of picks) if (x.cost <= left) { plan = { ...plan, [x.d]: x.o } as PostPlan; left -= x.cost; }
  return plan;
}

/** Hand the rest of post to the team: steady weeks within a budget and a number of weeks. */
export function autoPost(film0: Film, budget: number, weeks: number): Film {
  let film = openPost(film0);
  const start = film.ledger.reduce((a, e) => a + e.amount, 0);
  const from = film.postwork!.weeks;
  while (film.postwork!.weeks - from < weeks) {
    const left = budget - (film.ledger.reduce((a, e) => a + e.amount, 0) - start);
    const plan = suggestPlan(film, left);
    if (DEPTS.every((d) => plan[d].effort === 'off') || previewWeek(film, plan).cut < W().autoMinGain) break;
    const r = workWeek(film, plan);
    if (!r.ok) break;
    film = decidePostEvent(r.film, 1);
  }
  return film;
}
