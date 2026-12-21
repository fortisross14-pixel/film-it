import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContractPoster, FilmPoster } from '../src/ui/components/Poster';
import { playCareer } from './sim/bots';
import { newProfile, startFilm } from '../src/engine/profile';
import { startCareer } from '../src/engine/career';
import { franchiseOf } from '../src/engine/franchise';
import type { Contract, Film } from '../src/engine/types';

/** The poster's picture and lettering, without per-instance ids, the cast's names or the credits. */
const look = (html: string) => {
  const s = html.replace(/_r_\w+_|:r\w+:|g[rR]\w+?(?=[")\w])/g, '');
  return { images: s.match(/<image[^>]*>/g), title: s.match(/<text[^>]*font-size[^>]*>/g)?.map((t) => t.match(/font-family="[^"]*"/)?.[0])[0] };
};
const card = (c: Contract) => look(renderToStaticMarkup(createElement(ContractPoster, { contract: c, title: c.title ?? 'X', width: 200 })));
const poster = (f: Film) => look(renderToStaticMarkup(createElement(FilmPoster, { film: f, width: 200 })));

const careerOf = (seed: number) => {
  const p = newProfile('Test', seed);
  const r = startCareer(p, 'starterA');
  if (!r.ok) throw new Error(r.reason);
  return r.profile;
};

describe('the poster is the same from contract to premiere', () => {
  it('a film keeps the painting and treatment of its contract card', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const p = careerOf(seed);
      const c = p.contractBoard.find((x) => !x.locked)!;
      const r = startFilm(p, c.id);
      if (!r.ok) throw new Error(r.reason);
      const f = r.profile.activeFilm!;
      expect(card(c).images).not.toBeNull();
      expect(poster(f)).toEqual(card(c));
      const good = { ...f, results: { criticsRating: 80, publicRating: 80 } } as Film;
      expect(poster(good).images).toEqual(card(c).images);
      seen.add(JSON.stringify(card(c).images));
    }
    expect(seen.size).toBeGreaterThan(4);
  });
  it('a masterpiece keeps its painting, and its franchise starts from the same one', () => {
    const { profile } = playCareer(7919, 'careful', 1, 'starterA');
    const f = profile.filmography[0].film;
    const won = { ...f, grade: 'A', gradeScore: 95, results: { ...f.results!, criticsRating: 96, publicRating: 95 } } as Film;
    const ref = franchiseOf(won);
    expect(ref).toBeDefined();
    expect(poster(won).images).toEqual(poster({ ...won, results: { ...won.results!, criticsRating: 70, publicRating: 70 } }).images);
    expect(ref!.artSeed).toBe(f.posterKey);
  });
});
