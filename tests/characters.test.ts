import { describe, expect, it } from 'vitest';
import { characterReport, charactersScore, sceneCharacterBoost, setPersona, suggestPersona } from '../src/engine/characters';
import { roleSkillNeeds } from '../src/engine/casting';
import { returningCharacters, sequelContract } from '../src/engine/franchise';
import { startFilm } from '../src/engine/profile';
import { createRng } from '../src/engine/rng';
import { addRole, addScene, finishScript, scriptQuality } from '../src/engine/script';
import { fullScriptStale, writeFullScript } from '../src/engine/screenplay';
import type { ArcId, Film, Persona, Profile, Scene } from '../src/engine/types';
import { castProfile, ok } from './helpers';

// Act I: the villain chases the hero. Act II: a declaration of love. Act III: the hero defeats the villain.
const p = castProfile();
const draft = (): Film => ({ ...p.activeFilm!, phase: 'script', fullScript: undefined });
const give = (f: Film, id: string, x: Persona) => { const r = setPersona(f, id, x); if (!r.ok) throw new Error(r.reason); return r.film; };
const role = (f: Film, id: string) => f.roles.find((r) => r.id === id)!;
const check = (f: Film, id: string, key: string) => characterReport(f, role(f, id)).checks.find((c) => c.key === key)?.done;
const act3 = (f: Film, patch: Partial<Scene>): Film => ({ ...f, scenes: f.scenes.map((s, i) => (i === 2 ? { ...s, ...patch } : s)) });

describe('characters', () => {
  it('a character nobody thought about is flat, and shaping them lifts the script', () => {
    const f = draft();
    expect(characterReport(f, f.roles[0]).flat).toBe(true);
    const g = give(give(give(f, 'role1', { trait: 'brave', arc: 'revenge' }), 'role2', { trait: 'ruthless', arc: 'steadfast', bond: 'nemesis' }), 'role3', { trait: 'tender', arc: 'steadfast', bond: 'lover' });
    expect(characterReport(g, role(g, 'role1')).score).toBe(100);
    expect(charactersScore(g)).toBeGreaterThan(charactersScore(f) + 30);
    expect(scriptQuality(g).total).toBeGreaterThan(scriptQuality(f).total + 5);
  });
  it('each arc is paid off by what happens in the acts', () => {
    const paid = (arc: ArcId, id = 'role1', f = draft()) => check(give(f, id, { arc }), id, 'arc');
    expect(paid('revenge')).toBe(true); // chased in Act I, defeats the villain in Act III
    expect(paid('revenge', 'role2')).toBe(false);
    expect(paid('grows')).toBe(true);
    expect(paid('grows', 'role3')).toBe(false); // not in Act I
    expect(paid('falls')).toBe(false); // a thrilling ending
    expect(paid('falls', 'role1', act3(draft(), { tone: 'sad' }))).toBe(true);
    expect(paid('redeemed', 'role2')).toBe(false);
    expect(paid('redeemed', 'role2', act3(draft(), { beats: [{ roleId: 'role2', actionId: 'saves', targetId: 'role1' }] }))).toBe(true);
    expect(paid('steadfast')).toBe(true);
    expect(paid('steadfast', 'role2')).toBe(false); // missing from Act II
  });
  it('personality must be shown, and twins do not stand out', () => {
    const f = give(draft(), 'role1', { trait: 'witty' });
    expect(check(f, 'role1', 'shown')).toBe(false);
    const g = give(give(draft(), 'role1', { trait: 'brave' }), 'role2', { trait: 'brave' });
    expect(check(g, 'role1', 'shown')).toBe(true);
    expect(check(g, 'role1', 'suits')).toBe(false);
  });
  it('changes who suits the part, and lifts takes on set', () => {
    const f = draft();
    const g = give(f, 'role1', { trait: 'tormented' });
    expect(roleSkillNeeds(g, role(g, 'role1')).drama).toBeGreaterThan(roleSkillNeeds(f, f.roles[0]).drama + 0.1);
    expect(Object.values(roleSkillNeeds(g, role(g, 'role1'))).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(sceneCharacterBoost(f, f.scenes[0])).toEqual({ dialogue: 0, pace: 0, chemistry: 0 });
    expect(sceneCharacterBoost(give(f, 'role2', { bond: 'nemesis' }), f.scenes[0]).pace).toBeGreaterThan(0);
  });
  it('the writer suggests someone sensible, and changes make the draft out of date', () => {
    const f = draft();
    const s = suggestPersona(f, f.roles[1]);
    expect(s.bond).toBe('nemesis');
    const w = ok(writeFullScript(f, 'suspense', 'dark'));
    expect(fullScriptStale(give(w, 'role1', s.arc ? { arc: 'falls' } : {}))).toBe(true);
    expect(setPersona(p.activeFilm!, 'role1', { trait: 'brave' }).ok).toBe(false); // locked
    expect(setPersona(f, 'role1', { bond: 'rival' }).ok).toBe(false); // the hero
  });
  it('a sequel brings the heroes back as they were, without the villain', () => {
    const film = give(draft(), 'role1', { trait: 'brave', arc: 'revenge' });
    expect(returningCharacters(film).map((c) => c.type)).toEqual(['main', 'romanticInterest']);
    const c = sequelContract(createRng(1), film, 1);
    const q: Profile = { ...p, activeFilm: undefined, contractBoard: [c] };
    const r = startFilm(q, c.id);
    if (!r.ok) throw new Error(r.reason);
    expect(r.profile.activeFilm!.roles[0]).toMatchObject({ name: film.roles[0].name, billing: 'lead', persona: { trait: 'brave', arc: 'revenge' } });
    expect(addRole(r.profile.activeFilm!, 'villain').ok).toBe(true);
  });
  it('an older draft with two scenes in an act says which act to trim', () => {
    const f = draft();
    const old = { ...f, scenes: [...f.scenes, { ...f.scenes[0], id: 'x', startMin: 0, duration: 'short' as const }].map((s) => (s.id === f.scenes[0].id ? { ...s, startMin: 14, duration: 'short' as const } : s)) };
    expect(addScene(old, {}).ok).toBe(false);
    const r = finishScript(old);
    expect(!r.ok && r.reason).toContain('move or remove one');
  });
});
