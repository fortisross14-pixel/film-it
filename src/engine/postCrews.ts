// Who does the music and the effects: the studio's pick (free) or a crew you hire, and the
// direction you give them. Studio upgrades decide which crews will work with you.

import type { Film, FxApproach, MusicStyle } from './types';
import { TUNING } from './tuning';
import { createRng } from './rng';
import { gear } from './data/upgrades';
import { COMPOSERS, FX_HOUSES, composerById, houseById, type CrewDef } from './data/postCrew';

const W = () => TUNING.postwork;
export type CrewKind = 'composer' | 'house';
type Any = CrewDef<string>;

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 0 = anyone can hire them, 1 and 2 need the studio's upgrades. */
export const crewTier = (c: Pick<Any, 'quality'>): 0 | 1 | 2 => (c.quality < W().tierAt[0] ? 0 : c.quality < W().tierAt[1] ? 1 : 2);
export const musicTierOf = (c: Pick<Any, 'quality'>) => (['library', 'composer', 'star'] as const)[crewTier(c)];
export const polishTierOf = (c: Pick<Any, 'quality'>) => (['basic', 'pro', 'premium'] as const)[crewTier(c)];

const all = (kind: CrewKind): Any[] => (kind === 'composer' ? COMPOSERS : FX_HOUSES);
export function crewAvailable(film: Pick<Film, 'upgrades'>, kind: CrewKind, c: Pick<Any, 'quality'>): boolean {
  const g = gear(film.upgrades);
  return kind === 'composer' ? g.music.includes(musicTierOf(c)) : g.polish.includes(polishTierOf(c));
}

/** The crew the studio assigns (by career level, with a little luck, within the studio's upgrades). */
export function studioCrew(film: Pick<Film, 'id' | 'contract' | 'upgrades'>, kind: CrewKind): Any {
  const lv = Math.max(1, Math.min(10, film.contract.level ?? 1));
  const target = W().studioQuality[lv - 1];
  const rng = createRng(hash(`${kind}|${film.id}`));
  return all(kind).filter((c) => crewAvailable(film, kind, c))
    .map((c) => ({ c, d: Math.abs(c.quality - target) + rng.int(0, W().studioJitter) }))
    .sort((a, b) => a.d - b.d)[0].c;
}

export const composerOf = (film: Film) => composerById(film.postwork?.composerId) ?? (studioCrew(film, 'composer') as CrewDef<MusicStyle>);
export const houseOf = (film: Film) => houseById(film.postwork?.houseId) ?? (studioCrew(film, 'house') as CrewDef<FxApproach>);

/** Crews you could hire (best first); those you worked with always show if they are available. */
export function hireableCrews(film: Film, kind: CrewKind, workedWith: string[] = []): Any[] {
  const studio = studioCrew(film, kind);
  const open = all(kind).filter((c) => c.id !== studio.id && crewAvailable(film, kind, c)).sort((a, b) => b.quality - a.quality);
  const shown = open.filter((c) => c.quality <= studio.quality + W().hireReach).slice(0, W().hireShown);
  return [...open.filter((c) => workedWith.includes(c.id) && !shown.includes(c)), ...shown];
}

/** Signing fee, $K: more for better crews, less if you worked together this career. */
export function crewFee(film: Pick<Film, 'contract'>, kind: CrewKind, c: Pick<Any, 'quality'>, known = false): number {
  const share = kind === 'composer' ? W().composerFee : W().houseFee;
  return Math.round((film.contract.budget * share * (c.quality / 100) ** 2 * (known ? 1 - W().workedDiscount : 1)) / 5) * 5;
}

const affinity = (c: Any, s: string) => {
  const A = W().affinity;
  return c.best[0] === s ? A.first : c.best[1] === s ? A.second : c.weak === s ? A.weak : A.other;
};
const ceiling = (c: Any, fit: number, s: string) => {
  const K = W().ceiling;
  return Math.round(K.base + c.quality * K.quality + fit * K.fit + affinity(c, s) * K.affinity);
};

export const musicFit = (film: Pick<Film, 'contract'>, s: MusicStyle) => W().musicFit[s][film.contract.genre];
export const fxFit = (film: Pick<Film, 'contract'>, a: FxApproach) => W().fxFit[a][film.contract.genre];
/** The best the score / the effects can get (0–100) with this crew and direction. */
export const musicCeiling = (film: Film, s = film.postwork?.musicStyle ?? composerOf(film).best[0], c = composerOf(film)) => ceiling(c, musicFit(film, s), s);
export const fxCeiling = (film: Film, a = film.postwork?.fxApproach ?? houseOf(film).best[0], c = houseOf(film)) => ceiling(c, fxFit(film, a), a);
export const soundTier = (film: Pick<Film, 'upgrades'>) => {
  const g = gear(film.upgrades).polish;
  return g.includes('premium') ? 'premium' : g.includes('pro') ? 'pro' : 'basic';
};
export const soundCeiling = (film: Pick<Film, 'upgrades'>) => W().soundCeiling[soundTier(film)];
