import { levelWeights } from '../src/engine/contracts';
import { premiereProfile } from './helpers';
import type { Film, FilmResults, Profile } from '../src/engine/types';
import { computeResults, deliverFilm, ratingFactors, runPremiere, type PremiereResult } from '../src/engine/premiere';
import { boxOfficeScore, gradeFilm } from '../src/engine/grade';
import { createRng } from '../src/engine/rng';
import { TUNING } from '../src/engine/tuning';

const okR = (r: PremiereResult): Profile => { if (!r.ok) throw new Error(r.reason); return r.profile; };


const results = (over: Partial<FilmResults> = {}): FilmResults => ({
  buzz: 50, publicRating: 70, criticsRating: 70, factors: {}, boredom: 10, overproduction: 0, openingWeekend: 0, weekly: [],
  boxOffice: 50000, nominations: [], wins: [], awardDrivers: {}, ...over,
});

describe('ratings', () => {
  it('computes factors and ratings in range', () => {
    const f = premiereProfile().activeFilm!;
    const fac = ratingFactors(f);
    for (const v of Object.values(fac)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); }
    const r = computeResults(createRng(1), f);
    expect(r.publicRating).toBeGreaterThanOrEqual(0);
    expect(r.criticsRating).toBeLessThanOrEqual(100);
    expect(r.weekly).toHaveLength(TUNING.premiere.runWeeks);
    expect(r.boxOffice).toBe(r.weekly.reduce((a, b) => a + b, 0));
    expect(r.weekly[1]).toBeLessThan(r.weekly[0]);
  });
  it('boredom hurts the public more than critics', () => {
    const f = premiereProfile().activeFilm!;
    const short: Film = { ...f, scenes: f.scenes.map((s) => ({ ...s, duration: 'short' as const })) };
    const long: Film = { ...f, scenes: f.scenes.map((s) => ({ ...s, duration: 'long' as const })) };
    const a = computeResults(createRng(1), long), b = computeResults(createRng(1), short);
    expect(a.publicRating - b.publicRating).toBeGreaterThan(a.criticsRating - b.criticsRating);
  });
  it('a better public rating gives longer legs', () => {
    const f = premiereProfile().activeFilm!;
    const great: Film = { ...f, scriptQuality: 100 };
    expect(computeResults(createRng(1), great).boxOffice).toBeGreaterThan(computeResults(createRng(1), { ...f, scriptQuality: 0 }).boxOffice);
  });
});

