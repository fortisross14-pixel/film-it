import { setPersona } from '../src/engine/characters';
import { newProfile, startFilm } from '../src/engine/profile';
import type { Beat, Contract, Film } from '../src/engine/types';
import { generateContract } from '../src/engine/contracts';
import { createRng } from '../src/engine/rng';
import { directorById } from '../src/engine/data/directors';
import {
  addBeat, addRole, addScene, availableActions, placeScene, beatDepth, checkRequirements, fillerShare, finishScript, layout, moveScene,
  participants, removeBeat, removeRole, removeScene, renameRole, screenTime, scriptBlockers, scriptCost, scriptProfile,
  scriptQuality, setRuntime, setTopic, updateBeat, updateScene, type EditResult,
} from '../src/engine/script';

const ok = (r: EditResult): Film => {
  if (!r.ok) throw new Error(r.reason);
  return r.film;
};

function filmFor(overrides: Partial<Contract> = {}): Film {
  const p = newProfile('T', 11);
  const c = { ...generateContract(createRng(4), 1, { archetype: 'crowd', genre: 'drama' }), rating: 'PG-13' as const, secondaryGenre: undefined, ...overrides };
  p.contractBoard = [c];
  const r = startFilm(p, c.id, 'starterA');
  if (!r.ok) throw new Error(r.reason);
  return r.profile.activeFilm!;
}

/** Main (role1), Villain (role2), Romantic interest (role3). */
function withCast(f = filmFor()): Film {
  return ok(addRole(ok(addRole(ok(addRole(f, 'main')), 'villain')), 'romanticInterest'));
}

function scene(f: Film, duration: 'short' | 'medium' | 'long', tone: Film['scenes'][0]['tone'], beats: Beat[], others: string[] = []): Film {
  const r = addScene(f, { duration, tone });
  let g = ok(r);
  const id = (r as { sceneId: string }).sceneId;
  for (const b of beats) g = ok(addBeat(g, id, b));
  if (others.length) g = ok(updateScene(g, id, { others }));
  return g;
}

/** A dramatic story: one key scene per act. */
function dramaScript(): Film {
  let f = withCast(filmFor({ runtime: 100 }));
  f = ok(setRuntime(f, 100));
  f = ok(setTopic(f, 'romantic', ['romantic']));
  f = scene(f, 'medium', 'happy', [{ roleId: 'role1', actionId: 'celebrates', targetId: 'role3' }, { roleId: 'role3', actionId: 'dances', targetId: 'role1' }]);
  f = scene(f, 'long', 'thrill', [{ roleId: 'role2', actionId: 'fightsAndWins', targetId: 'role1' }, { roleId: 'role3', actionId: 'declaresLove', targetId: 'role2' }]);
  f = scene(f, 'long', 'sad', [{ roleId: 'role3', actionId: 'breaksUp', targetId: 'role2' }, { roleId: 'role1', actionId: 'dies' }]);
  return f;
}

describe('characters', () => {
  it('enforces role limits and billing', () => {
    let f = filmFor();
    f = ok(addRole(f, 'main'));
    expect(f.roles[0]).toMatchObject({ type: 'main', billing: 'lead', name: 'The Hero' });
    expect(addRole(f, 'main').ok).toBe(false);
    f = ok(addRole(ok(addRole(f, 'supporting')), 'supporting'));
    expect(addRole(f, 'supporting').ok).toBe(false);
    f = ok(renameRole(f, 'role1', 'Jack'));
    expect(f.roles[0].name).toBe('Jack');
  });
  it('removing a role removes its beats and dangling targets', () => {
    let f = withCast();
    f = scene(f, 'short', 'thrill', [{ roleId: 'role2', actionId: 'fights', targetId: 'role1' }, { roleId: 'role1', actionId: 'escapes', targetId: 'role2' }], ['role3']);
    f = ok(removeRole(f, 'role2'));
    expect(f.scenes[0].beats).toEqual([{ roleId: 'role1', actionId: 'escapes', targetId: undefined }]);
    f = ok(removeRole(f, 'role3'));
    expect(f.scenes[0].others).toEqual([]);
  });
});

