// Painted poster backgrounds, dropped in as src/assets/posters/<genre>/<anything>.webp (or .png/.jpg),
// and masterpiece paintings in src/assets/posters/<genre>/masterpiece/. Vite bundles whatever is
// there; a film picks one by its poster seed, and "regenerate" in the poster studio rolls another.
// Three tiers (engine posterTier): a flop keeps the plain drawn poster, most films get a painting,
// a masterpiece gets one of its genre's masterpiece paintings. Genres without images stay drawn.
import type { GenreId } from '../engine/types';
import type { PosterTier } from '../engine/premiere';

const glob = import.meta.glob('../assets/posters/**/*.{webp,png,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const painted: Partial<Record<GenreId, string[]>> = {};
const masterpieces: Partial<Record<GenreId, string[]>> = {};
for (const [path, url] of Object.entries(glob).sort(([a], [b]) => a.localeCompare(b))) {
  const parts = path.split('/');
  const i = parts.indexOf('posters');
  const genre = parts[i + 1] as GenreId;
  const into = parts[i + 2] === 'masterpiece' ? masterpieces : painted;
  (into[genre] ??= []).push(url);
}

/** The background for this genre, seed and tier, or undefined for the drawn poster. */
export function posterArt(genre: GenreId, seed: number, tier: PosterTier = 'standard'): string | undefined {
  if (tier === 'plain') return undefined;
  const list = (tier === 'masterpiece' && masterpieces[genre]?.length ? masterpieces[genre] : painted[genre]);
  return list?.length ? list[seed % list.length] : undefined;
}
export const posterArtCount = (genre: GenreId) => painted[genre]?.length ?? 0;
export const masterpieceCount = (genre: GenreId) => masterpieces[genre]?.length ?? 0;
