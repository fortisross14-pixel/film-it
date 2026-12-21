// Balance guard: the game should progress across careers, with a little luck along the way.
// Bots play several careers on one studio (shopping in between). Seeded, so results are stable;
// if a tuning change breaks one of these, look at `SIM=1 npx vitest run tests/progression.sim.test.ts`.
import { playCareer, playStudio, type Bot, type FilmLog } from './sim/bots';
import { TUNING } from '../src/engine/tuning';

const SEEDS = [1, 2, 3, 4].map((s) => s * 104729);
const CAREERS = 10;
const run = (bot: Bot) => SEEDS.map((s) => playStudio(s, bot, CAREERS, 10).byCareer);
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const flat = (studios: FilmLog[][][], from: number, to: number) => studios.flatMap((s) => s.slice(from - 1, to).flat());

describe('career progression balance', () => {
  const careful = run('careful');
  const average = run('average');

  it('masterpieces are almost impossible in a first career', () => {
    expect(flat(careful, 1, 1).filter((l) => l.masterpiece).length).toBeLessThanOrEqual(1);
    expect(flat(average, 1, 3).filter((l) => l.masterpiece).length).toBe(0);
  });

  it('a strong director finds a first masterpiece after a few careers, then more of them', () => {
    const first = careful.map((s) => s.findIndex((logs) => logs.some((l) => l.masterpiece)) + 1);
    expect(first.filter((k) => k >= 2 && k <= 7).length, `first masterpiece careers ${first}`).toBeGreaterThanOrEqual(2);
    const late = flat(careful, 6, CAREERS);
    const rate = late.filter((l) => l.masterpiece).length / late.length;
    expect(rate, 'late masterpiece rate').toBeGreaterThan(0.02);
    expect(rate, 'late masterpiece rate').toBeLessThan(0.15);
  });

  it('masterpieces stay rare for average play', () => {
    const all = flat(average, 1, CAREERS);
    expect(all.filter((l) => l.masterpiece).length / all.length).toBeLessThan(0.03);
  });

  it('no runaway chains: never more than a few masterpieces in one career', () => {
    for (const s of careful) for (const logs of s) expect(logs.filter((l) => l.masterpiece).length).toBeLessThanOrEqual(5);
  });

  it(`flagship projects open only after ${TUNING.flagship.minPastCareers} careers`, () => {
    for (const s of [...careful, ...average]) {
      expect(s.slice(0, TUNING.flagship.minPastCareers).flat().some((l) => l.flagship)).toBe(false);
    }
    expect(flat(careful, 3, CAREERS).some((l) => l.flagship)).toBe(true);
  });

  it('films get better as the studio grows', () => {
    for (const s of [careful, average]) {
      const early = avg(flat(s, 1, 2).map((l) => l.score));
      const late = avg(flat(s, 7, CAREERS).map((l) => l.score));
      expect(late - early, `early ${early.toFixed(1)} late ${late.toFixed(1)}`).toBeGreaterThan(5);
    }
  });

  it('a first career is fair: mostly B/C, few flops, rare A', () => {
    const first = flat(average, 1, 1);
    expect(first.filter((l) => l.grade === 'D' || l.grade === 'F').length / first.length).toBeLessThan(0.15);
    expect(first.filter((l) => l.grade === 'A').length / first.length).toBeLessThan(0.1);
    // 20 studios: a rate this small needs more than a few careers to measure.
    const firstCareful = Array.from({ length: 20 }, (_, i) => playCareer((i + 1) * 7919, 'careful', 10, i % 2 ? 'starterB' : 'starterA').logs).flat();
    expect(firstCareful.filter((l) => l.grade === 'A').length / firstCareful.length).toBeLessThan(0.15);
  });

  it('there are nice surprises: word-of-mouth hits happen, early too', () => {
    const all = [...flat(careful, 1, CAREERS), ...flat(average, 1, CAREERS)];
    const rate = all.filter((l) => l.surprise).length / all.length;
    expect(rate).toBeGreaterThan(0.01);
    expect(rate).toBeLessThan(0.1);
    expect([...flat(careful, 1, 3), ...flat(average, 1, 3)].some((l) => l.surprise)).toBe(true);
  });

  it('box office does not become a formality: targets keep up with hit-makers', () => {
    const late = flat(careful, 6, CAREERS).map((l) => l.boRatio).sort((a, b) => a - b);
    expect(late[Math.floor(late.length / 2)]).toBeLessThan(2.6);
    const lateAvg = flat(average, 6, CAREERS).map((l) => l.boRatio).sort((a, b) => a - b);
    expect(lateAvg[Math.floor(lateAvg.length * 0.1)]).toBeLessThan(1.2);
  });
}, );
