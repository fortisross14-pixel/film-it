// Painted poster backgrounds, dropped in as src/assets/posters/<genre>/<anything>.webp (or .png/.jpg).
// Vite bundles whatever is there; a film picks one by its poster seed, and "regenerate" in the
// poster studio rolls another. Genres without images keep the drawn (SVG) posters.
import type { GenreId } from '../engine/types';

const files = import.meta.glob('../assets/posters/*/*.{webp,png,jpg,jpeg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

const byGenre: Partial<Record<GenreId, string[]>> = {};
for (const [path, url] of Object.entries(files).sort(([a], [b]) => a.localeCompare(b))) {
  const genre = path.split('/').at(-2) as GenreId;
  (byGenre[genre] ??= []).push(url);
}

/** A painted background for this genre and seed, if any exist. */
export function posterArt(genre: GenreId, seed: number): string | undefined {
  const list = byGenre[genre];
  return list?.length ? list[seed % list.length] : undefined;
}
export const posterArtCount = (genre: GenreId) => byGenre[genre]?.length ?? 0;
