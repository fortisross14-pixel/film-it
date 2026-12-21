// The screenwriter. You write the key scenes (the story's turning points); the screenwriter turns
// them into the full script, with connecting scenes between them, guided by a focus (what the
// script leans on) and a style (how it reads). The studio assigns a writer; you can keep them or
// hire your own. Each key scene is scored like a take: the writer's quality, their feel for the
// scene's tone and for the style. The script score blends your key scenes, the writing, and how
// well focus and style suit the film. Changing a key scene or the writer makes the full script
// out of date: ask for a rewrite. The writing also feeds each scene's dialogue when shooting.

import { arcPaid } from './characters';
import { arcById, traitById } from './data/personas';
import type { DirectorDef, Film, FullScript, GenreId, Scene, WritingFocus, WritingStyle } from './types';
import { WRITERS, writerById, type WriterDef } from './data/writers';
import { TUNING } from './tuning';
import { createRng } from './rng';
import { participants, scriptQuality, type EditResult } from './script';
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

// ---------------- The writer ----------------

const clamp = (x: number) => Math.max(0, Math.min(100, x));

/** The writer the studio assigns to this film (by career level, with a little luck). */
export function studioWriter(film: Pick<Film, 'id' | 'contract'>): WriterDef {
  const lv = Math.max(1, Math.min(10, film.contract.level ?? 1));
  const target = W().studioQuality[lv - 1];
  const rng = createRng(hash(`writer|${film.id}`));
  const scored = WRITERS.map((x) => ({ x, d: Math.abs(x.quality - target) + rng.int(0, W().studioJitter) }));
  return scored.sort((a, b) => a.d - b.d)[0].x;
}

/** The film's screenwriter: the one you hired, else the studio's. */
export const currentWriter = (film: Pick<Film, 'id' | 'contract' | 'writerId'>): WriterDef => writerById(film.writerId) ?? studioWriter(film);

/** Fee to hire a writer for this film ($K); cheaper if you worked together this career. */
export function writerFee(film: Pick<Film, 'contract'>, writer: WriterDef, workedBefore = false): number {
  const raw = film.contract.budget * W().feeShare * (writer.quality / 100) ** 2;
  return Math.round((raw * (workedBefore ? 1 - W().workedDiscount : 1)) / 5) * 5;
}

/** Writers you could hire instead of the studio's pick (best first). Those you worked with always show. */
export function hireableWriters(film: Pick<Film, 'id' | 'contract'>, workedWith: string[] = []): WriterDef[] {
  const studio = studioWriter(film);
  const reach = studio.quality + W().hireReach;
  const open = WRITERS.filter((x) => x.id !== studio.id && x.quality <= reach).sort((a, b) => b.quality - a.quality).slice(0, W().hireShown);
  const known = WRITERS.filter((x) => x.id !== studio.id && workedWith.includes(x.id) && !open.includes(x));
  return [...known, ...open];
}

/** Choose the writer: the studio's (free) or one you hire. Rewrites are needed afterwards. */
export function hireWriter(film: Film, writerId: string | undefined, fee = 0): EditResult {
  if (film.phase !== 'script') return { ok: false, reason: 'The script is already locked' };
  const studio = studioWriter(film);
  if (!writerId || writerId === studio.id) return { ok: true, film: { ...film, writerId: undefined, writerFee: undefined } };
  if (!writerById(writerId)) return { ok: false, reason: 'Unknown writer' };
  return { ok: true, film: { ...film, writerId, writerFee: fee } };
}

/** How well a writer wrote one key scene (0–100), like a take's score. */
export function sceneWriting(film: Pick<Film, 'id' | 'contract' | 'writerId' | 'fullScript'>, scene: Pick<Scene, 'tone'>, writer = currentWriter(film), style = (film.fullScript ?? writerChoice(film)).style): number {
  return Math.round(clamp(writer.quality * W().sceneQuality + writer.tones[scene.tone] * W().sceneTone + writer.styles[style] * W().sceneStyle));
}

/** The screenwriter's own pick when you give no guidance: their favourite style, a sound (never the best) focus. */
export function writerChoice(film: Pick<Film, 'id' | 'contract' | 'writerId'>): { focus: WritingFocus; style: WritingStyle } {
  const second = <T extends string>(ids: T[], fit: (id: T) => number) => [...ids].sort((a, b) => fit(b) - fit(a))[1];
  return {
    focus: second(FOCUSES.map((f) => f.id), (f) => guidanceFit(film, f, 'classic').focus),
    style: currentWriter(film).favStyles[0],
  };
}

/** Fingerprint of the key scenes (and cast of characters) a full script is written from. */
export function keyScenesBasis(film: Film): string {
  return JSON.stringify([currentWriter(film).id, film.runtime, film.roles.map((r) => [r.id, r.name, ...(r.persona ? [r.persona] : [])]), film.scenes.map((s) => [s.id, s.tone, s.duration, s.startMin, s.beats, s.others])]);
}

export const fullScriptStale = (film: Film) => !!film.fullScript && film.fullScript.basis !== keyScenesBasis(film);

export interface ScriptScore {
  keyScenes: number;
  /** Average writing score of the key scenes, and each one's (by scene id). */
  writing: number;
  scenes: Record<string, number>;
  writer: WriterDef;
  focus: number;
  style: number;
  total: number;
  /** The guidance scored (the written script's, or the writer's own choice). */
  focusId: WritingFocus;
  styleId: WritingStyle;
}

/** The script score: key scenes, plus how well the full script's focus and style suit the film. */
export function scriptScore(film: Film, director?: DirectorDef, level = 1, guidance: { focus: WritingFocus; style: WritingStyle } = film.fullScript ?? writerChoice(film), writer = currentWriter(film)): ScriptScore {
  const key = scriptQuality(film, director, level).total;
  const fit = guidanceFit(film, guidance.focus, guidance.style);
  const scenes = Object.fromEntries(film.scenes.map((s) => [s.id, sceneWriting(film, s, writer, guidance.style)]));
  const vals = Object.values(scenes);
  const writing = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : 0;
  const total = key ? Math.round(key * W().keyWeight + writing * W().writerWeight + fit.focus * W().focusWeight + fit.style * W().styleWeight) : 0;
  return { keyScenes: key, writing, scenes, writer, focus: fit.focus, style: fit.style, total, focusId: guidance.focus, styleId: guidance.style };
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
    // Meet them where they first appear; close their arcs in the last key scene.
    for (const r of film.roles.filter((x) => participants(s).includes(x.id))) {
      const p = r.persona;
      if (p?.trait && !film.scenes.slice(0, i).some((x) => participants(x).includes(r.id))) lines.unshift(`Meet ${r.name}: ${traitById(p.trait).line}.`);
      if (p?.arc && i === film.scenes.length - 1 && arcPaid(film, r)) lines.push(`${r.name}: ${arcById(p.arc).end}.`);
    }
    lines.push(fill(draw(FLOURISH[style])));
    scenes.push({ heading: heading(), lines, key: i });
  });
  for (let k = 0; k < per[gaps - 1]; k++) connector();
  return { ok: true, film: { ...film, fullScript: { focus, style, basis, scenes } } };
}
