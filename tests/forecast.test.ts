// The production forecast (audit §7–8): one source of truth, honest ranges, real risks.

import { describe, expect, it } from 'vitest';
import { forecast, weekPreview } from '../src/engine/forecast';
import { castProfile, postProfile, premiereProfile } from './helpers';
import { runPremiere } from '../src/engine/premiere';
import { doWeek } from '../src/engine/shooting';
import type { Grade, Profile } from '../src/engine/types';

const ORDER: Grade[] = ['A', 'B', 'C', 'D', 'F'];
const ok = (r: { ok: true; profile: Profile } | { ok: false; reason: string }) => { if (!r.ok) throw new Error(r.reason); return r.profile; };

describe('forecast', () => {
  it('works at every phase and narrows as production goes on', () => {
    const cast = castProfile();
    const post = postProfile();
    const fCast = forecast(cast), fPost = forecast(post);
    for (const f of [fCast, fPost]) {
      expect(f.audience[0]).toBeLessThanOrEqual(f.audience[1]);
      expect(ORDER.indexOf(f.grade.best)).toBeLessThanOrEqual(ORDER.indexOf(f.grade.likely));
      expect(ORDER.indexOf(f.grade.worst)).toBeGreaterThanOrEqual(ORDER.indexOf(f.grade.likely));
    }
    expect(fPost.audience[1] - fPost.audience[0]).toBeLessThan(fCast.audience[1] - fCast.audience[0]);
    expect(fCast.schedule.toCome).toBeGreaterThan(fPost.schedule.toCome);
  });

  it('agrees with the real premiere once the cut is locked', () => {
    const p = premiereProfile();
    const f = forecast(p);
    const real = ok(runPremiere(p)).activeFilm!;
    expect(real.results!.publicRating).toBeGreaterThanOrEqual(f.audience[0] - 4);
    expect(real.results!.publicRating).toBeLessThanOrEqual(f.audience[1] + 4);
    expect(real.results!.criticsRating).toBeGreaterThanOrEqual(f.critics[0] - 4);
    expect(real.results!.criticsRating).toBeLessThanOrEqual(f.critics[1] + 4);
    expect(Math.abs(ORDER.indexOf(real.grade!) - ORDER.indexOf(f.grade.likely))).toBeLessThanOrEqual(1);
  });

  it('runs before casting with typical actors standing in', () => {
    const p = castProfile();
    const f0 = p.activeFilm!;
    const casting = { ...p, activeFilm: { ...f0, phase: 'casting' as const, shooting: undefined, ledger: f0.ledger.filter((e) => e.phase !== 'casting'), roles: f0.roles.map((r) => ({ ...r, actor: undefined, pay: undefined })) } };
    const f = forecast(casting);
    expect(f.certainty).toBe('low');
    expect(f.budget.toCome).toBeGreaterThan(0);
    expect(f.quality.cast).toBeUndefined();
  });

  it('warns about money before it runs out', () => {
    const p = castProfile();
    const broke = { ...p, activeFilm: { ...p.activeFilm!, contract: { ...p.activeFilm!.contract, budget: 50 } } };
    const f = forecast(broke);
    expect(f.risks[0].level).toBe('high');
    expect(f.risks[0].text).toMatch(/won't cover/);
  });

  it('shows what a rehearsal would do to a scene before you spend the week', () => {
    const p = castProfile();
    const s = p.activeFilm!.scenes[0];
    const after = ok(doWeek(p, { kind: 'practice', sceneId: s.id }));
    const preview = weekPreview(p, after).find((x) => x.sceneId === s.id)!;
    expect(preview.after).toBeGreaterThan(preview.before);
  });
});