describe('scenes and beats', () => {
  it('allows exactly one key scene per act', () => {
    let f = withCast(filmFor({ runtime: 100 }));
    const r = addScene(f, { act: 3, duration: 'long' });
    f = ok(r);
    expect(layout(f)[0].act).toBe(3);
    expect(addScene(f, { act: 3 }).ok).toBe(false);
    f = ok(addScene(ok(addScene(f, { duration: 'long' })), { duration: 'long' }));
    expect(layout(f).map((x) => x.act)).toEqual([1, 2, 3]);
    expect(addScene(f, { duration: 'short' }).ok).toBe(false);
  });
  it('every length fits its act at every runtime', () => {
    for (let rt = 60; rt <= 180; rt++) for (const d of ['short', 'medium', 'long'] as const) {
      let f = ok(setRuntime(withCast(), rt));
      for (let i = 0; i < 3; i++) f = ok(addScene(f, { duration: 'short' }));
      for (const x of f.scenes) f = ok(updateScene(f, x.id, { duration: d }));
      for (let i = 0; i < 3; i++) f = ok(placeScene(f, f.scenes[i].id, layout(f)[i].start + (i - 1) * 3));
      const l = layout(ok(setRuntime(f, Math.min(180, rt + 7))));
      expect(l.map((x) => x.act)).toEqual([1, 2, 3]);
      for (let i = 1; i < 3; i++) expect(l[i].start).toBeGreaterThanOrEqual(l[i - 1].start + l[i - 1].minutes);
    }
  });
  it('validates beats', () => {
    let f = ok(addScene(withCast(), {}));
    const id = f.scenes[0].id;
    expect(addBeat(f, id, { roleId: 'role2', actionId: 'fights' }).ok).toBe(false); // needs target
    expect(addBeat(f, id, { roleId: 'role2', actionId: 'fights', targetId: 'role2' }).ok).toBe(false); // self
    expect(addBeat(f, id, { roleId: 'role1', actionId: 'dies', targetId: 'role2' }).ok).toBe(false); // no target
    expect(addBeat(f, id, { roleId: 'role1', actionId: 'duels', targetId: 'role2' }).ok).toBe(false); // topic
    f = ok(addBeat(f, id, { roleId: 'role2', actionId: 'fights', targetId: 'role1' }));
    f = ok(updateBeat(f, id, 0, { roleId: 'role2', actionId: 'threatens', targetId: 'role1' }));
    expect(f.scenes[0].beats[0].actionId).toBe('threatens');
    expect(ok(removeBeat(f, id, 0)).scenes[0].beats).toHaveLength(0);
  });
  it('filters actions by rating and topic', () => {
    const pg = withCast(filmFor({ rating: 'PG' }));
    expect(availableActions(pg).some((a) => a.id === 'kills')).toBe(false);
    const med = ok(setTopic(pg, 'medieval', ['medieval']));
    expect(availableActions(med).some((a) => a.id === 'duels')).toBe(true);
    let f = scene(med, 'short', 'thrill', [{ roleId: 'role1', actionId: 'duels', targetId: 'role2' }]);
    const r = setTopic(f, undefined, []);
    expect(r.ok && r.removedBeats).toBe(1);
    f = ok(r);
    expect(f.scenes[0].beats).toHaveLength(0);
  });
  it('slides a scene inside its act; another act means a move or a swap', () => {
    const f = dramaScript();
    const l = layout(f);
    expect(l.map((x) => x.minutes)).toEqual([18, 25, 25]);
    expect(fillerShare(f)).toBeCloseTo(0.32, 2);
    const [a, b, c] = f.scenes.map((x) => x.id);
    expect(layout(ok(placeScene(f, a, 0)))[0].start).toBe(0);
    expect(layout(ok(placeScene(f, b, 48)))[1].start).toBe(48);
    // Dropped in an act that has a scene: they swap.
    expect(ok(placeScene(f, a, 50)).scenes.map((x) => x.id)).toEqual([b, a, c]);
    expect(ok(moveScene(f, c, -1)).scenes.map((x) => x.id)).toEqual([a, c, b]);
    expect(moveScene(f, a, -1).ok).toBe(false);
    // An empty act: it just moves there.
    const gap = ok(removeScene(f, b));
    expect(layout(ok(moveScene(gap, a, 1))).map((x) => x.act)).toEqual([2, 3]);
  });
  it('runtime changes keep every scene in its act', () => {
    const l = layout(ok(setRuntime(dramaScript(), 121)));
    expect(l.map((x) => x.act)).toEqual([1, 2, 3]);
    expect(l[2].start + l[2].minutes).toBeLessThanOrEqual(121);
  });
  it('computes participants and screen time', () => {
    const f = dramaScript();
    expect(participants(f.scenes[1]).sort()).toEqual(['role1', 'role2', 'role3']);
    expect(screenTime(f)).toEqual({ role1: 68, role2: 50, role3: 68 });
    expect(scriptCost(f)).toBeGreaterThan(0);
  });
});

