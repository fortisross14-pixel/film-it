// The screenwriter. You write the key scenes (the story's turning points); the screenwriter turns
// them into the full script, with connecting scenes between them, guided by a focus (what the
// script leans on) and a style (how it reads). The script score is mostly the key scenes, plus
// how well the focus and style suit the genre and the studio's deal. Changing a key scene makes
// the full script out of date: ask for a rewrite.

import type { DirectorDef, Film, FullScript, GenreId, WritingFocus, WritingStyle } from './types';
import { TUNING } from './tuning';
import { createRng } from './rng';
import { scriptQuality, type EditResult } from './script';
import { describeBeat } from './format';

const W = () => TUNING.writing;

export const FOCUSES: { id: WritingFocus; name: string; blurb: string }[] = [
  { id: 'dialogue', name: 'Dialogue', blurb: 'Conversations carry the story.' },
  { id: 'action', name: 'Action', blurb: 'Movement, chases, momentum.' },
  { id: 'emotion', name: 'Emotion', blurb: 'Feelings first: quiet, honest moments.' },
  { id: 'suspense', name: 'Suspense', blurb: 'Secrets, threats, slow-burning dread.' },
  { id: 'humor', name: 'Humor', blurb: 'Jokes, mishaps and comic timing.' },
  { id: 'spectacle', name: 'Spectacle', blurb: 'Big images and set pieces.' },
];

export const STYLES: { id: WritingStyle; name: string; blurb: string }[] = [
  { id: 'classic', name: 'Classic', blurb: 'Clean, well-made Hollywood storytelling.' },
  { id: 'naturalistic', name: 'Naturalistic', blurb: 'Real people, real speech, small details.' },
  { id: 'witty', name: 'Witty', blurb: 'Sharp lines and quick banter.' },
  { id: 'dark', name: 'Dark', blurb: 'Bleak, moody, uncompromising.' },
  { id: 'lyrical', name: 'Lyrical', blurb: 'Poetic, visual, swooning.' },
  { id: 'pulpy', name: 'Pulpy', blurb: 'Bold, fast, larger than life.' },
];

/** How well a focus and a style suit this film (0–100 each). */
export function guidanceFit(film: Pick<Film, 'contract'>, focus: WritingFocus, style: WritingStyle) {
  const g = film.contract.genre;
  const arch = (W().styleArchetype as Record<string, Partial<Record<WritingStyle, number>>>)[film.contract.archetype] ?? {};
  return {
    focus: W().focusFit[focus][g],
    style: Math.max(0, Math.min(100, W().styleFit[style][g] + (arch[style] ?? 0))),
  };
}

/** The screenwriter's own pick when you give no guidance: sound, never the best. */
export function writerChoice(film: Pick<Film, 'contract'>): { focus: WritingFocus; style: WritingStyle } {
  const second = <T extends string>(ids: T[], fit: (id: T) => number) => [...ids].sort((a, b) => fit(b) - fit(a))[1];
  return {
    focus: second(FOCUSES.map((f) => f.id), (f) => guidanceFit(film, f, 'classic').focus),
    style: second(STYLES.map((s) => s.id), (s) => guidanceFit(film, 'dialogue', s).style),
  };
}

/** Fingerprint of the key scenes (and cast of characters) a full script is written from. */
export function keyScenesBasis(film: Film): string {
  return JSON.stringify([film.runtime, film.roles.map((r) => [r.id, r.name]), film.scenes.map((s) => [s.id, s.tone, s.duration, s.startMin, s.beats, s.others])]);
}

export const fullScriptStale = (film: Film) => !!film.fullScript && film.fullScript.basis !== keyScenesBasis(film);

export interface ScriptScore {
  keyScenes: number;
  focus: number;
  style: number;
  total: number;
  /** The guidance scored (the written script's, or the writer's own choice). */
  focusId: WritingFocus;
  styleId: WritingStyle;
}

/** The script score: key scenes, plus how well the full script's focus and style suit the film. */
export function scriptScore(film: Film, director?: DirectorDef, level = 1, guidance = film.fullScript ?? writerChoice(film)): ScriptScore {
  const key = scriptQuality(film, director, level).total;
  const fit = guidanceFit(film, guidance.focus, guidance.style);
  const total = key ? Math.round(key * W().keyWeight + fit.focus * W().focusWeight + fit.style * W().styleWeight) : 0;
  return { keyScenes: key, focus: fit.focus, style: fit.style, total, focusId: guidance.focus, styleId: guidance.style };
}

// ---------------- Writing ----------------

const PLACES: Record<GenreId, string[]> = {
  action: ['ROOFTOP', 'WAREHOUSE', 'HIGHWAY', 'PARKING GARAGE', 'DOCKS', 'SAFE HOUSE'],
  drama: ['KITCHEN', 'HOSPITAL CORRIDOR', 'FAMILY HOUSE', 'OFFICE', 'CAR', 'CHURCH'],
  romance: ['CAFÉ', 'BRIDGE', 'APARTMENT', 'TRAIN STATION', 'BEACH', 'BOOKSHOP'],
  comedy: ['OFFICE', 'WEDDING HALL', 'SUPERMARKET', 'APARTMENT', 'BACKYARD', 'POLICE STATION'],
  thriller: ['ALLEY', 'MOTEL ROOM', 'PRECINCT', 'PARKING LOT', 'OFFICE TOWER', 'DINER'],
  horror: ['CELLAR', 'OLD HOUSE', 'FOREST', 'ATTIC', 'CHAPEL', 'HALLWAY'],
  scifi: ['SHIP BRIDGE', 'LAB', 'AIRLOCK', 'NEON STREET', 'CONTROL ROOM', 'DESERT OUTPOST'],
  fantasy: ['CASTLE HALL', 'FOREST', 'TAVERN', 'TOWER', 'MOUNTAIN PASS', 'THRONE ROOM'],
};
const OUTSIDE = new Set(['ROOFTOP', 'HIGHWAY', 'DOCKS', 'BRIDGE', 'BEACH', 'BACKYARD', 'ALLEY', 'PARKING LOT', 'FOREST', 'NEON STREET', 'DESERT OUTPOST', 'MOUNTAIN PASS']);

