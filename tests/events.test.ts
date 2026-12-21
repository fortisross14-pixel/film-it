import { castProfile, okP } from './helpers';
import { doWeek, resolveEvent, crewWeekCost } from '../src/engine/shooting';
import { applyEvent, eventFx, EVENTS, rollEvent } from '../src/engine/events';
import { spent } from '../src/engine/script';
import { TUNING } from '../src/engine/tuning';
import type { Profile } from '../src/engine/types';

/** Take club weeks until an event shows up. */
function untilEvent(p: Profile): Profile {
  for (let i = 0; i < 40; i++) {
    p = okP(doWeek(p, { kind: 'relax' }));
    if (p.activeFilm!.shooting!.event) return p;
  }
  throw new Error('no event in 40 weeks');
}

describe('production events', () => {
  it('every event has tuning for both options', () => {
    for (const e of EVENTS) expect(TUNING.events.fx[e.id]).toHaveLength(2);
  });

  it('events show up now and then, never before the minimum week, at most a few per film', () => {
    let p = castProfile();
    p = untilEvent(p);
    const f = p.activeFilm!;
    expect(f.shooting!.event!.week).toBeGreaterThanOrEqual(TUNING.events.minWeek);
    // Ignoring it (another week) applies the default and records it.
    p = okP(doWeek(p, { kind: 'relax' }));
    expect(p.activeFilm!.shooting!.eventsSeen).toContain(f.shooting!.event!.id);
    for (let i = 0; i < 60; i++) {
      if (p.activeFilm!.shooting!.event) p = okP(resolveEvent(p, 1));
      p = okP(doWeek(p, { kind: 'relax' }));
    }
    expect(p.activeFilm!.shooting!.eventsSeen!.length).toBeLessThanOrEqual(TUNING.events.maxPerFilm);
  });

  it('the active choice applies its effects: cost, weeks, buzz and critics', () => {
    const p = untilEvent(castProfile());
    const f = p.activeFilm!;
    const id = f.shooting!.event!.id;
    const fx = eventFx(id, 0);
    const after = okP(resolveEvent(p, 0)).activeFilm!;
    expect(after.shooting!.event).toBeUndefined();
    expect(after.calendar.shootWeeks).toBe(f.calendar.shootWeeks + (fx.weeks ?? 0));
    const cost = Math.round((fx.cost ?? 0) * f.contract.budget + (fx.weeks ?? 0) * crewWeekCost(f)) - Math.round((fx.money ?? 0) * f.contract.budget);
    expect(spent(after) - spent(f)).toBe(cost);
    expect(after.eventFx).toEqual({ buzz: fx.buzz ?? 0, critics: fx.critics ?? 0 });
  });

  it('rolls are tied to the film and week, so they are repeatable', () => {
    const f = castProfile().activeFilm!;
    const st = f.shooting!;
    const a = Array.from({ length: 20 }, (_, w) => rollEvent(f, st, w + 2).event?.id);
    const b = Array.from({ length: 20 }, (_, w) => rollEvent(f, st, w + 2).event?.id);
    expect(a).toEqual(b);
    expect(applyEvent(f, 0, 10)).toBe(f); // nothing open
  });
});