describe('quality', () => {
  it('rates depth by beat count: 1 shallow, 2 ideal, 3 good, 4 too complex', () => {
    const mk = (n: number) => ({ beats: Array.from({ length: n }, () => ({ roleId: 'r', actionId: 'argues', targetId: 'x' })) }) as never;
    expect(beatDepth(mk(1))).toBeLessThan(beatDepth(mk(3)));
    expect(beatDepth(mk(2))).toBe(100);
    expect(beatDepth(mk(4))).toBeLessThan(beatDepth(mk(3)));
  });
  it('a well-built drama with real characters scores well', () => {
    let f = dramaScript();
    f = ok(setPersona(f, 'role1', { trait: 'tormented', arc: 'falls' }));
    f = ok(setPersona(f, 'role3', { trait: 'tender', arc: 'falls', bond: 'lover' }));
    f = ok(setPersona(f, 'role2', { trait: 'ruthless', arc: 'steadfast', bond: 'nemesis' }));
    const q = scriptQuality(f);
    expect(q.structure).toBeGreaterThanOrEqual(80);
    expect(q.depth).toBeGreaterThan(80);
    expect(q.total).toBeGreaterThan(70);
    const p = scriptProfile(f);
    expect(p.humor).toBeLessThan(50); // a sad film
  });
  it('the same script fits drama better than comedy', () => {
    const drama = scriptQuality(dramaScript()).fit;
    const asComedy = scriptQuality({ ...dramaScript(), contract: { ...dramaScript().contract, genre: 'comedy' } }).fit;
    expect(drama).toBeGreaterThan(asComedy);
  });
  it('punishes thin scripts', () => {
    const f = scene(withCast(), 'short', 'calm', [{ roleId: 'role1', actionId: 'plans' }]);
    const q = scriptQuality(f);
    expect(q.total).toBeLessThan(45);
    expect(q.notes).toContain('Act III needs a climax action (★)');
  });
  it('director affinity shifts quality', () => {
    const f = dramaScript();
    expect(scriptQuality(f, directorById('starterA')).total).toBeGreaterThan(scriptQuality(f, directorById('starterB')).total);
  });
});

describe('requirements & finish', () => {
  it('checks hard requirements live', () => {
    let f = filmFor({
      runtime: 100,
      hardReqs: [
        { kind: 'runtime', target: 100, tolerance: 5 },
        { kind: 'role', roleType: 'villain' },
        { kind: 'tone', tone: 'sad', count: 1 },
        { kind: 'action', actionId: 'declaresLove' },
        { kind: 'leadStarPower', min: 60 },
      ],
    });
    f = ok(setRuntime(f, 100));
    expect(checkRequirements(f).map((c) => c.status)).toEqual(['met', 'missing', 'missing', 'missing', 'pending']);
    const g = { ...dramaScript(), contract: f.contract };
    expect(checkRequirements(g).map((c) => c.status)).toEqual(['met', 'met', 'met', 'met', 'pending']);
  });
  it('needs a key scene in every act to lock', () => {
    const f = scene(withCast(), 'short', 'calm', [{ roleId: 'role1', actionId: 'plans' }]);
    expect(scriptBlockers(f)).toEqual(["Write Act II's key scene", "Write Act III's key scene"]);
    const h = scene(f, 'short', 'thrill', [{ roleId: 'role1', actionId: 'escapes' }]);
    const g = scene(h, 'long', 'sad', [{ roleId: 'role1', actionId: 'dies' }]);
    expect(scriptBlockers(g)).toEqual([]);
    const done = ok(finishScript(dramaScript()));
    expect(done.phase).toBe('casting');
    expect(done.ledger[0]).toMatchObject({ label: 'Script', phase: 'script' });
    expect(finishScript(done).ok).toBe(false);
  });
});

import { FOCUSES, STYLES, currentWriter, fullScriptStale, guidanceFit, hireWriter, hireableWriters, sceneWriting, scriptScore, studioWriter, writeFullScript, writerChoice, writerFee } from '../src/engine/screenplay';
import { writerById } from '../src/engine/data/writers';