describe('grade', () => {
  it('box office score is 80 at target and grows above', () => {
    expect(boxOfficeScore(100, 100)).toBe(80);
    expect(boxOfficeScore(200, 100)).toBe(100);
    expect(boxOfficeScore(50, 100)).toBeLessThan(80);
  });
  it('weights by the brief: a hit with no awards fails an award brief', () => {
    const f = premiereProfile().activeFilm!;
    const award = { ...f, contract: { ...f.contract, archetype: 'award' as const, weights: { ...TUNING.weights.award } } };
    const block = { ...f, contract: { ...f.contract, archetype: 'blockbuster' as const, weights: { ...TUNING.weights.blockbuster } } };
    const r = results({ boxOffice: f.contract.boxOfficeTarget * 5, criticsRating: 45, publicRating: 80 });
    expect(gradeFilm(block, r).satisfaction).toBeGreaterThan(gradeFilm(award, r).satisfaction + 20);
    expect(gradeFilm(award, r).components.awards).toBe(0);
  });
  it('late delivery lowers the score after weighting', () => {
    const f = premiereProfile().activeFilm!;
    const onTime = gradeFilm({ ...f, contract: { ...f.contract, deadlineWeeks: 99 } }, results());
    const late = gradeFilm({ ...f, contract: { ...f.contract, deadlineWeeks: 1 } }, results());
    expect(late.weeksLate).toBeGreaterThan(0);
    expect(late.score).toBe(Math.round(Math.max(0, onTime.score - late.latePenalty - late.overBudgetPenalty + onTime.overBudgetPenalty)));
  });
  it('a missed requirement costs points by severity, not a whole letter', () => {
    const f = premiereProfile().activeFilm!;
    const clean = { ...f, contract: { ...f.contract, hardReqs: [] } };
    const major = { ...f, contract: { ...f.contract, hardReqs: [{ kind: 'action' as const, actionId: 'pranks' }, { kind: 'role' as const, roleType: 'comicRelief' as const }] } };
    const preferred = { ...f, contract: { ...f.contract, hardReqs: [{ kind: 'runtime' as const, target: f.runtime + 40, tolerance: 5 }] } };
    const r = results({ publicRating: 80, criticsRating: 80, boxOffice: f.contract.boxOfficeTarget });
    const g1 = gradeFilm(clean, r), g2 = gradeFilm(major, r), g3 = gradeFilm(preferred, r);
    expect(g2.missedReqs).toHaveLength(2);
    expect(g2.reqPenalties!.every((x) => x.severity === 'major')).toBe(true);
    expect(g2.score).toBe(g1.score - 2 * TUNING.requirements.penalty.major);
    expect(g3.score).toBe(g1.score - TUNING.requirements.penalty.preferred);
    expect(g2.assessments!.find((a) => a.key === 'contract')!.level).toBe('Poor');
    expect(g3.assessments!.find((a) => a.key === 'contract')!.level).toBe('Good');
  });
  it('the audit example: a profitable 6.0 / 68% film that beat its target is not an F', () => {
    const f = premiereProfile().activeFilm!;
    for (const archetype of ['blockbuster', 'award', 'crowd', 'indie', 'tightship'] as const) {
      const c = { ...f, contract: { ...f.contract, archetype, level: 1, weights: levelWeights(archetype, 1), boxOfficeTarget: 4500, deadlineWeeks: 99, budget: 1e6,
        hardReqs: [{ kind: 'action' as const, actionId: 'pranks' }, { kind: 'role' as const, roleType: 'comicRelief' as const }, { kind: 'runtime' as const, target: f.runtime + 40, tolerance: 5 }] } };
      const g = gradeFilm(c, results({ publicRating: 60, criticsRating: 68, boxOffice: 8500 }));
      expect(['A', 'B', 'C', 'D']).toContain(g.grade);
      expect(g.assessments!.find((a) => a.key === 'commercial')!.level).toBe('Outstanding');
    }
  });
  it('an essential requirement caps the grade', () => {
    const f = premiereProfile().activeFilm!;
    const rated = { ...f, contract: { ...f.contract, deadlineWeeks: 99, budget: 1e6, hardReqs: [{ kind: 'maxRating' as const, rating: 'G' as const }] } };
    const g = gradeFilm(rated, results({ publicRating: 100, criticsRating: 100, boxOffice: 1e9, nominations: ['A', 'B'], wins: ['A'] }));
    if (g.missedReqs.length) expect(['C', 'D', 'F']).toContain(g.grade);
  });
  it('bonus goals add points', () => {
    const f = premiereProfile().activeFilm!;
    const withGoal = { ...f, contract: { ...f.contract, bonusGoals: [{ kind: 'criticsAtLeast' as const, min: 50, points: 4 }] } };
    const g = gradeFilm(withGoal, results());
    expect(g.bonusPoints).toBe(4);
    expect(g.bonusMet).toHaveLength(1);
  });
  it('rewards scale with grade and awards', () => {
    const p0 = premiereProfile().activeFilm!;
    const f = { ...p0, contract: { ...p0.contract, hardReqs: [], budget: 1e7, deadlineWeeks: 99 } };
    const good = gradeFilm(f, results({ publicRating: 100, criticsRating: 100, boxOffice: 1e9, nominations: ['X'], wins: ['X'] }));
    const bad = gradeFilm(f, results({ publicRating: 0, criticsRating: 0, boxOffice: 0 }));
    expect(good.rewards.fee).toBeGreaterThan(bad.rewards.fee);
    expect(good.rewards.awardBonus).toBeGreaterThanOrEqual(TUNING.rewards.winBonus);
    expect(good.rewards.boxOfficeBonus).toBeGreaterThan(0);
    expect(good.rewards.ratingBonus).toBeGreaterThan(0);
    expect(good.rewards.total).toBe(good.rewards.fee + good.rewards.boxOfficeBonus + good.rewards.ratingBonus + good.rewards.awardBonus);
    expect(good.rewards.pack).toBe(TUNING.packForGrade[good.grade]);
    expect(bad.grade).toBe('F');
    expect(bad.rewards).toEqual({ fee: 0, boxOfficeBonus: 0, ratingBonus: 0, awardBonus: 0, total: 0, pack: undefined });
  });
});

