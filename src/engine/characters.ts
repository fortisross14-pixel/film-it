// Characters: the personality, arc and relationship you give them, and whether the three key
// scenes pay them off. The result feeds the script, who suits the part, the shoot and the ratings.

import type { ActionDef, Film, Persona, Role, Scene, Skill } from './types';
import { TUNING } from './tuning';
import { actionById } from './data/actions';
import { ARCS, BONDS, TRAITS, arcById, bondById, traitById } from './data/personas';
import { layout, participants } from './script';

const T = () => TUNING.characters;
const isHarsh = (a: ActionDef) => a.skill === 'action' && a.target === 'required' && a.id !== 'saves' || a.skill === 'menace' || ['betrays', 'argues', 'breaksUp'].includes(a.id);
const ATONES = new Set(['saves', 'confesses', 'dies', 'declaresLove', 'givesSpeech']);

const SHOW: Record<Skill, string> = { action: 'fight, chase or save', menace: 'threaten or scare', drama: 'argue, confess or betray', romance: 'kiss or dance', comedy: 'joke or prank' };

export interface CharacterCheck { key: 'shown' | 'suits' | 'arc' | 'bond'; label: string; done: boolean }
export interface CharacterReport {
  roleId: string;
  /** 0–100. A character nobody has thought about is flat. */
  score: number;
  /** Nothing chosen yet. */
  flat: boolean;
  checks: CharacterCheck[];
}

/** The film's scenes by act (cut scenes leave the story). */
function byAct(film: Film): { act: 1 | 2 | 3; scene: Scene }[] {
  return layout(film).map((sl) => ({ act: sl.act, scene: film.scenes.find((s) => s.id === sl.sceneId)! })).filter((x) => !x.scene.cut);
}

export function arcPaid(film: Film, role: Role): boolean {
  const arc = role.persona?.arc;
  if (!arc) return false;
  const acts = byAct(film);
  const inAct = (n: number) => acts.filter((x) => x.act === n && participants(x.scene).includes(role.id));
  const beats = (pred: (n: number) => boolean) => acts.filter((x) => pred(x.act)).flatMap((x) => x.scene.beats);
  const early = beats((n) => n < 3), late = beats((n) => n === 3);
  switch (arc) {
    case 'grows': return inAct(1).length > 0 && late.some((b) => b.roleId === role.id && actionById(b.actionId).impact > 0);
    case 'falls': return inAct(1).length > 0 && inAct(3).some((x) => x.scene.tone === 'sad' || x.scene.tone === 'scary');
    case 'redeemed': return early.some((b) => b.roleId === role.id && isHarsh(actionById(b.actionId))) && late.some((b) => b.roleId === role.id && ATONES.has(b.actionId));
    case 'revenge': return early.some((b) => b.targetId === role.id && isHarsh(actionById(b.actionId))
      && late.some((c) => c.roleId === role.id && c.targetId === b.roleId && isHarsh(actionById(c.actionId))));
    case 'steadfast': return [1, 2, 3].every((n) => inAct(n).length > 0);
  }
}

export function characterReport(film: Film, role: Role): CharacterReport {
  const p = role.persona;
  const P = T().points;
  const main = film.roles.find((r) => r.type === 'main');
  const checks: CharacterCheck[] = [];
  let got = 0;
  const trait = p?.trait ? traitById(p.trait) : undefined;
  if (trait) {
    const shown = film.scenes.some((s) => !s.cut && s.beats.some((b) => b.roleId === role.id && trait.skills.includes(actionById(b.actionId).skill)));
    const twin = film.roles.some((r) => r.id !== role.id && r.persona?.trait === trait.id);
    const suits = !twin && (trait.genres.includes(film.contract.genre) || trait.roles.includes(role.type));
    checks.push({ key: 'shown', label: `Show it: ${trait.skills.map((k) => SHOW[k]).join(', or ')}`, done: shown });
    checks.push({ key: 'suits', label: twin ? 'Someone else has the same personality' : 'Suits the genre or the part', done: suits });
    got += (shown ? P.shown : 0) + (suits ? P.suits : 0);
  }
  if (p?.arc) {
    const done = arcPaid(film, role);
    checks.push({ key: 'arc', label: arcById(p.arc).how, done });
    got += done ? P.arc * (p.arc === 'steadfast' ? T().steadfast : 1) : 0;
  }
  const canBond = role.type !== 'main' && !!main;
  if (canBond && p?.bond) {
    const done = film.scenes.some((s) => !s.cut && s.beats.some((b) => (b.roleId === role.id && b.targetId === main.id) || (b.roleId === main.id && b.targetId === role.id)));
    checks.push({ key: 'bond', label: `An action between them and ${main.name}`, done });
    got += done ? P.bond : 0;
  }
  const max = P.shown + P.suits + P.arc + (canBond ? P.bond : 0);
  return { roleId: role.id, flat: !p?.trait && !p?.arc, checks, score: Math.max(T().flat, Math.round((got / max) * 100)) };
}