describe('screenwriter (full script from key scenes)', () => {
  it('fits guidance to the genre; the writer on their own picks a decent but not the best choice', () => {
    const f = dramaScript();
    const best = [...FOCUSES].sort((a, b) => guidanceFit(f, b.id, 'classic').focus - guidanceFit(f, a.id, 'classic').focus)[0].id;
    const w = writerChoice(f);
    expect(w.focus).not.toBe(best);
    expect(STYLES.map((s) => s.id)).toContain(w.style);
  });
  it('writes a deterministic full script containing every key scene in order', () => {
    const f = dramaScript();
    const a = ok(writeFullScript(f, 'emotion', 'naturalistic'));
    const b = ok(writeFullScript(f, 'emotion', 'naturalistic'));
    expect(a.fullScript).toEqual(b.fullScript);
    const keys = a.fullScript!.scenes.filter((s) => s.key !== undefined).map((s) => s.key);
    expect(keys).toEqual(f.scenes.map((_, i) => i));
    expect(a.fullScript!.scenes.length).toBeGreaterThan(f.scenes.length);
    expect(a.fullScript!.scenes.every((s) => s.heading && s.lines.length)).toBe(true);
  });
  it('goes out of date when a key scene changes', () => {
    const a = ok(writeFullScript(dramaScript(), 'emotion', 'naturalistic'));
    expect(fullScriptStale(a)).toBe(false);
    const edited = ok(removeBeat(a, a.scenes[0].id, 0));
    expect(fullScriptStale(edited)).toBe(true);
  });
  it('scores 40% key scenes + 40% writing + 10% focus + 10% style, and good guidance beats bad', () => {
    const f = dramaScript();
    const good = scriptScore(f, undefined, 1, { focus: 'emotion', style: 'naturalistic' });
    const bad = scriptScore(f, undefined, 1, { focus: 'action', style: 'pulpy' });
    expect(good.keyScenes).toBe(scriptQuality(f).total);
    expect(good.total).toBe(Math.round(good.keyScenes * 0.4 + good.writing * 0.4 + good.focus * 0.1 + good.style * 0.1));
    expect(good.total).toBeGreaterThan(bad.total);
  });
  it('locking writes the full script if missing or stale and stores the blended score', () => {
    const f = dramaScript();
    const done = ok(finishScript(f));
    expect(done.fullScript).toBeDefined();
    expect(done.scriptQuality).toBe(scriptScore(f).total);
    const guided = ok(writeFullScript(f, 'emotion', 'naturalistic'));
    const stale = ok(removeBeat(guided, guided.scenes[0].id, 0));
    const locked = ok(finishScript(stale));
    expect(locked.fullScript!.focus).toBe('emotion');
    expect(fullScriptStale({ ...locked, phase: 'script' })).toBe(false);
  });
});

describe('screenwriters', () => {
  it('the studio assigns a writer by level; you can hire a better one for a fee', () => {
    const f = dramaScript();
    const studio = studioWriter(f);
    expect(studioWriter(f)).toBe(studio);
    const pool = hireableWriters(f);
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every((x) => x.quality <= studio.quality + 18)).toBe(true);
    const best = pool[0];
    const fee = writerFee(f, best);
    expect(fee).toBeGreaterThan(0);
    expect(writerFee(f, best, true)).toBeLessThan(fee);
    const hired = ok(hireWriter(f, best.id, fee));
    expect(currentWriter(hired).id).toBe(best.id);
    expect(currentWriter(ok(hireWriter(hired, undefined)))).toBe(studio);
    const locked = ok(finishScript(hired));
    expect(locked.writerId).toBe(best.id);
    expect(locked.ledger.some((e) => e.label.startsWith('Screenwriter') && e.amount === fee)).toBe(true);
  });
  it('scene writing rewards quality and the writer\'s feel for tone and style', () => {
    const f = dramaScript();
    const elena = writerById('elenaSubtext')!, ted = writerById('tedLoglines')!;
    const sad = { tone: 'sad' as const };
    expect(sceneWriting(f, sad, elena, 'naturalistic')).toBeGreaterThan(sceneWriting(f, sad, ted, 'naturalistic'));
    expect(sceneWriting(f, sad, elena, 'naturalistic')).toBeGreaterThan(sceneWriting(f, sad, elena, 'pulpy'));
    expect(sceneWriting(f, { tone: 'sad' }, elena, 'dark')).toBeGreaterThan(sceneWriting(f, { tone: 'happy' }, elena, 'dark'));
  });
  it('a better writer raises the script score and makes the old draft out of date', () => {
    const f = ok(writeFullScript(dramaScript(), 'emotion', 'naturalistic'));
    const top = ok(hireWriter(f, 'elenaSubtext', 100));
    expect(fullScriptStale(top)).toBe(true);
    expect(scriptScore(top).total).toBeGreaterThan(scriptScore(ok(hireWriter(f, 'tedLoglines', 10))).total);
  });
  it('the writer on their own picks their favourite style', () => {
    const f = ok(hireWriter(dramaScript(), 'louFadein', 10));
    expect(writerChoice(f).style).toBe('dark');
  });
});
