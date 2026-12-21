import { describe, it, expect } from 'vitest';
import { awardDrivers, awardSeason, seasonResults, AWARD_CATEGORIES } from '../src/engine/awards';
import { createRng } from '../src/engine/rng';
import type { Film } from '../src/engine/types';
import { premiereProfile } from './helpers';

const base = () => premiereProfile('drama', 40000).activeFilm!;
const tuned = (f: Film, q: number, level = 8): Film => ({
  ...f, contract: { ...f.contract, level }, scriptQuality: q,
  scenes: f.scenes.map((s) => ({ ...s, takes: s.takes.map((t) => ({ ...t, score: q, meters: { pace: q, chemistry: q, dialogue: q } })) })),
});
const season = (f: Film, seed: number, r: number) => awardSeason(createRng(seed), f, { critics: r, audience: r }, false, 5);

describe('awards season', () => {
  it('judges each category on its own craft', () => {
    const d = awardDrivers(tuned(base(), 60), { critics: 60, audience: 60 });
    const better = awardDrivers({ ...tuned(base(), 60), scriptQuality: 95 }, { critics: 60, audience: 60 });
    expect(better.screenplay!.v).toBeGreaterThan(d.screenplay!.v);
    expect(better.cinematography!.v).toBeCloseTo(d.cinematography!.v);
    expect(d.lead?.person).toBeTruthy();
  });

  it('is deterministic per seed and lists five nominees per category', () => {
    const f = tuned(base(), 80);
    expect(season(f, 3, 80)).toEqual(season(f, 3, 80));
    for (const e of season(f, 3, 80)) {
      expect(e.nominees).toHaveLength(5);
      if (e.nominated) expect(e.nominees[0]).toBe(f.title);
      if (e.won) expect(e.winner).toBe(f.title);
      expect(['favourite', 'contender', 'longshot', 'out']).toContain(e.odds);
    }
  });

  it('a weak film can still get a craft nod; a masterpiece can sweep', () => {
    const runs = (q: number, r: number) => Array.from({ length: 60 }, (_, i) => seasonResults(season(tuned(base(), q), i + 1, r)));
    const weak = runs(55, 50);
    expect(weak.some((s) => s.nominations.length > 0)).toBe(true);
    expect(weak.every((s) => s.wins.length <= 2)).toBe(true);
    const great = runs(97, 95);
    expect(Math.max(...great.map((s) => s.wins.length))).toBeGreaterThanOrEqual(6);
    expect(great.reduce((a, s) => a + s.nominations.length, 0) / great.length).toBeGreaterThan(weak.reduce((a, s) => a + s.nominations.length, 0) / weak.length + 3);
  });

  it('only films with effects or music compete there', () => {
    const f = { ...tuned(base(), 70), music: 'none' as Film['music'] };
    const ids = season(f, 1, 70).map((e) => e.id);
    expect(ids).not.toContain('score');
    expect(ids.length).toBeLessThanOrEqual(AWARD_CATEGORIES.length);
  });
});
