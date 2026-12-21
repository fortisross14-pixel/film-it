// The production forecast: one place that answers "am I making a good film, and will the
// studio be happy?" at any phase. Every screen reads this instead of keeping its own scoring.
//
// How: build the film as it would be if it were finished from here (typical actors in roles
// not yet cast, the expected take for scenes not yet shot on the best set you own, the edit as
// it stands, the remaining weeks and costs on the books), then run the real premiere and
// grade on it with a few fixed seeds. Ranges widen the earlier the phase, so the forecast
// never pretends to know the result.

import { scriptScore } from './screenplay';
import type { Actor, Film, FilmRecord, FilmResults, Grade, Meter, Profile, ReqSeverity, Scene } from './types';
import { createRng } from './rng';
import { SETS, setById } from './data/sets';
import { directorById } from './data/directors';
import { checkRequirements, scriptCost, spent } from './script';
import { rolePay } from './casting';
import { METERS, chosenTake, crewWeekCost, predictMeters, setFit, shootWeekCost, takeScore, weeksUsed } from './shooting';
import { postSummary } from './post';
import { computeResults } from './premiere';
import { gradeFilm, reqSeverity } from './grade';
import { describeHardReq } from './format';
import { effectiveBoxOfficeTarget } from './marketing';

export interface Risk {
  level: 'high' | 'medium' | 'info';
  text: string;
  fix?: string;
}

export interface Forecast {
  /** How settled the forecast is: low early on, high once the cut is locked. */
  certainty: 'low' | 'medium' | 'high';
  quality: { script?: number; cast?: number; footage?: number; chemistry?: number };
  budget: { budget: number; spent: number; toCome: number; projected: number };
  schedule: { used: number; toCome: number; projected: number; deadline: number; spare: number };
  reqs: { met: number; total: number; missing: { text: string; severity: ReqSeverity }[]; pending: number };
  audience: [number, number];
  critics: [number, number];
  boxOffice: [number, number];
  target: number;
  grade: { likely: Grade; best: Grade; worst: Grade };
  risks: Risk[];
}

const ORDER: Grade[] = ['A', 'B', 'C', 'D', 'F'];
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

/** A typical actor from the roster (a decent pick, not the best), for roles not cast yet. */
function typicalActor(pool: Actor[]): Actor | undefined {
  if (!pool.length) return undefined;
  const sorted = [...pool].sort((a, b) => a.acting + a.starPower - (b.acting + b.starPower));
  return sorted[Math.floor(sorted.length * 0.6)];
}

/** The best expected take for a scene: best set you own, best focus. */
export function expectedTake(film: Film, scene: Scene, sets: string[], level: number): { score: number; meters: Record<Meter, number>; setId: string; focus: Meter } {
  const owned = SETS.filter((s) => sets.includes(s.id));
  const set = [...owned].sort((a, b) => setFit(b, scene) - setFit(a, scene))[0] ?? SETS[0];
  let best = { score: -1, meters: { pace: 0, chemistry: 0, dialogue: 0 } as Record<Meter, number>, setId: set.id, focus: 'pace' as Meter };
  for (const focus of METERS) {
    const meters = predictMeters(film, scene, set, focus, level).meters;
    const score = takeScore(scene, meters);
    if (score > best.score) best = { score, meters, setId: set.id, focus };
  }
  return best;
}

/** The film as if finished from here, plus what that takes in money and weeks. */
function projectFilm(p: Profile, film: Film) {
  const level = film.directorLevel ?? p.directors[film.directorId]?.level ?? 1;
  const director = directorById(film.directorId);
  const stand = typicalActor(p.actorPool);
  let toCome = 0, weeks = 0;
  // Script not locked: its quality as written, and its cost.
  const scriptQ = film.scriptQuality ?? scriptScore(film, director, level).total;
  if (film.phase === 'script') toCome += scriptCost(film, director, level);
  // Casting: actors already picked keep their pay; open roles get a typical actor.
  const roles = film.roles.map((r) => {
    if (r.actor) {
      if (r.pay === undefined) toCome += rolePay(film, r, r.actor);
      return r;
    }
    if (!stand) return r;
    const actor = { ...stand, id: `${stand.id}~${r.id}` };
    toCome += rolePay(film, r, actor);
    return { ...r, actor };
  });
  let f: Film = { ...film, roles, scriptQuality: scriptQ };
  // Shooting: expected takes for scenes without one; a week each, plus the filler week.
  if (film.phase === 'script' || film.phase === 'casting' || film.phase === 'shooting') {
    const scenes = f.scenes.map((s) => {
      if (chosenTake(s)) return s;
      const t = expectedTake(f, s, p.unlocks.sets, level);
      toCome += shootWeekCost(f, s, setById(t.setId));
      weeks += 1;
      const take = { id: `fc-${s.id}`, sceneId: s.id, setId: t.setId, focus: t.focus, version: 'take' as const, meters: t.meters, score: t.score, week: 0, feedback: '' };
      return { ...s, takes: [...s.takes, take], chosenTakeId: take.id };
    });
    f = { ...f, scenes };
    if (!film.fillerShot) {
      toCome += crewWeekCost(f);
      weeks += 1;
    }
  }
  // Post: the edit as it stands.
  if (film.phase !== 'premiere' && film.phase !== 'done') {
    const post = postSummary(f, level);
    toCome += post.cost;
    weeks += post.weeks;
  }
  const projected: Film = {
    ...f,
    phase: 'premiere',
    directorLevel: level,
    ledger: [...f.ledger, { label: 'Forecast: still to come', amount: Math.round(toCome), phase: 'post' }],
    calendar: { ...f.calendar, postWeeks: f.calendar.postWeeks + weeks },
  };
  return { projected, toCome: Math.round(toCome), weeks, level };
}

