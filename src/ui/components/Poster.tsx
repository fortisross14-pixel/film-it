// Procedural film poster: a background style (motif + palette) plus the poster
// designer's choices — title font/size, director credit, billed star names, a lineup
// of star faces and a frame. Deterministic per seed. Commissioned art can replace the
// background via `art`.
import { useId } from 'react';
import cloudsUrl from '../../assets/fx/clouds.webp';
import grainUrl from '../../assets/fx/grain.png';
import { posterArt } from '../posterArt';
import { contractPosterDesign, posterKey, posterOf } from '../../engine/marketing';
import { posterLook, type PosterLook } from '../posterLook';
import { posterTier, type PosterTier } from '../../engine/premiere';
import type { Actor, Contract, GenreId, PosterDesign, PosterFont, PosterSize, PosterStyle, PosterScale } from '../../engine/types';
import { posterScale } from '../../engine/franchise';
import { createRng } from '../../engine/rng';
import { Face } from './Face';

type Motif = 'scifi' | 'thriller' | 'romance' | 'drama' | 'action' | 'horror' | 'comedy' | 'fantasy';
const STYLE_MOTIF: Record<PosterStyle, Motif> = {
  moon: 'scifi', skyline: 'thriller', sunset: 'romance', haunted: 'horror', confetti: 'comedy', castle: 'fantasy', blast: 'action', portrait: 'drama',
};
export const GENRE_STYLE: Record<GenreId, PosterStyle> = {
  scifi: 'moon', thriller: 'skyline', romance: 'sunset', horror: 'haunted', comedy: 'confetti', fantasy: 'castle', action: 'blast', drama: 'moon',
};
const PAL: Record<Motif, { sky: [string, string]; ground: string; light: string; accent: string }> = {
  scifi: { sky: ['#0f1a33', '#2b3f66'], ground: '#1b2336', light: '#f3ecc8', accent: '#e07b5f' },
  thriller: { sky: ['#140f24', '#3a2b52'], ground: '#1a1426', light: '#f6d36b', accent: '#f6d36b' },
  romance: { sky: ['#f2a07b', '#fbd3a5'], ground: '#9e6a6e', light: '#fff1c9', accent: '#d65c5c' },
  drama: { sky: ['#2c3e57', '#7f8fa6'], ground: '#2a2f3a', light: '#f5deb0', accent: '#f5deb0' },
  action: { sky: ['#3a0f0a', '#e0632d'], ground: '#1b0f0c', light: '#ffd27a', accent: '#ff8a3d' },
  horror: { sky: ['#07110d', '#24382d'], ground: '#0b100d', light: '#cfe6c8', accent: '#d63b3b' },
  comedy: { sky: ['#ffd35c', '#ffef9e'], ground: '#58b368', light: '#ffffff', accent: '#e8505b' },
  fantasy: { sky: ['#2b1846', '#6b4b9a'], ground: '#211433', light: '#f5d88a', accent: '#f5d88a' },
};
export const FONT_FAMILY: Record<PosterFont, string> = {
  classic: "'Playfair Display', Georgia, serif",
  bold: "'Bebas Neue', Impact, sans-serif",
  elegant: "'Great Vibes', cursive",
  scratch: "'Creepster', fantasy",
  playful: "'Fredoka', 'Comic Sans MS', sans-serif",
  future: "'Orbitron', sans-serif",
  epic: "'Cinzel', Georgia, serif",
};
const TITLE_SIZE = { s: 14, m: 19, l: 25 };
const CREDIT_SIZE: Record<PosterSize, number> = { hidden: 0, s: 6.5, m: 9, l: 12 };

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface PosterCredits {
  director?: string;
  /** Billed names with their size, in billing order. */
  names?: { name: string; size: PosterSize }[];
  faces?: Actor[];
}

