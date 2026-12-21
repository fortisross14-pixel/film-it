import { generateBoard } from '../src/engine/contracts';
import { createRng } from '../src/engine/rng';
import { TUNING } from '../src/engine/tuning';

const F = TUNING.flagship;
const board = (films: number, confidence: number, lastFlagship = false, seed = 1) =>
  generateBoard(createRng(seed), { level: 4, films, confidence, lastFlagship, mastery: { horror: 60 }, pastCareers: TUNING.flagship.minPastCareers });

describe('flagship projects', () => {
  it('appear once a director has a record and the studios trust them', () => {
    expect(board(F.minFilms - 1, 95).some((c) => c.tag === 'flagship')).toBe(false);
    expect(board(F.minFilms, F.minConfidence - 1).some((c) => c.tag === 'flagship')).toBe(false);
    expect(board(F.minFilms, F.minConfidence).some((c) => c.tag === 'flagship')).toBe(true);
    // Not before the studio has some history (finished careers).
    expect(generateBoard(createRng(1), { level: 4, films: F.minFilms, confidence: 100, pastCareers: F.minPastCareers - 1 }).some((c) => c.tag === 'flagship')).toBe(false);
  });
  it('do not come twice in a row', () => {
    expect(board(6, 95, true).some((c) => c.tag === 'flagship')).toBe(false);
  });
  it('carry an ambition with a big bonus, in the best genre, a level up', () => {
    const goals = new Set<string>();
    for (let s = 1; s <= 40; s++) {
      const f = board(6, 95, false, s).find((c) => c.tag === 'flagship')!;
      goals.add(f.flagship!);
      expect(f.genre).toBe('horror');
      expect(f.level).toBe(5);
      expect(f.bonusGoals[0].points).toBeGreaterThanOrEqual(8);
      expect(f.pitch?.why).toBeTruthy();
    }
    expect(goals.size).toBe(4);
  });
});

describe('studio expectations', () => {
  it('box-office targets rise for a director who keeps beating them', () => {
    const t = (rep?: number) => generateBoard(createRng(7), { level: 3, commercialRep: rep }).filter((c) => !c.locked).map((c) => c.boxOfficeTarget);
    const base = t(undefined);
    expect(t(60)).toEqual(base);
    t(100).forEach((x, i) => expect(x).toBeGreaterThan(base[i]));
  });
});
