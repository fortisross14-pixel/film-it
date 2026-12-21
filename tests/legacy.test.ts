// Lasting franchises: classics and masterpieces the studio keeps, and their sequels in later careers.
import { postProfile } from './helpers';
import type { Film, Franchise, Profile } from '../src/engine/types';
import { franchiseEffect, isMasterpiece, recordFranchise } from '../src/engine/franchise';
import { computeResults } from '../src/engine/premiere';
import { franchiseSequel, generateBoard, legacyOffer } from '../src/engine/contracts';
import { refreshBoard, startFilm } from '../src/engine/profile';
import { createRng } from '../src/engine/rng';
import { retitleFilm, titleSuffix } from '../src/engine/script';
import { validateProfile } from '../src/engine/save';
import { TUNING } from '../src/engine/tuning';
import { CLASSICS } from '../src/engine/data/classics';

const M = TUNING.legacy.masterpiece;
const delivered = (over: Partial<Film['results']> = {}, grade: Film['grade'] = 'A'): Film => {
  const f = postProfile('action').activeFilm!;
  return { ...f, careerId: 'car1', grade, results: { ...computeResults(createRng(1), f), boxOffice: f.contract.boxOfficeTarget, wins: [], criticsRating: 60, publicRating: 60, ...over } };
};

describe('masterpieces', () => {
  it('need a B or better plus one standout', () => {
    expect(isMasterpiece(delivered())).toBe(false);
    expect(isMasterpiece(delivered({ criticsRating: M.criticsAt, publicRating: M.audienceAt }))).toBe(true);
    expect(isMasterpiece(delivered({ wins: ['Best Picture', 'Best Director', 'Best Editing'] }))).toBe(true);
    const f = delivered();
    const hit = { ...f, results: { ...f.results!, boxOffice: f.contract.boxOfficeTarget * M.boxOfficeRatio * 1.3 } };
    expect(isMasterpiece(hit)).toBe(false); // a runaway hit needs some critical respect
    expect(isMasterpiece({ ...hit, results: { ...hit.results, criticsRating: M.cultCritics } })).toBe(true);
    // Sequels need more acclaim and can't get there on box office.
    const seq = { franchise: { id: 'fr:x', name: 'X', number: 2 } };
    expect(isMasterpiece({ ...hit, ...seq, results: { ...hit.results, criticsRating: M.cultCritics } })).toBe(false);
    expect(isMasterpiece({ ...delivered({ criticsRating: M.criticsAt, publicRating: M.audienceAt }), ...seq })).toBe(false);
    expect(isMasterpiece({ ...delivered({ criticsRating: M.criticsAt + M.seriesExtra, publicRating: M.audienceAt + M.seriesExtra }), ...seq })).toBe(true);
    expect(isMasterpiece(delivered({ criticsRating: 95, publicRating: 95 }, 'C'))).toBe(false);
  });

  it('start a franchise the studio keeps, and its sequels are added to it', () => {
    const first = delivered({ criticsRating: 90, publicRating: 90 });
    const list = recordFranchise([], first);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: first.title, origin: 'masterpiece', genre: 'action' });
    expect(recordFranchise(list, first)).toHaveLength(1);
    expect(recordFranchise([], delivered())).toHaveLength(0);
    const second: Film = { ...delivered(), id: 'film-2', title: `${first.title} 2`, franchise: { id: list[0].id, name: list[0].name, number: 2, legacy: true } };
    const after = recordFranchise(list, second);
    expect(after[0].films.map((f) => f.number)).toEqual([1, 2]);
  });
});

const franchise = (): Franchise => recordFranchise([], delivered({ criticsRating: 90, publicRating: 90 }))[0];