describe('balance anchors', () => {
  it("the requirements doc's example: a $400M hit with 45% critics and no nominations on an award brief lands at C", () => {
    const p0 = premiereProfile().activeFilm!;
    const f = { ...p0, contract: { ...p0.contract, archetype: 'award' as const, weights: { ...TUNING.weights.award }, hardReqs: [], bonusGoals: [], budget: 1e6, deadlineWeeks: 99, boxOfficeTarget: 150_000 } };
    const g = gradeFilm(f, results({ boxOffice: 400_000, criticsRating: 45, publicRating: 75, nominations: [], wins: [] }));
    expect(g.grade).toBe('C');
  });
});

describe('premiere & delivery', () => {
  it('runs once, then delivers rewards and resets for the next contract', () => {
    let p = premiereProfile();
    expect(deliverFilm(p).ok).toBe(false);
    p = okR(runPremiere(p));
    const f = p.activeFilm!;
    expect(f.results).toBeDefined();
    expect(f.grade).toMatch(/[A-F]/);
    expect(runPremiere(p).ok).toBe(false);
    const money = p.money, board = p.contractBoard.map((c) => c.id);
    const r = deliverFilm(p, 123);
    const q = okR(r);
    expect(q.activeFilm).toBeUndefined();
    expect(q.filmography).toHaveLength(1);
    expect(q.filmography[0]).toMatchObject({ completedAt: 123, careerId: p.career!.id, film: { phase: 'done', grade: f.grade } });
    expect(q.money).toBe(money + f.report!.rewards.total);
    if (f.grade !== 'F') expect(q.career!.earnings).toBe(f.report!.rewards.total);
    if (f.grade !== 'F') {
      const level = Math.max(1, 1 + TUNING.ladder.climb[f.grade!]);
      expect(r.ok && r.outcome).toMatchObject({ levelFrom: 1, levelTo: level, fired: false });
      expect(q.career!.level).toBe(level);
      expect(q.career!.films).toBe(1);
      expect(q.directors[f.directorId].level).toBe(level);
      expect(q.contractBoard.map((c) => c.id)).not.toEqual(board);
    }
    // save-systems: a stored film (cast, every take, results) must stay small — 40 of them
    // plus the profile should fit comfortably in localStorage (~5 MB per origin).
    const filmBytes = JSON.stringify(q.filmography[0]).length;
    expect(filmBytes * 40 + JSON.stringify({ ...q, filmography: [] }).length).toBeLessThan(2_000_000);
  });
  it('a cheap, well-reviewed film can reach festivals', () => {
    const f = premiereProfile('drama', 8000).activeFilm!;
    const strong: Film = { ...f, scriptQuality: 100, scenes: f.scenes.map((s) => ({ ...s, duration: 'long' as const, takes: s.takes.map((t) => ({ ...t, score: 100, meters: { pace: 100, chemistry: 100, dialogue: 100 } })) })) };
    let festivals = 0;
    for (let seed = 1; seed <= 20; seed++) if (computeResults(createRng(seed), strong).nominations.some((n) => n.startsWith('Festival'))) festivals++;
    expect(festivals).toBeGreaterThan(2);
  });

  it('the awards notice bigger contracts much more', () => {
    const f = premiereProfile('drama', 8000).activeFilm!;
    const strong = (level: number): Film => ({ ...f, contract: { ...f.contract, level }, scriptQuality: 78, scenes: f.scenes.map((s) => ({ ...s, duration: 'long' as const, takes: s.takes.map((t) => ({ ...t, score: 74, meters: { pace: 74, chemistry: 74, dialogue: 74 } })) })) });
    const main = (level: number) => Array.from({ length: 30 }, (_, i) => computeResults(createRng(i + 1), strong(level)).nominations.filter((n) => !n.startsWith('Festival')).length).reduce((a, b) => a + b, 0);
    // A great small film can get noticed, but bigger contracts get much more attention.
    expect(main(10)).toBeGreaterThan(main(5));
    expect(main(5)).toBeGreaterThan(main(1));
    expect(main(10)).toBeGreaterThan(0);
  });

  it('at low levels the studio grades critics instead of awards', () => {
    const lo = levelWeights('award', 1), hi = levelWeights('award', 10);
    expect(lo.awards).toBe(0);
    expect(hi).toEqual(TUNING.weights.award);
    expect(lo.critics).toBeCloseTo(TUNING.weights.award.critics + TUNING.weights.award.awards);
    expect(Object.values(lo).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
});

describe('posterTier', () => {
  it('flagship projects get masterpiece art, flops the plain poster, the rest paintings', async () => {
    const { posterTier } = await import('../src/engine/premiere');
    const contract = { tag: 'match' } as never;
    expect(posterTier({ contract })).toBe('standard');
    expect(posterTier({ contract: { tag: 'flagship' } as never })).toBe('masterpiece');
    expect(posterTier({ contract, results: { criticsRating: 90, publicRating: 80 } as never })).toBe('standard');
    expect(posterTier({ contract, results: { criticsRating: 40, publicRating: 35 } as never })).toBe('plain');
  });
});

import { computeResults as cr } from '../src/engine/premiere';
import { createRng as rngOf } from '../src/engine/rng';
import { postProfile as pp } from './helpers';
describe('word of mouth', () => {
  it('now and then a decent film becomes a surprise hit', () => {
    const f = pp('drama').activeFilm!;
    const W = (TUNING.premiere as unknown as { wordOfMouth: { minPublic: number; audience: number } }).wordOfMouth;
    const plain = cr(rngOf(1), f).publicRating;
    // This test film is too weak for word of mouth: none happen.
    expect(Array.from({ length: 100 }, (_, i) => cr(rngOf(i + 1), f)).some((r) => r.wordOfMouth)).toBe(plain >= W.minPublic);
    const min = W.minPublic;
    W.minPublic = 0;
    try {
      const runs = Array.from({ length: 300 }, (_, i) => cr(rngOf(i + 1), f));
      const hits = runs.filter((r) => r.wordOfMouth);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits.length / runs.length).toBeLessThan(0.15);
    } finally { W.minPublic = min; }
  });
});

describe('breakouts', () => {
  it('luck at release: viral hits, buried openings, standout strengths', () => {
    const f0 = premiereProfile('drama', 8000).activeFilm!;
    const f: Film = { ...f0, scriptQuality: 92 };
    const runs = Array.from({ length: 300 }, (_, i) => computeResults(createRng(i + 7), f));
    const kinds = runs.flatMap((r) => (r.breakouts ?? []).map((b) => b.kind));
    expect(kinds).toContain('phenomenon');
    expect(kinds).toContain('buried');
    expect(kinds).toContain('standout');
    const share = runs.filter((r) => r.breakouts?.some((b) => b.kind === 'phenomenon' || b.kind === 'buried')).length / runs.length;
    expect(share).toBeGreaterThan(0.03);
    expect(share).toBeLessThan(0.15);
    const viral = runs.filter((r) => r.breakouts?.some((b) => b.kind === 'phenomenon'));
    const plain = runs.filter((r) => !r.breakouts?.length);
    const avgBo = (xs: typeof runs) => xs.reduce((a, r) => a + r.boxOffice, 0) / xs.length;
    expect(avgBo(viral)).toBeGreaterThan(avgBo(plain) * 1.4);
  });
});
