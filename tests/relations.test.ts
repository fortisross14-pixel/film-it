import { loyaltyMult, returningBond, updateActorCareers, workedWith } from '../src/engine/franchise';
import { TUNING } from '../src/engine/tuning';
import type { Actor, Film } from '../src/engine/types';

const actor = { id: 'a1', name: 'Ana', starPower: 50, acting: 60 } as Actor;
const film = (grade: string) => ({
  careerId: 'c1', directorId: 'starterA', grade, title: 'T', results: { wins: [] },
  roles: [{ id: 'r1', billing: 'lead', type: 'main', actor }], scenes: [],
}) as unknown as Film;

describe('actor relationships', () => {
  it('actors remember films with a career, and good ones count extra', () => {
    let pool = updateActorCareers([actor], film('A'));
    pool = updateActorCareers(pool, film('D'));
    expect(workedWith(pool[0], 'c1')).toEqual({ films: 2, good: 1 });
    expect(workedWith(pool[0], 'other')).toEqual({ films: 0, good: 0 });
  });

  it('working together again lowers the fee, capped', () => {
    const A = TUNING.actorCareers;
    const once = { ...actor, worked: { c1: { films: 1, good: 1 } } };
    expect(loyaltyMult(once, 'x', 'c1')).toBeCloseTo(1 - A.relationPerFilm - A.relationGoodExtra);
    const many = { ...actor, worked: { c1: { films: 9, good: 9 } } };
    expect(loyaltyMult(many, 'x', 'c1')).toBeCloseTo(1 - A.relationMax);
    expect(loyaltyMult(many, 'x', 'c2')).toBe(1);
  });

  it('returning actors start shooting with some bond', () => {
    const back = { ...actor, worked: { c1: { films: 1, good: 0 } } };
    expect(returningBond({ ...film('C'), roles: [{ id: 'r1', actor: back }, { id: 'r2', actor }] } as unknown as Film)).toBe(TUNING.actorCareers.relationBond);
  });
});