describe('legacy sequels', () => {
  it('carry the series name, number, look and hype', () => {
    const fr = franchise();
    const c = franchiseSequel(createRng(2), fr, 3);
    expect(c.title).toBe(`${fr.name} 2`);
    expect(c.franchiseRef).toMatchObject({ id: fr.id, number: 2, legacy: true, artSeed: fr.artSeed });
    expect(c.studio.id).toBe(fr.studio.id);
    expect(c.boxOfficeTarget).toBeGreaterThanOrEqual(fr.baseTarget);
    const film = { franchise: { ...c.franchiseRef! } } as Film;
    const plain = { franchise: { name: fr.name, number: 2 } } as Film;
    expect(franchiseEffect(film).buzz).toBeGreaterThan(franchiseEffect(plain).buzz);
    expect(franchiseEffect(film).opening).toBeGreaterThan(franchiseEffect(plain).opening);
  });

  it('come back on later boards, in any career, but not twice at once', () => {
    const fr = franchise();
    let seen = 0;
    for (let s = 1; s <= 40; s++) if (legacyOffer(createRng(s), [fr], 2, [])) seen++;
    expect(seen).toBeGreaterThan(4);
    expect(seen).toBeLessThan(30);
    for (let s = 1; s <= 20; s++) expect(legacyOffer(createRng(s), [fr], 2, [fr.id])).toBeUndefined();
  });

  it('starting one makes a franchise film that keeps the series name in its title', () => {
    const base = postProfile('action');
    const fr = franchise();
    const c = franchiseSequel(createRng(4), fr, base.career!.level);
    const p: Profile = { ...base, activeFilm: undefined, contractBoard: [c] };
    const r = startFilm(p, c.id);
    if (!r.ok) throw new Error(r.reason);
    const film = r.profile.activeFilm!;
    expect(film.franchise).toMatchObject({ id: fr.id, number: 2 });
    const t = retitleFilm(film, ': Revenge');
    expect(t.ok && t.film.title).toBe(`${fr.name}: Revenge`);
    const u = retitleFilm(film, 'Forever');
    expect(u.ok && u.film.title).toBe(`${fr.name} Forever`);
    expect(u.ok && titleSuffix(u.film)).toBe('Forever');
    const v = retitleFilm(film, '');
    expect(v.ok && v.film.title).toBe(`${fr.name} 2`);
  });

  it('refreshBoard can offer a franchise from an earlier career', () => {
    const base = postProfile('action');
    const fr = franchise();
    let found = false;
    for (let s = 1; s <= 30 && !found; s++) {
      const p: Profile = { ...base, seed: s, activeFilm: undefined, franchises: [fr], career: { ...base.career!, films: 2 } };
      found = refreshBoard(p).contractBoard.some((c) => c.franchiseRef?.id === fr.id);
    }
    expect(found).toBe(true);
  });

  it('survive a save round trip; broken ones are dropped', () => {
    const p = { ...postProfile('action'), franchises: [franchise(), { id: 'x' } as unknown as Franchise] };
    const v = validateProfile(JSON.parse(JSON.stringify(p)));
    expect(v?.franchises).toHaveLength(1);
  });
});

describe('classic flagships', () => {
  const flagship = (seed: number, franchises?: Franchise[]) =>
    generateBoard(createRng(seed), { level: 4, films: 6, confidence: 95, mastery: { horror: 60 }, franchises, pastCareers: TUNING.flagship.minPastCareers }).find((c) => c.tag === 'flagship')!;

  it('are classic properties of the genre, with their own art', () => {
    const f = flagship(1);
    const k = CLASSICS.find((x) => x.id === f.franchiseRef?.classicId)!;
    expect(k.genre).toBe('horror');
    expect(f.title).toBe(k.name);
    expect(f.franchiseRef?.number).toBe(1);
  });

  it('continue a classic the studio already made', () => {
    const made = (id: string): Franchise => ({ ...franchise(), id: `classic:${id}`, origin: 'classic', classicId: id, genre: 'horror', name: CLASSICS.find((x) => x.id === id)!.name });
    const all = CLASSICS.filter((k) => k.genre === 'horror').map((k) => made(k.id));
    const f = flagship(2, all);
    expect(f.franchiseRef?.number).toBe(2);
    expect(f.title).toMatch(/ 2$/);
  });
});

describe('film titles', () => {
  it('can be renamed freely when not part of a series', () => {
    const f = delivered();
    const r = retitleFilm({ ...f, franchise: undefined }, '  Night   Shift ');
    expect(r.ok && r.film.title).toBe('Night Shift');
    expect(retitleFilm({ ...f, franchise: undefined }, ' ').ok).toBe(false);
  });
});

import { posterScale } from '../src/engine/franchise';
describe('poster art by production size', () => {
  it('small, mid-size and big budgets use their own poster sets', () => {
    expect(posterScale(3_000)).toBe('low');
    expect(posterScale(10_000)).toBe('mid');
    expect(posterScale(25_000)).toBe('mid');
    expect(posterScale(60_000)).toBe('high');
  });
});

const ART = new Set(Object.keys(import.meta.glob('../src/assets/posters/*/masterpiece/*.webp')).map((f) => f.replace('../', '')));
const existsSync = (f: string) => ART.has(f);
import { classicsFor } from '../src/engine/data/classics';
describe('classic posters', () => {
  it('every classic offered has its painting; ones waiting for art are not offered', () => {
    for (const k of CLASSICS) {
      const art = existsSync(`src/assets/posters/${k.genre}/masterpiece/${k.id}.webp`);
      expect(art, k.id).toBe(!k.pending);
      expect(classicsFor(k.genre).includes(k)).toBe(!k.pending);
    }
  });
});