const SPREAD: Record<Film['phase'], number> = { script: 10, casting: 8, shooting: 6, post: 3, premiere: 1, done: 0 };

export function forecast(p: Profile, film: Film = p.activeFilm!, history: FilmRecord[] = p.filmography): Forecast {
  const { projected, toCome, weeks } = projectFilm(p, film);
  // The real premiere and grade, a few fixed nights.
  const runs: FilmResults[] = [1, 2, 3, 4, 5].map((seed) => computeResults(createRng(seed * 7919), projected, history));
  const med = (k: 'publicRating' | 'criticsRating' | 'boxOffice') => [...runs.map((r) => r[k])].sort((a, b) => a - b)[2];
  const shotShare = film.scenes.length ? film.scenes.filter((s) => chosenTake(s)).length / film.scenes.length : 0;
  const spread = film.phase === 'shooting' ? 2 + SPREAD.shooting * (1 - shotShare) : SPREAD[film.phase];
  const base: FilmResults = { ...runs[2], publicRating: med('publicRating'), criticsRating: med('criticsRating'), boxOffice: med('boxOffice') };
  const shifted = (d: number): FilmResults => ({
    ...base,
    publicRating: clamp(base.publicRating + d), criticsRating: clamp(base.criticsRating + d),
    boxOffice: Math.round(base.boxOffice * (1 + d / 40)), nominations: d > 0 ? base.nominations : [], wins: d > 0 ? base.wins : [],
  });
  const likely = gradeFilm(projected, base).grade;
  const best = gradeFilm(projected, shifted(spread)).grade;
  const worst = gradeFilm(projected, shifted(-spread)).grade;

  // Quality so far.
  const cast = film.roles.filter((r) => r.actor);
  const shot = film.scenes.map(chosenTake).filter(Boolean);
  const quality: Forecast['quality'] = {
    script: projected.scriptQuality,
    cast: cast.length ? Math.round(avg(cast.map((r) => r.actor!.acting))) : undefined,
    footage: shot.length ? Math.round(avg(shot.map((t) => t!.score))) : undefined,
    chemistry: shot.length ? Math.round(avg(shot.map((t) => t!.meters.chemistry))) : undefined,
  };

  const reqChecks = checkRequirements({ ...film, scenes: film.scenes.filter((s) => !s.cut) });
  const reqs = {
    met: reqChecks.filter((r) => r.status === 'met').length,
    total: reqChecks.length,
    pending: reqChecks.filter((r) => r.status === 'pending').length,
    missing: reqChecks.filter((r) => r.status === 'missing').map((r) => ({ text: describeHardReq(r.req), severity: reqSeverity(r.req) })),
  };

  const c = film.contract;
  const sp = spent(film);
  const budget = { budget: c.budget, spent: sp, toCome, projected: sp + toCome };
  const used = weeksUsed(film);
  const schedule = { used, toCome: weeks, projected: used + weeks, deadline: c.deadlineWeeks, spare: c.deadlineWeeks - used - weeks };
  const target = effectiveBoxOfficeTarget(film);

  const lo = (x: number) => Math.round(clamp(x - spread)), hi = (x: number) => Math.round(clamp(x + spread));
  const out: Forecast = {
    certainty: spread >= 7 ? 'low' : spread >= 3 ? 'medium' : 'high',
    quality, budget, schedule, reqs,
    audience: [lo(base.publicRating), hi(base.publicRating)],
    critics: [lo(base.criticsRating), hi(base.criticsRating)],
    boxOffice: [Math.round(base.boxOffice * (1 - spread / 40)), Math.round(base.boxOffice * (1 + spread / 40))],
    target,
    grade: { likely, best: ORDER[Math.min(ORDER.indexOf(best), ORDER.indexOf(likely))], worst: ORDER[Math.max(ORDER.indexOf(worst), ORDER.indexOf(likely))] },
    risks: [],
  };
  out.risks = risks(film, out);
  return out;
}