/** Greedy word wrap; letters are ~0.68 em wide with the poster's letter-spacing. */
function fitTitle(text: string, size: number): { lines: string[]; size: number } {
  const words = text.split(' ').filter(Boolean);
  for (let s = size; ; s *= 0.88) {
    const max = Math.max(4, Math.floor(184 / (s * 0.68 + 1.5)));
    const lines: string[] = [];
    for (const w of words) {
      const last = lines[lines.length - 1];
      if (last !== undefined && (last + ' ' + w).length <= max) lines[lines.length - 1] = last + ' ' + w;
      else lines.push(w);
    }
    if (s < 9 || (lines.length <= 3 && lines.every((l) => l.length <= max))) return { lines, size: s };
  }
}

export function Poster({ title, genre, seed, width = 200, art, showTitle = true, design, credits, tier = 'standard', classicId, artSeed, installment = 0, scale = 'high' }: {
  title: string; genre: GenreId; seed?: string | number; width?: number; art?: string; showTitle?: boolean;
  design?: Partial<PosterDesign>; credits?: PosterCredits; tier?: PosterTier; classicId?: string;
  /** A franchise's look: every installment uses its first film's painting. */
  artSeed?: string;
  /** Production size: picks the small, mid-size or big painted poster set. */
  scale?: PosterScale;
  /** Installment of a franchise (0 = first): each gets its own treatment of the painting. */
  installment?: number;
}) {
  const h = (width * 3) / 2;
  const uid = useId();
  if (art) return <img src={art} alt={title} width={width} height={h} className="poster" />;
  const style = design?.style ?? GENRE_STYLE[genre];
  const motif = STYLE_MOTIF[style];
  const seedKey = `${seed ?? ''}|${design?.seed ?? ''}|${title}|${style}`;
  const rng = createRng(hash(seedKey));
  const p = PAL[motif];
  // Unique per instance: the same poster can be on screen twice (top bar and a panel).
  const id = `g${uid.replace(/[^a-zA-Z0-9]/g, '')}`;
  // A painted background for the genre when the game has some (see posterArt.ts).
  const painted = posterArt(genre, hash(artSeed ?? `${seed ?? ''}|${design?.seed ?? ''}`), tier, classicId, scale);
  const lookKey = artSeed ?? `${seed ?? ''}|${design?.seed ?? ''}`;
  const look = posterLook(lookKey, installment, !!classicId && installment === 0);
  const font = FONT_FAMILY[design?.titleFont ?? 'epic'];
  const baseSize = TITLE_SIZE[design?.titleSize ?? 'm'];
  // A painting has its own people: the cast's faces go on drawn posters only.
  const faces = painted ? [] : credits?.faces ?? [];
  const names = (credits?.names ?? []).filter((n) => n.size !== 'hidden');
  const dirSize = CREDIT_SIZE[design?.directorSize ?? 'hidden'];
  const frame = design?.frame ?? 'none';

  const stars = motif === 'romance' || motif === 'comedy' ? [] : Array.from({ length: 28 }, () => [rng.int(4, 196), rng.int(4, 150), rng.next() * 1.2 + 0.3]);
  const ridge = (y: number, amp: number) => {
    let d = `M0 ${y}`;
    for (let x = 0; x <= 200; x += 25) d += ` L${x} ${y - rng.int(0, amp)}`;
    return `${d} L200 300 L0 300 Z`;
  };
  // Wrap the title into up to 3 lines that fit the 200-wide poster, shrinking the font if needed.
  const fit = fitTitle(title.toUpperCase(), Math.round(baseSize * look.scale));
  const lines = fit.lines;
  const onMatte = !!painted && (look.framing === 'inset' || look.framing === 'arch' || look.framing === 'band');
  // On a matte the title stays in the strip under the picture, clear of it and of the director's credit.
  const strip = onMatte && !look.titleTop ? { top: look.framing === 'band' ? 224 : 232, bottom: dirSize ? 280 : 290 } : undefined;
  const tSize = strip ? Math.min(fit.size, (strip.bottom - strip.top) / (lines.length * 0.95)) : fit.size;
  const titleText = design?.titleFont === 'elegant' ? lines.map((l) => l.charAt(0) + l.slice(1).toLowerCase()) : lines;
  const titleTop = !!painted && look.titleTop;
  const titleY = strip ? (strip.top + strip.bottom) / 2 - ((lines.length - 1) * tSize * 0.9) / 2 + tSize * 0.35 : titleTop ? 44 + tSize * 0.4 : 262 - (lines.length - 1) * tSize * 0.9 - (dirSize ? 4 : 0);
  const ink = painted ? look.titleColor : '#f6ecd8';

  // Faces lineup: big centre portrait for one face, an ensemble row for several (Avengers-style).
  const faceSize = faces.length <= 1 ? 92 : faces.length === 2 ? 74 : faces.length <= 4 ? 56 : 44;
  const faceRowW = faces.length * (faceSize * 0.82);
  const faceX0 = 100 - faceRowW / 2 + (faceSize * 0.82 - faceSize) / 2;

  return (
    <svg className="poster" width={width} height={h} viewBox="0 0 200 300" role="img" aria-label={`Poster: ${title}`}>
      <defs>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={p.sky[0]} /><stop offset="1" stopColor={p.sky[1]} /></linearGradient>
        <radialGradient id={`${id}l`}><stop offset="0" stopColor={p.light} stopOpacity="0.6" /><stop offset="1" stopColor={p.light} stopOpacity="0" /></radialGradient>
        <linearGradient id={`${id}fade`} x1="0" y1="0" x2="0" y2="1"><stop offset="0.55" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.75" /></linearGradient>
        <filter id={`${id}glow`}><feGaussianBlur stdDeviation="2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <rect width="200" height="300" fill={`url(#${id}s)`} />
      {painted ? <PaintedArt href={painted} look={look} id={id} /> : <>
      {stars.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#fff" opacity={0.7} />)}
      {(motif === 'scifi' || motif === 'drama' || motif === 'fantasy') && (
        <>
          <circle cx={rng.int(110, 150)} cy={rng.int(55, 80)} r="80" fill={`url(#${id}l)`} />
          <circle cx="130" cy="70" r={motif === 'scifi' ? 34 : 24} fill={p.light} />
          {motif === 'scifi' && <path d="M40 40 L150 95" stroke="#fff" strokeWidth="1.2" opacity="0.6" />}
        </>
      )}
      {motif === 'thriller' && (
        <>
          <path d="M150 40 A16 16 0 1 0 166 62 A12 12 0 1 1 150 40 Z" fill={p.light} />
          {Array.from({ length: 9 }, (_, i) => {
            const bw = rng.int(14, 24), bh = rng.int(60, 140), x = i * 22 - 4;
            return (
              <g key={i}>
                <rect x={x} y={240 - bh} width={bw} height={bh + 60} fill="#0c0916" />
                {Array.from({ length: 6 }, (_, j) => rng.chance(0.3) && <rect key={j} x={x + 4 + (j % 2) * 7} y={250 - bh + Math.floor(j / 2) * 18} width="4" height="6" fill={p.light} />)}
              </g>
            );
          })}
        </>
      )}
      {(motif === 'romance' || motif === 'comedy') && (
        <>
          <circle cx="100" cy={motif === 'romance' ? 150 : 70} r={motif === 'romance' ? 40 : 30} fill={p.light} opacity="0.95" />
          {motif === 'comedy' && Array.from({ length: 22 }, (_, i) => (
            <rect key={i} x={rng.int(5, 190)} y={rng.int(5, 200)} width="5" height="9" fill={[p.accent, '#4aa3df', '#8e5bd6'][i % 3]} transform={`rotate(${rng.int(-40, 40)} ${100} ${100})`} />
          ))}
        </>
      )}
      {motif === 'action' && <circle cx="100" cy="200" r="110" fill={`url(#${id}l)`} />}
      {motif === 'horror' && (
        <>
          <circle cx="40" cy="60" r="20" fill={p.light} opacity="0.8" />
          <path d="M110 150 L140 125 L170 150 V200 H110 Z" fill="#050806" />
          <rect x="134" y="160" width="10" height="12" fill={p.accent} />
          <path d="M60 200 L62 150 L50 130 M62 160 L75 140" stroke="#050806" strokeWidth="4" fill="none" />
        </>
      )}
      {motif === 'fantasy' && <path d="M70 200 V150 H80 V140 H90 V150 H110 V130 L118 118 L126 130 V150 H130 V200 Z" fill="#160d24" />}
      <path d={ridge(210, 40)} fill={p.ground} opacity="0.85" />
      <path d={ridge(235, 25)} fill={p.ground} />
      {faces.length === 0 && motif !== 'comedy' && (
        <g transform={`translate(${rng.int(70, 120)} 205)`}>
          <circle cx="0" cy="-16" r="5" fill="#3a2a22" />
          <path d="M-6 -10 H6 L7 6 H-7 Z" fill={p.accent} />
        </g>
      )}
      </>}
      {faces.map((a, i) => (
        <g key={a.id} transform={`translate(${faceX0 + i * faceSize * 0.82} ${faces.length <= 1 ? 70 : 92 + (i % 2) * 8})`}>
          <Face actor={a} size={faceSize} />
        </g>
      ))}
      {!onMatte && <rect width="200" height="300" fill={`url(#${id}fade)`} transform={titleTop ? 'rotate(180 100 150)' : undefined} />}
      {names.length > 0 && (
        <text x="100" y={titleTop ? (dirSize ? 276 : 286) : onMatte && look.framing !== 'band' ? 12 : 22} textAnchor="middle" fill={onMatte && look.framing !== 'band' ? look.matteInk : '#f6ecd8'} fontFamily="'Nunito', sans-serif" fontWeight="800" letterSpacing="1.2">
          {names.map((n, i) => (
            <tspan key={i} fontSize={CREDIT_SIZE[n.size]} dx={i ? 6 : 0}>{n.name.toUpperCase()}</tspan>
          ))}
        </text>
      )}
      {showTitle && (
        <text x="100" y={titleY} textAnchor="middle" className="poster-title" fill={ink} fontSize={tSize} fontFamily={font} letterSpacing={design?.titleFont === 'elegant' ? 0 : painted ? look.spacing : 1.5}
          style={{ paintOrder: 'stroke', stroke: onMatte ? 'none' : 'rgba(0,0,0,0.45)', strokeWidth: 1.5 }}>
          {titleText.map((l, i) => <tspan key={i} x="100" dy={i ? tSize * 0.95 : 0}>{l}</tspan>)}
        </text>
      )}
      {dirSize > 0 && credits?.director && (
        <text x="100" y="290" textAnchor="middle" fill={onMatte && look.framing === 'inset' ? look.matteInk : '#e9d9b6'} fontSize={dirSize} fontFamily="'Nunito', sans-serif" fontWeight="700" letterSpacing="2">
          {'A FILM BY '}{credits.director.toUpperCase()}
        </text>
      )}
      {frame === 'gold' && <rect x="5" y="5" width="190" height="290" fill="none" stroke="#d9b45a" strokeWidth="3" rx="3" />}
      {frame === 'neon' && <rect x="6" y="6" width="188" height="288" fill="none" stroke="#ff4fd8" strokeWidth="2.5" rx="8" filter={`url(#${id}glow)`} />}
      {frame === 'film' && (
        <>
          <rect x="0" y="0" width="12" height="300" fill="#111" /><rect x="188" y="0" width="12" height="300" fill="#111" />
          {Array.from({ length: 15 }, (_, i) => <g key={i}><rect x="3" y={6 + i * 20} width="6" height="9" rx="1.5" fill="#e9dcc5" /><rect x="191" y={6 + i * 20} width="6" height="9" rx="1.5" fill="#e9dcc5" /></g>)}
        </>
      )}
      {tier === 'masterpiece' && frame === 'none' && <rect x="3" y="3" width="194" height="294" fill="none" stroke="#e2c06a" strokeWidth="2" rx="2" />}
      <rect x="0.5" y="0.5" width="199" height="299" fill="none" stroke="rgba(0,0,0,0.3)" />
    </svg>
  );
}

/** A film's own poster, as designed in the poster studio. */
/** A contract's poster: exactly the one the film will have (same painting, treatment and lettering). */
export function ContractPoster({ contract: c, title, width, showTitle }: { contract: Contract; title: string; width: number; showTitle?: boolean }) {
  const ref = c.franchiseRef;
  return <Poster title={title} genre={c.genre} seed={c.id} artSeed={ref?.artSeed ?? c.id} width={width} showTitle={showTitle} design={contractPosterDesign(c)}
    scale={ref?.artScale ?? (ref?.artSeed ? 'high' : posterScale(c.budget))} tier={posterTier({ contract: c, franchise: ref })} classicId={ref?.classicId} installment={ref?.artSeed ? ref.number - 1 : 0} />;
}

export function FilmPoster({ film, width = 200 }: { film: import('../../engine/types').Film; width?: number }) {
  const d = posterOf(film);
  const order = [...film.roles].sort((a, b) => ['lead', 'second', 'support', 'minor'].indexOf(a.billing) - ['lead', 'second', 'support', 'minor'].indexOf(b.billing));
  const credits: PosterCredits = {
    director: film.directorName,
    names: d ? order.filter((r) => r.actor).map((r) => ({ name: r.actor!.name, size: d.billing[r.id] ?? 'hidden' })) : [],
    faces: d ? d.faces.map((id) => film.roles.find((r) => r.id === id)?.actor).filter(Boolean) as Actor[] : [],
  };
  return <Poster title={film.title} genre={film.contract.genre} seed={film.id} artSeed={posterKey(film)} width={width} design={d} credits={credits} tier={posterTier(film)} scale={film.franchise?.artScale ?? (film.franchise?.artSeed ? 'high' : posterScale(film.contract.budget))} classicId={film.franchise?.classicId} installment={film.franchise?.artSeed ? (film.franchise.number ?? 1) - 1 : 0} />;
}

const TONE_FILTER: Record<PosterLook['tone'], JSX.Element | null> = {
  color: null,
  mono: <feColorMatrix type="saturate" values="0" />,
  sepia: <feColorMatrix type="matrix" values=".393 .769 .189 0 0  .349 .686 .168 0 0  .272 .534 .131 0 0  0 0 0 1 0" />,
  cool: <><feColorMatrix type="saturate" values="0" /><feComponentTransfer><feFuncR type="table" tableValues="0.04 0.55" /><feFuncG type="table" tableValues="0.08 0.82" /><feFuncB type="table" tableValues="0.2 1" /></feComponentTransfer></>,
  warm: <><feColorMatrix type="saturate" values="0" /><feComponentTransfer><feFuncR type="table" tableValues="0.16 1" /><feFuncG type="table" tableValues="0.04 0.78" /><feFuncB type="table" tableValues="0.06 0.5" /></feComponentTransfer></>,
  contrast: <><feComponentTransfer><feFuncR type="linear" slope="1.35" intercept="-0.14" /><feFuncG type="linear" slope="1.35" intercept="-0.14" /><feFuncB type="linear" slope="1.35" intercept="-0.14" /></feComponentTransfer><feColorMatrix type="saturate" values="1.3" /></>,
  faded: <><feColorMatrix type="saturate" values="0.5" /><feComponentTransfer><feFuncR type="linear" slope="0.8" intercept="0.14" /><feFuncG type="linear" slope="0.8" intercept="0.12" /><feFuncB type="linear" slope="0.8" intercept="0.1" /></feComponentTransfer></>,
};

/** A painting with its treatment: tone, framing, mirror and an overlay. */
function PaintedArt({ href, look, id }: { href: string; look: PosterLook; id: string }) {
  const f = TONE_FILTER[look.tone];
  // Where the painting sits: the whole poster, zoomed, or a window on a matte.
  const win = look.framing === 'inset' ? { x: 14, y: 14, w: 172, h: 214 }
    : look.framing === 'arch' ? { x: 22, y: 18, w: 156, h: 212 }
    : look.framing === 'band' ? { x: 0, y: 0, w: 200, h: 222 }
    : { x: 0, y: 0, w: 200, h: 300 };
  const z = look.framing === 'zoom' || look.framing === 'zoomShift' ? look.zoom : 1;
  const iw = win.w * z, ih = win.h * z;
  const ix = win.x - (iw - win.w) * look.fx, iy = win.y - (ih - win.h) * look.fy;
  const clip = look.framing === 'arch'
    ? `M${win.x} ${win.y + win.h} V${win.y + win.w / 2} A${win.w / 2} ${win.w / 2} 0 0 1 ${win.x + win.w} ${win.y + win.w / 2} V${win.y + win.h} Z`
    : `M${win.x} ${win.y} H${win.x + win.w} V${win.y + win.h} H${win.x} Z`;
  return (
    <>
      <defs>
        {f && <filter id={`${id}tone`} colorInterpolationFilters="sRGB">{f}</filter>}
        <clipPath id={`${id}win`}><path d={clip} /></clipPath>
        <pattern id={`${id}grain`} width="80" height="80" patternUnits="userSpaceOnUse"><image href={grainUrl} width="80" height="80" /></pattern>
        <radialGradient id={`${id}vig`} cx="0.5" cy="0.45" r="0.75"><stop offset="0.5" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity="0.8" /></radialGradient>
        <linearGradient id={`${id}leak`} x1={look.flip ? 1 : 0} y1="0" x2={look.flip ? 0 : 1} y2="0.7"><stop offset="0" stopColor="#ff7a2e" stopOpacity="0.75" /><stop offset="0.45" stopColor="#ff3d6e" stopOpacity="0.25" /><stop offset="0.8" stopColor="#ff3d6e" stopOpacity="0" /></linearGradient>
        <pattern id={`${id}dots`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="2" cy="2" r="0.9" fill="#000" /></pattern>
      </defs>
      {win.w < 200 || win.h < 300 ? <rect width="200" height="300" fill={look.matte} /> : null}
      <g clipPath={`url(#${id}win)`}>
        <g transform={look.flip ? 'translate(200 0) scale(-1 1)' : undefined}>
          <image href={href} x={look.flip ? 200 - ix - iw : ix} y={iy} width={iw} height={ih} preserveAspectRatio="xMidYMid slice" filter={f ? `url(#${id}tone)` : undefined} />
        </g>
        {look.overlay === 'clouds' && <image href={cloudsUrl} x={win.x} y={win.y} width={win.w} height={win.h} preserveAspectRatio="xMidYMid slice" opacity="0.85" transform={look.seed % 2 ? `translate(${2 * win.x + win.w} 0) scale(-1 1)` : undefined} />}
        {look.grain && <rect x={win.x} y={win.y} width={win.w} height={win.h} fill={`url(#${id}grain)`} opacity="0.18" style={{ mixBlendMode: 'overlay' }} />}
        {look.overlay === 'vignette' && <rect x={win.x} y={win.y} width={win.w} height={win.h} fill={`url(#${id}vig)`} />}
        {look.overlay === 'leak' && <rect x={win.x} y={win.y} width={win.w} height={win.h} fill={`url(#${id}leak)`} style={{ mixBlendMode: 'screen' }} />}
        {look.overlay === 'halftone' && <rect x={win.x} y={win.y} width={win.w} height={win.h} fill={`url(#${id}dots)`} opacity="0.28" />}
      </g>
      {(look.framing === 'inset' || look.framing === 'arch') && <path d={clip} fill="none" stroke={look.matteInk} strokeOpacity="0.6" strokeWidth="1.2" />}
      {look.framing === 'band' && <rect y="222" width="200" height="2" fill={look.matteInk} opacity="0.7" />}
    </>
  );
}