const CONNECT: Record<WritingFocus, string[]> = {
  dialogue: ['{A} and {B} talk late into the night; neither says what they mean.', '{A} finally asks {B} the question that has waited since the start.', 'A long conversation: {A} lets {B} win the argument.', '{B} tells {A} a story about someone else. It is about {A}.'],
  action: ['{A} runs, and the city runs with them.', '{A} gets there a second too late and has to improvise.', 'A short, sharp scuffle: {A} walks away bruised.', '{B} is already moving before {A} can stop them.'],
  emotion: ['{A} alone, finally letting it hit.', '{B} remembers the day everything changed for {A}.', '{A} and {B} share a silence that says enough.', '{A} reads an old letter twice.'],
  suspense: ['{B} watches {A} from across the street.', "Something is missing from {A}'s room. {A} doesn't notice. Yet.", 'A phone rings. {A} lets it ring.', '{B} lies to {A}, and almost gets away with it.'],
  humor: ['{A} has a plan. It is a terrible plan.', '{B} tries to look casual. It does not work.', '{A} explains everything to the wrong person.', '{B} gets stuck in a door at the worst moment.'],
  spectacle: ['Wide: the world at dawn, enormous; {A} small within it.', 'The skyline burns gold as {A} arrives.', "A storm rolls in over {B}'s world, beautiful and wrong.", 'Hundreds of lights come on at once around {A}.'],
};
const FLOURISH: Record<WritingStyle, string[]> = {
  classic: ['(beat)', 'They hold the look a moment too long.', 'FADE TO:'],
  naturalistic: ['Small talk. Real life.', 'A kettle boils in the background.', 'Nobody says goodbye properly.'],
  witty: ['{A}: "Well. That went well."', '{B}: "Is this a bad time?"', '{A}: "I had one job."'],
  dark: ["Rain. It doesn't stop.", 'The light flickers and dies.', 'Somewhere, a dog stops barking.'],
  lyrical: ['Light through the window, soft as a memory.', 'The wind carries the sound of the sea.', 'Petals on the wet street.'],
  pulpy: ['SMASH CUT.', 'Glass EXPLODES.', 'Tyres SCREAM.'],
};

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Have the screenwriter write (or rewrite) the full script from the key scenes. */
export function writeFullScript(film: Film, focus: WritingFocus, style: WritingStyle): EditResult {
  if (film.phase !== 'script') return { ok: false, reason: 'The script is already locked' };
  if (!film.scenes.length) return { ok: false, reason: 'Write some key scenes first' };
  const basis = keyScenesBasis(film);
  const rng = createRng(hash(`${film.id}|${basis}|${focus}|${style}`));
  const names = film.roles.map((r) => r.name);
  const fill = (t: string) => {
    const a = rng.pick(names), b = rng.pick(names.filter((n) => n !== a).length ? names.filter((n) => n !== a) : names);
    return t.replace(/\{A\}/g, a).replace(/\{B\}/g, b);
  };
  const night = style === 'dark' ? 0.7 : style === 'lyrical' ? 0.5 : 0.35;
  const heading = () => {
    const place = rng.pick(PLACES[film.contract.genre]);
    const time = rng.chance(night) ? 'NIGHT' : rng.pick(['DAY', 'DAY', 'DAWN', 'DUSK']);
    return `${OUTSIDE.has(place) ? 'EXT.' : 'INT.'} ${place} — ${time}`;
  };
  const roleName = (id?: string) => film.roles.find((r) => r.id === id)?.name ?? '';
  // Draw lines like cards: no repeat until the pool runs out.
  const decks = new Map<string[], string[]>();
  const draw = (pool: string[]) => {
    let d = decks.get(pool);
    if (!d?.length) { d = [...pool]; decks.set(pool, d); }
    return d.splice(rng.int(0, d.length - 1), 1)[0];
  };
  const filler = Math.max(0, film.runtime - film.scenes.reduce((a, s) => a + Math.round(TUNING.script.durationShare[s.duration] * film.runtime), 0));
  const connect = Math.max(W().connectMin, Math.min(W().connectMax, Math.round(filler / W().connectEvery)));
  // Spread the connecting scenes into the gaps: before the first key scene, between them, after.
  const gaps = film.scenes.length + 1;
  const per = Array.from({ length: gaps }, (_, i) => Math.floor(connect / gaps) + (i < connect % gaps ? 1 : 0));
  const scenes: FullScript['scenes'] = [];
  const connector = () => {
    const lines = [fill(draw(CONNECT[focus]))];
    if (rng.chance(0.5)) lines.push(fill(draw(FLOURISH[style])));
    scenes.push({ heading: heading(), lines });
  };
  film.scenes.forEach((s, i) => {
    for (let k = 0; k < per[i]; k++) connector();
    const lines = s.beats.map((b) => {
      const t = describeBeat(roleName(b.roleId), b.actionId, b.targetId ? roleName(b.targetId) : undefined);
      return `${t.charAt(0).toUpperCase()}${t.slice(1)}.`;
    });
    lines.push(fill(draw(FLOURISH[style])));
    scenes.push({ heading: heading(), lines, key: i });
  });
  for (let k = 0; k < per[gaps - 1]; k++) connector();
  return { ok: true, film: { ...film, fullScript: { focus, style, basis, scenes } } };
}
