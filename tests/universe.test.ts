import { describe, it, expect } from 'vitest';
import { industryFilms, milestonesFor, sortUniverse, universeDirectors, universeFilms, filmLegacy } from '../src/engine/universe';
import { premiereProfile } from './helpers';
import { computeResults, deliverFilm, runPremiere } from '../src/engine/premiere';
import { createRng } from '../src/engine/rng';
import type { Film } from '../src/engine/types';
import { TUNING } from '../src/engine/tuning';

describe('universe', () => {
  it('the industry is fixed per universe and differs between universes', () => {
    const a = industryFilms({ createdAt: 1000 }), b = industryFilms({ createdAt: 2000 });
    expect(industryFilms({ createdAt: 1000 })).toEqual(a);
    expect(a.map((f) => f.title)).not.toEqual(b.map((f) => f.title));
    expect(a).toHaveLength(8 * TUNING.universe.filmsPerGenre);
    const top = sortUniverse(a, 'boxOffice')[0];
    expect(['action', 'scifi', 'fantasy']).toContain(top.genre);
    expect(top.boxOffice).toBeLessThan(TUNING.premiere.boxOfficeCap.cap);
  });

  it('ranks your films and directors with the industry', () => {
    const p = runPremiere(premiereProfile()) as { ok: true; profile: import('../src/engine/types').Profile };
    const d = deliverFilm(p.profile);
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    const films = universeFilms(d.profile);
    expect(films.filter((f) => f.ours)).toHaveLength(1);
    expect(universeDirectors(d.profile).some((x) => x.ours)).toBe(true);
    expect(sortUniverse(films, 'critics')[0].critics).toBe(Math.max(...films.map((f) => f.critics)));
  });

  it('records add legacy: all-time, top ten, genre records', () => {
    const p = premiereProfile('drama', 40000);
    const f0 = p.activeFilm!;
    const withBo = (bo: number): Film => ({ ...f0, grade: 'B', results: { ...computeResults(createRng(1), f0), boxOffice: bo, criticsRating: 50, publicRating: 50 } });
    const ind = sortUniverse(industryFilms(p), 'boxOffice');
    expect(milestonesFor(p, withBo(ind[0].boxOffice + 1)).map((m) => m.kind)).toContain('allTime');
    expect(milestonesFor(p, withBo(ind[5].boxOffice + 1)).map((m) => m.kind)).toContain('topTen');
    const dramaTop = Math.max(...ind.filter((f) => f.genre === 'drama').map((f) => f.boxOffice));
    expect(milestonesFor(p, withBo(dramaTop + 1)).map((m) => m.kind)).toEqual(['genreRecord']);
    expect(milestonesFor(p, withBo(1000))).toEqual([]);
    expect(filmLegacy(withBo(1000), true)).toBeGreaterThan(filmLegacy(withBo(1000), false));
  });

  it('box office eases off near the cap', () => {
    const p = premiereProfile('action', 400000);
    const f = { ...p.activeFilm!, scriptQuality: 99 };
    const max = Math.max(...Array.from({ length: 40 }, (_, i) => computeResults(createRng(i), f).boxOffice));
    expect(max).toBeLessThan(TUNING.premiere.boxOfficeCap.cap);
  });
});

describe('ultimate achievements', () => {
  it('a #1 in a genre also counts as top 3 and top 10; the first holder keeps a feat', async () => {
    const { featsEarned, recordFeats, FEATS } = await import('../src/engine/universe');
    expect(featsEarned([{ kind: 'genreRecord', text: '', legacy: 0, feat: 'drama-1' }]).sort()).toEqual(['drama-1', 'drama-10', 'drama-3']);
    expect(featsEarned([{ kind: 'allTime', text: '', legacy: 0, feat: 'all-1' }]).sort()).toEqual(['all-1', 'all-10']);
    const p = premiereProfile();
    const a = recordFeats(p, ['drama-10'], 'A', 'Ana', 1);
    const b = recordFeats(a, ['drama-10', 'drama-3'], 'B', 'Bo', 2);
    expect(b.feats).toEqual([{ id: 'drama-10', film: 'A', director: 'Ana', at: 1 }, { id: 'drama-3', film: 'B', director: 'Bo', at: 2 }]);
    expect(new Set(FEATS.map((f) => f.id)).size).toBe(FEATS.length);
  });
});