/** What could go wrong from here, most serious first, each with a way out. */
function risks(film: Film, f: Forecast): Risk[] {
  const out: Risk[] = [];
  const c = film.contract;
  const short = f.budget.projected - f.budget.budget;
  if (short > 0) {
    out.push({
      level: short > c.budget * 0.1 ? 'high' : 'medium',
      text: `The money left won't cover the planned shoot and edit: about ${fmt(short)} short.`,
      fix: film.phase === 'post' ? 'Use less VFX/SFX or cheaper music.' : 'Pick cheaper sets, skip extra takes, or polish less in the edit.',
    });
  }
  if (f.schedule.spare < 0) {
    out.push({ level: f.schedule.spare <= -2 ? 'high' : 'medium', text: `At this pace you deliver ${-f.schedule.spare} week${f.schedule.spare === -1 ? '' : 's'} late.`, fix: 'Skip rehearsals and retakes, or use less post work.' });
  } else if (film.phase === 'shooting' && f.schedule.spare > 0) {
    out.push({ level: 'info', text: `The schedule leaves ${f.schedule.spare} spare week${f.schedule.spare === 1 ? '' : 's'} for rehearsals, club nights or retakes.` });
  }
  for (const m of f.reqs.missing) {
    out.push({ level: m.severity === 'essential' ? 'high' : m.severity === 'major' ? 'medium' : 'info', text: `Missing: ${m.text} (${m.severity}).`, fix: film.phase === 'script' ? 'Add it to the script before you lock it.' : undefined });
  }
  if (film.shooting) {
    for (const r of film.roles) {
      const v = film.shooting.fatigue[r.id] ?? 0;
      if (v >= 60 && r.actor) out.push({ level: r.billing === 'lead' ? 'high' : 'medium', text: `${r.actor.name} is exhausted (${v}% fatigue): takes with them will suffer.`, fix: 'A day off restores the cast.' });
    }
  }
  const shot = film.scenes.map((s, i) => ({ i, t: chosenTake(s) })).filter((x) => x.t);
  if (shot.length >= 2) {
    const weakest = shot.reduce((a, b) => (b.t!.score < a.t!.score ? b : a));
    const mean = avg(shot.map((x) => x.t!.score));
    if (weakest.t!.score < mean - 10) out.push({ level: 'medium', text: `Scene ${weakest.i + 1} is your weakest (${weakest.t!.score}): audiences punish the weakest scene.`, fix: film.phase === 'shooting' ? 'Rehearse it and shoot it again.' : 'Pick another take, add polish, or cut it.' });
  }
  const w = c.weights;
  if (w.critics + w.awards >= 0.45 && f.critics[1] < 65) out.push({ level: 'medium', text: `${c.studio.name} wants strong reviews; the forecast is ${f.critics[0]}–${f.critics[1]}%.`, fix: 'Critics love a strong script, acting, chemistry and a great best scene.' });
  if (w.public >= 0.35 && f.audience[1] < 60) out.push({ level: 'medium', text: `${c.studio.name} wants a crowd-pleaser; the audience forecast is ${(f.audience[0] / 10).toFixed(1)}–${(f.audience[1] / 10).toFixed(1)}.`, fix: 'Stars, spectacle and no weak scenes win audiences.' });
  if (w.boxOffice >= 0.35 && f.boxOffice[1] < f.target) out.push({ level: 'medium', text: `Box office forecast ${fmt(f.boxOffice[0])}–${fmt(f.boxOffice[1])} is under the ${fmt(f.target)} target.`, fix: 'Bigger stars, a better poster or more marketing raise the opening.' });
  const rank = { high: 0, medium: 1, info: 2 };
  return out.sort((a, b) => rank[a.level] - rank[b.level]);
}

const fmt = (k: number) => (Math.abs(k) >= 1000 ? `$${Number((k / 1000).toFixed(1))}M` : `$${Math.round(k)}K`);

/** Shooting: how a week's activity would change the expected take of each scene not shot yet. */
export function weekPreview(p: Profile, after: Profile): { sceneId: string; before: number; after: number }[] {
  const film = p.activeFilm!, next = after.activeFilm!;
  const level = film.directorLevel ?? p.directors[film.directorId]?.level ?? 1;
  return film.scenes.filter((s) => !chosenTake(s) || (film.shooting?.shoots[s.id] ?? 0) > 0).map((s) => ({
    sceneId: s.id,
    before: expectedTake(film, s, p.unlocks.sets, level).score,
    after: expectedTake(next, next.scenes.find((x) => x.id === s.id)!, p.unlocks.sets, level).score,
  }));
}

