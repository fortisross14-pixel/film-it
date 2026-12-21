// Production events: now and then a shooting week brings a situation with two choices — a
// studio executive on set, a storm, a lead who improvises something special, a composer who
// is free, emergency money with strings attached. Each is a readable trade-off. Ignoring one
// (taking another week, or wrapping) applies the second, default option.
// Rolled from the film id and week, so they don't disturb the profile's random sequence.

import type { Film, Profile, ShootingState } from './types';
import { TUNING, type EventFx } from './tuning';
import { createRng } from './rng';
import { spent } from './script';

const E = () => TUNING.events;
const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));

export interface EventDef {
  id: string;
  title: string;
  text: string;
  options: [string, string];
  /** Can it happen now? */
  when?: (film: Film, st: ShootingState) => boolean;
}

const avgFatigue = (st: ShootingState) => {
  const v = Object.values(st.fatigue);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
};
const shotShare = (film: Film) => film.scenes.length ? film.scenes.filter((s) => s.chosenTakeId).length / film.scenes.length : 0;

export const EVENTS: EventDef[] = [
  { id: 'executive', title: 'A studio executive visits', text: 'Someone from the studio wants to see how their money is being spent.',
    options: ['Give them the full tour', 'Keep working, polite but busy'] },
  { id: 'storm', title: 'A storm hits', text: 'The weather shuts down the planned set for days.',
    options: ['Wait it out', 'Move indoors and improvise'] },
  { id: 'improv', title: 'Your lead improvises', text: 'In rehearsal, the lead found something nobody wrote. It is raw and strange.',
    options: ['Keep it in the film', 'Stick to the script'],
    when: (f) => f.roles.some((r) => r.type === 'main' && r.actor) },
  { id: 'supporting', title: 'A supporting actor shines', text: 'One of the smaller parts is stealing every scene.',
    options: ['Expand the role', 'Keep the role small'],
    when: (f) => f.roles.some((r) => r.type !== 'main' && r.actor) },
  { id: 'composer', title: 'A famous composer is free', text: 'A celebrated composer has a gap in their schedule and liked your script.',
    options: ['Hire them', 'Pass'] },
  { id: 'financing', title: 'Emergency money', text: 'The budget is tight. The studio offers more money, with an executive watching every cut.',
    options: ['Accept the money', 'Decline'],
    when: (f) => spent(f) >= f.contract.budget * E().financingAt },
  { id: 'tired', title: 'The cast is exhausted', text: 'Long days are catching up with everyone.',
    options: ['Give everyone a week off', 'Push on'],
    when: (_f, st) => avgFatigue(st) >= E().tiredAt },
  { id: 'testScreening', title: 'A test audience dislikes the ending', text: 'The studio showed a rough cut. The ending left people cold.',
    options: ['Reshoot the ending', 'Defend your vision'],
    when: (f) => shotShare(f) >= 0.5 },
  { id: 'press', title: 'A journalist asks to visit', text: 'A big magazine wants a behind-the-scenes story.',
    options: ['Let them in', 'Closed set'] },
];
export const eventById = (id: string) => EVENTS.find((e) => e.id === id);
export const eventFx = (id: string, choice: 0 | 1): EventFx => E().fx[id]?.[choice] ?? {};

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Maybe start an event after this week. */
export function rollEvent(film: Film, st: ShootingState, week: number): ShootingState {
  if (st.event || week < E().minWeek || (st.eventsSeen?.length ?? 0) >= E().maxPerFilm) return st;
  const rng = createRng(hash(`${film.id}:event:${week}`));
  if (!rng.chance(E().chance)) return st;
  const open = EVENTS.filter((e) => !st.eventsSeen?.includes(e.id) && (!e.when || e.when(film, st)));
  if (!open.length) return st;
  return { ...st, event: { id: rng.pick(open).id, week } };
}

/** Short plain words for an option's effects (for the buttons). */
export function describeFx(film: Film, fx: EventFx, crewWeek: number): string[] {
  const out: string[] = [];
  const cost = Math.round((fx.cost ?? 0) * film.contract.budget + (fx.weeks ?? 0) * crewWeek);
  if (fx.weeks) out.push(`+${fx.weeks} week`);
  if (cost) out.push(`−$${cost}K`);
  if (fx.money) out.push(`+$${Math.round(fx.money * film.contract.budget)}K budget`);
  if (fx.buzz) out.push(`${fx.buzz > 0 ? '+' : ''}${fx.buzz} buzz`);
  if (fx.critics) out.push(`${fx.critics > 0 ? '+' : ''}${fx.critics} critics`);
  if (fx.bond) out.push(`${fx.bond > 0 ? '+' : ''}${fx.bond} cast bond`);
  if (fx.fatigue) out.push(`${fx.fatigue > 0 ? '+' : ''}${fx.fatigue} fatigue`);
  return out.length ? out : ['No change'];
}

/** Apply a choice to the film (clears the event). */
export function applyEvent(film: Film, choice: 0 | 1, crewWeek: number): Film {
  const st = film.shooting;
  if (!st?.event) return film;
  const def = eventById(st.event.id);
  const fx = eventFx(st.event.id, choice);
  const week = film.calendar.shootWeeks + film.calendar.postWeeks;
  const fatigue = fx.fatigue ? Object.fromEntries(Object.entries(st.fatigue).map(([k, v]) => [k, clamp(v + fx.fatigue!)])) : st.fatigue;
  const ledger = [...film.ledger];
  const cost = Math.round((fx.cost ?? 0) * film.contract.budget + (fx.weeks ?? 0) * crewWeek);
  if (cost) ledger.push({ label: `Week ${week}: ${def?.title.toLowerCase() ?? 'event'}`, amount: cost, phase: 'shooting' });
  if (fx.money) ledger.push({ label: `Week ${week}: studio top-up`, amount: -Math.round(fx.money * film.contract.budget), phase: 'shooting' });
  const prev = film.eventFx ?? { buzz: 0, critics: 0 };
  return {
    ...film,
    shooting: {
      ...st,
      event: undefined,
      eventsSeen: [...(st.eventsSeen ?? []), st.event.id],
      bond: clamp(st.bond + (fx.bond ?? 0)),
      fatigue,
      log: [...st.log, { week, text: `${def?.title ?? 'Event'}: ${def?.options[choice] ?? ''}` }],
    },
    calendar: { ...film.calendar, shootWeeks: film.calendar.shootWeeks + (fx.weeks ?? 0) },
    ledger,
    eventFx: { buzz: prev.buzz + (fx.buzz ?? 0), critics: prev.critics + (fx.critics ?? 0) },
  };
}

export type EventResult = { ok: true; profile: Profile } | { ok: false; reason: string };
