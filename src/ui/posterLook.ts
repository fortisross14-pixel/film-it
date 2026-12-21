// How a painted poster is treated so the same painting never looks the same twice: colour tone,
// framing (zoom, inset with a matte, arch window, colour band), an overlay effect, a mirror flip,
// and the title's colour, place, spacing and size.
//
// A franchise steps every axis on each installment with steps coprime to the axis length, so two
// films of a series in a row never share tone, framing or overlay, and a full repeat needs 200+
// installments (tone 7, framing 6, overlay 5: 210 combinations). A classic's first film shows its painting as painted.

export type Tone = 'color' | 'mono' | 'sepia' | 'cool' | 'warm' | 'contrast' | 'faded';
export type Framing = 'full' | 'zoom' | 'zoomShift' | 'inset' | 'arch' | 'band';
export type Overlay = 'none' | 'clouds' | 'vignette' | 'leak' | 'halftone';

export interface PosterLook {
  tone: Tone;
  framing: Framing;
  overlay: Overlay;
  flip: boolean;
  titleTop: boolean;
  titleColor: string;
  /** Film grain on top (old-print tones). */
  grain: boolean;
  /** Matte / band colour for inset, arch and band framings, and the title colour on it. */
  matte: string;
  matteInk: string;
  spacing: number;
  /** Title size factor. */
  scale: number;
  zoom: number;
  /** Zoom focus, 0–1 across and down. */
  fx: number;
  fy: number;
  seed: number;
}

const TONES: Tone[] = ['color', 'mono', 'sepia', 'cool', 'warm', 'contrast', 'faded'];
const FRAMINGS: Framing[] = ['full', 'zoom', 'inset', 'zoomShift', 'arch', 'band'];
const OVERLAYS: Overlay[] = ['none', 'clouds', 'vignette', 'leak', 'halftone'];
const INKS = ['#f6ecd8', '#f2c14e', '#ffffff', '#ff5a4a', '#9fd3ff', '#ffd9a8'];
const MATTES: [string, string][] = [['#efe6d2', '#2a1d14'], ['#151515', '#f2c14e'], ['#7a1f1a', '#f6ecd8'], ['#1d2b3a', '#f6ecd8'], ['#e9d8b4', '#5a1d16']];

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The look for a poster: `key` is the franchise's art seed (or the film's own id), `k` the
 * installment (0 for the first film). `pure` keeps the painting untouched (a classic's first film).
 */
export function posterLook(key: string, k = 0, pure = false): PosterLook {
  const h = hash(key);
  const at = <T,>(list: T[], base: number, step: number) => list[(((base + step * k) % list.length) + list.length) % list.length];
  const tone = pure ? 'color' : at(TONES, h % 7, 3);
  const framing = pure ? 'full' : at(FRAMINGS, (h >>> 3) % 6, 1);
  const overlay = pure ? 'none' : at(OVERLAYS, (h >>> 6) % 5, 2);
  const [matte, matteInk] = at(MATTES, (h >>> 9) % 5, 2);
  const onMatte = framing === 'inset' || framing === 'arch' || framing === 'band';
  let titleColor = at(INKS, (h >>> 12) % 6, 1);
  if (tone === 'mono' && (titleColor === '#9fd3ff' || titleColor === '#ffd9a8')) titleColor = '#ff5a4a';
  return {
    tone, framing, overlay,
    grain: !pure && (tone === 'sepia' || tone === 'faded' || tone === 'mono'),
    flip: !pure && ((h >>> 15) + k) % 2 === 1,
    titleTop: !onMatte && !pure && ((h >>> 16) + k) % 3 === 0,
    titleColor: onMatte ? matteInk : titleColor,
    matte, matteInk,
    spacing: [1.5, 0.5, 3.5, 2.5][((h >>> 18) + k) % 4],
    scale: [1, 0.92, 1.1][((h >>> 20) + k) % 3],
    zoom: framing === 'zoomShift' ? 1.45 : 1.25,
    fx: [0.5, 0.2, 0.8, 0.35, 0.65][((h >>> 22) + k) % 5],
    fy: [0.3, 0.5, 0.15, 0.4][((h >>> 25) + k) % 4],
    seed: h % 1000,
  };
}