/** The whole cast of characters, 0–100, weighted by how big each part is. */
export function charactersScore(film: Film): number {
  const w = (r: Role) => TUNING.casting.billingScoreWeight[r.billing];
  const total = film.roles.reduce((a, r) => a + w(r), 0);
  return total ? Math.round(film.roles.reduce((a, r) => a + characterReport(film, r).score * w(r), 0) / total) : 0;
}

/** Films from before personalities existed have none: they are left alone. */
export const hasPersonas = (film: Film) => film.roles.some((r) => r.persona);

/** What well-drawn characters add to a scene's take: lines from who they are, a meter from each tie on set. */
export function sceneCharacterBoost(film: Film, scene: Scene): { dialogue: number; pace: number; chemistry: number } {
  const out = { dialogue: 0, pace: 0, chemistry: 0 };
  if (!hasPersonas(film)) return out;
  const here = film.roles.filter((r) => participants(scene).includes(r.id));
  if (!here.length) return out;
  const avg = here.reduce((a, r) => a + characterReport(film, r).score, 0) / here.length;
  out.dialogue = Math.max(0, ((avg - 50) / 50) * T().dialogueMax);
  if (here.some((r) => r.type === 'main')) {
    for (const r of here) if (r.type !== 'main' && r.persona?.bond) out[bondById(r.persona.bond).meter] = Math.min(T().bondCap, out[bondById(r.persona.bond).meter] + T().bondMeter);
  }
  return out;
}

export function setPersona(film: Film, roleId: string, patch: Partial<Persona>): { ok: true; film: Film } | { ok: false; reason: string } {
  if (film.phase !== 'script') return { ok: false, reason: 'The script is already locked' };
  const role = film.roles.find((r) => r.id === roleId);
  if (!role) return { ok: false, reason: 'Unknown role' };
  if (role.type === 'main' && patch.bond) return { ok: false, reason: 'The hero is who the others are tied to' };
  return { ok: true, film: { ...film, roles: film.roles.map((r) => (r.id === roleId ? { ...r, persona: { ...r.persona, ...patch } } : r)) } };
}

/** The writer's own idea of the character: it suits them and is safe, but not the most ambitious. */
export function suggestPersona(film: Film, role: Role): Persona {
  const used = new Set(film.roles.filter((r) => r.id !== role.id).map((r) => r.persona?.trait));
  const g = film.contract.genre;
  const rank = (t: (typeof TRAITS)[number]) => (t.roles.includes(role.type) ? 2 : 0) + (t.genres.includes(g) ? 1 : 0);
  const trait = [...TRAITS].filter((t) => !used.has(t.id)).sort((a, b) => rank(b) - rank(a))[0] ?? TRAITS[0];
  const bond = ({ villain: 'nemesis', coVillain: 'rival', romanticInterest: 'lover', comicRelief: 'friend', supporting: 'mentor' } as const)[role.type as 'villain'];
  return { trait: trait.id, arc: role.type === 'main' ? 'grows' : 'steadfast', ...(role.type === 'main' ? {} : { bond }) };
}

/** "Brave · Falls · Rival" */
export function personaLine(role: Role): string {
  const p = role.persona;
  if (!p) return '';
  return [p.trait && traitById(p.trait).name, p.arc && arcById(p.arc).name, role.type !== 'main' && p.bond && bondById(p.bond).name].filter(Boolean).join(' · ');
}

/** Unpaid promises that a scene in this act could keep, for the scene editor. */
export function promisesFor(film: Film, scene: Scene): string[] {
  const act = layout(film).find((l) => l.sceneId === scene.id)?.act;
  return film.roles.flatMap((r) => characterReport(film, r).checks
    .filter((c) => !c.done && c.key !== 'suits' && !(c.key === 'arc' && r.persona?.arc === 'steadfast' && participants(scene).includes(r.id)))
    .map((c) => ({ c, r })))
    .sort((a, b) => Number(b.c.key === 'arc' && act === 3) - Number(a.c.key === 'arc' && act === 3))
    .map(({ c, r }) => `${r.name}: ${c.label.charAt(0).toLowerCase()}${c.label.slice(1)}`);
}

export { ARCS, BONDS, TRAITS };
