import { postProfile } from './helpers';
import { computeResults } from '../src/engine/premiere';
import { effectiveBoxOfficeTarget, releasePlan, setRelease } from '../src/engine/marketing';
import { createRng } from '../src/engine/rng';
import { TUNING } from '../src/engine/tuning';
import type { Film } from '../src/engine/types';

const withRelease = (f: Film, id: string) => { const r = setRelease(f, id); if (!r.ok) throw new Error(r.reason); return r.film; };
const avgBo = (f: Film) => { let t = 0; for (let s = 1; s <= 20; s++) t += computeResults(createRng(s), { ...f, phase: 'premiere' }, []).boxOffice; return t / 20; };

describe('release plans', () => {
  it('only during the edit, and only known plans', () => {
    const f = postProfile().activeFilm!;
    expect(setRelease(f, 'nope').ok).toBe(false);
    expect(setRelease({ ...f, phase: 'shooting' }, 'summer').ok).toBe(false);
  });

  it('each plan moves the studio target with it', () => {
    const f = postProfile().activeFilm!;
    for (const id of Object.keys(TUNING.release.plans)) {
      expect(effectiveBoxOfficeTarget(withRelease(f, id))).toBe(Math.round(effectiveBoxOfficeTarget(f) * TUNING.release.plans[id].target));
    }
  });

  it('a summer release suits a comedy better than a drama', () => {
    expect(releasePlan({ contract: { genre: 'comedy' }, release: 'summer' } as Film).opening)
      .toBeGreaterThan(releasePlan({ contract: { genre: 'drama' }, release: 'summer' } as Film).opening);
  });

  it('limited and streaming earn less than wide; awards season lifts critics', () => {
    const f = postProfile().activeFilm!;
    const wide = avgBo(f);
    expect(avgBo(withRelease(f, 'limited'))).toBeLessThan(wide);
    expect(avgBo(withRelease(f, 'streaming'))).toBeLessThan(wide);
    const c = (x: Film) => computeResults(createRng(3), { ...x, phase: 'premiere' }, []).criticsRating;
    expect(c(withRelease(f, 'awards'))).toBeGreaterThanOrEqual(c(f));
  });
});
