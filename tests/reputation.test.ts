import { generateBoard, generateContract } from '../src/engine/contracts';
import { createRng } from '../src/engine/rng';
import { TUNING } from '../src/engine/tuning';
import { CONTRACT_KINDS } from '../src/engine/data/kinds';
import { activePerks, masteryBonus, masteryTier, setActiveTitles, topGenres } from '../src/engine/reputation';
import { softCeiling } from '../src/engine/ceilings';
import { playCareer } from './sim/bots';
import type { Career } from '../src/engine/types';

describe('career story', () => {
  it('a career builds genre mastery, reputations and keeps them on the career', () => {
    const { profile } = playCareer(4242, 'careful', 6, 'starterA');
    const c = (profile.career ?? profile.careers[0]) as Career;
    const top = topGenres(c);
    expect(top.length).toBeGreaterThan(0);
    expect(top[0].v).toBeGreaterThan(0);
    expect(top[0].v).toBeLessThanOrEqual(100);
    expect(c.rep).toBeDefined();
    for (const v of Object.values(c.rep!)) expect(v).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it('mastery gives a small, capped quality bonus and a named tier', () => {
    const c = { mastery: { drama: 100, horror: 45 } } as unknown as Career;
    expect(masteryBonus(c, 'drama')).toBe(TUNING.mastery.bonusAt100);
    expect(masteryBonus(c, 'action')).toBe(0);
    expect(masteryTier(45)).toBe('Specialist');
    expect(masteryTier(5)).toBe('Newcomer');
  });

  it('at most two titles are active', () => {
    const c = { id: 'c', titles: ['auteur', 'comeback', 'boxOfficeKing'], activeTitles: undefined } as unknown as Career;
    expect(activePerks(c)).toEqual(['auteur', 'comeback']);
    const p = setActiveTitles({ career: c } as never, ['boxOfficeKing', 'nope', 'auteur', 'comeback']);
    expect(p.career!.activeTitles).toEqual(['boxOfficeKing', 'auteur']);
  });
});

describe('contract identity', () => {
  it('every brief has a kind and a pitch', () => {
    const rng = createRng(11);
    for (let i = 0; i < 60; i++) {
      const c = generateContract(rng, 1 + (i % 10));
      expect(CONTRACT_KINDS.some((k) => k.id === c.kind)).toBe(true);
      expect(c.pitch?.why.length).toBeGreaterThan(10);
      expect(c.pitch?.why).not.toMatch(/\{/);
    }
  });

  it('box-office targets follow the genre market: a drama is held to less than an action film', () => {
    const a = generateContract(createRng(5), 4, { genre: 'action', archetype: 'crowd', kind: 'original' });
    const d = generateContract(createRng(5), 4, { genre: 'drama', archetype: 'crowd', kind: 'original' });
    expect(d.boxOfficeTarget / d.budget).toBeLessThan(a.boxOfficeTarget / a.budget);
  });

  it('a specialist gets a tailored brief, a master a landmark one', () => {
    const base = generateBoard(createRng(3), { level: 3 });
    expect(base.some((c) => c.tag === 'tailored' || c.tag === 'landmark')).toBe(false);
    const tailored = generateBoard(createRng(3), { level: 3, mastery: { horror: 45 } });
    const t = tailored.find((c) => c.tag === 'tailored')!;
    expect(t.genre).toBe('horror');
    expect(t.pitch?.you).toMatch(/specialist/);
    const landmark = generateBoard(createRng(3), { level: 3, mastery: { horror: 80 } });
    const l = landmark.find((c) => c.tag === 'landmark')!;
    expect(l.genre).toBe('horror');
    expect(l.level).toBe(4);
  });

  it('Box Office King raises budgets', () => {
    const a = generateBoard(createRng(9), { level: 5 });
    const b = generateBoard(createRng(9), { level: 5, perks: ['boxOfficeKing'] });
    expect(b[0].budget).toBeGreaterThan(a[0].budget);
  });
});

describe('gear ceilings', () => {
  it('modest gear limits quality less than before, top gear still helps', () => {
    expect(softCeiling(72)).toBeGreaterThan(72);
    expect(softCeiling(100)).toBe(100);
    expect(softCeiling(72)).toBeLessThan(softCeiling(90));
  });
});
