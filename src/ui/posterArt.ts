// Painted poster backgrounds, dropped in as src/assets/posters/<genre>/<anything>.webp (or .png/.jpg),
// and the classics' masterpiece paintings as src/assets/posters/<genre>/masterpiece/<classicId>.webp.
// Vite bundles whatever is there; a film picks a painting by its poster seed (a franchise keeps its
// first film's seed, so every installment shares a look). Tiers (engine posterTier): a flop keeps
// the plain drawn poster, a classic shows its own masterpiece painting, the rest a genre painting.
import type { GenreId } from '../engine/types';
import type { PosterTier } from '../engine/premiere';

const glob = import.meta.glob('../assets/posters/**/*.{webp,png,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const painted: Partial<Record<GenreId, string[]>> = {};
const classics: Record<string, string> = {};
for (const [path, url] of Object.entries(glob).sort(([a], [b]) => a.localeCompare(b))) {
  const parts = path.split('/');
  const i = parts.indexOf('posters');
  const genre = parts[i + 1] as GenreId;
  if (parts[i + 2] === 'masterpiece') classics[parts[i + 3].replace(/\.\w+$/, '')] = url;
  else (painted[genre] ??= []).push(url);
}

/** The background for this genre, seed and tier (and classic), or undefined for the drawn poster. */
export function posterArt(genre: GenreId, seed: number, tier: PosterTier = 'standard', classicId?: string): string | undefined {
  if (tier === 'plain') return undefined;
  if (classicId && classics[classicId]) return classics[classicId];
  const list = painted[genre];
  return list?.length ? list[seed % list.length] : undefined;
}
export const posterArtCount = (genre: GenreId) => painted[genre]?.length ?? 0;
export const classicArt = (classicId: string) => classics[classicId];
