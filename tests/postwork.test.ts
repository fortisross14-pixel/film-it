import { postProfile } from './helpers';
import type { Film, PostPlan } from '../src/engine/types';
import { postSummary, setCut, type PostResult } from '../src/engine/post';
import {
  IDLE, POST_EVENTS, autoPost, decidePostEvent, deptCost, directFx, directMusic, editCrewCost, hireCrew, lockCut, openPost, planCost, postEventFx, previewWeek, suggestPlan, workWeek,
} from '../src/engine/postwork';
import { composerOf, crewFee, fxCeiling, hireableCrews, houseOf, musicCeiling, studioCrew } from '../src/engine/postCrews';
import { COMPOSERS, FX_HOUSES, MUSIC_STYLES } from '../src/engine/data/postCrew';
import { TUNING } from '../src/engine/tuning';
import { spent } from '../src/engine/script';
import { weeksUsed } from '../src/engine/shooting';
import { compactFilm } from '../src/engine/save';
import { awardDrivers } from '../src/engine/awards';
import { runPremiere } from '../src/engine/premiere';

const okF = (r: PostResult): Film => { if (!r.ok) throw new Error(r.reason); return r.film; };
const film = (genre: 'thriller' | 'drama' | 'scifi' = 'scifi') => openPost(postProfile(genre).activeFilm!);
const all: PostPlan = { music: { effort: 'steady', focus: 'theme' }, fx: { effort: 'steady', target: 'all' }, sound: { effort: 'steady', target: 'all' } };
const only = (p: Partial<PostPlan>): PostPlan => ({ ...IDLE, ...p });

describe('a week of post', () => {
  it('costs the planned money and one week, and improves the cut', () => {
    const f = film();
    const cost = planCost(f, all);
    const g = okF(workWeek(f, all));
    expect(spent(g) - spent(f)).toBe(cost);
    expect(weeksUsed(g)).toBe(weeksUsed(f) + 1);
    expect(postSummary(g).cutQuality).toBeGreaterThan(postSummary(f).cutQuality);
    expect(workWeek(f, IDLE).ok).toBe(false);
  });
  it('trades money for time: side by side saves weeks of editing crew, one by one costs less a week', () => {
    const f = film();
    expect(planCost(f, all)).toBeGreaterThan(planCost(f, only({ fx: all.fx })));
    expect(3 * editCrewCost(f)).toBeGreaterThan(planCost(f, all) - (deptCost(f, 'music', 'steady') + deptCost(f, 'fx', 'steady') + deptCost(f, 'sound', 'steady')));
    expect(deptCost(f, 'fx', 'rush')).toBeGreaterThan(deptCost(f, 'fx', 'steady') * 1.5);
    const rush = only({ fx: { effort: 'rush', target: 'all' } });
    expect(previewWeek(f, rush).cut).toBeGreaterThanOrEqual(previewWeek(f, only({ fx: all.fx })).cut);
  });
  it('gains shrink week after week and never pass the ceiling', () => {
    let f = film();
    const seen: number[] = [0];
    for (let i = 0; i < 8; i++) { f = decidePostEvent(okF(workWeek(f, only({ music: all.music }))), 1); f = { ...f, postwork: { ...f.postwork!, eventsSeen: ['x', 'y'] } }; seen.push(f.postwork!.theme); }
    expect(seen[1] - seen[0]).toBeGreaterThan(seen[8] - seen[7]);
    expect(seen[3]).toBeLessThanOrEqual(musicCeiling(f) + 12); // an event may have added a little
  });
  it('focusing on one scene moves only that scene, further', () => {
    const f = film(), id = f.scenes[0].id;
    const one = okF(workWeek(f, only({ fx: { effort: 'steady', target: id } }))).postwork!.fx;
    const spread = okF(workWeek(f, only({ fx: all.fx }))).postwork!.fx;
    expect(one[id]).toBeGreaterThan(spread[id]);
    expect(Object.keys(one)).toEqual([id]);
    expect(Object.keys(spread)).toHaveLength(f.scenes.length);
  });
  it('is the same week when replayed from a save', () => {
    const f = film();
    expect(workWeek(f, all)).toEqual(workWeek(f, all));
  });
});

describe('crews and direction', () => {
  it('the studio assigns, you can hire within your upgrades', () => {
    const f = { ...film(), upgrades: [] };
    expect(composerOf(f).quality).toBeLessThan(TUNING.postwork.tierAt[0]);
    expect(hireCrew(f, 'composer', 'johnFanfare').ok).toBe(false);
    const pick = hireableCrews(f, 'house')[0];
    const g = okF(hireCrew(f, 'house', pick.id));
    expect(houseOf(g).id).toBe(pick.id);
    expect(spent(g) - spent(f)).toBe(crewFee(f, 'house', pick));
    expect(crewFee(f, 'house', pick, true)).toBeLessThan(crewFee(f, 'house', pick));
    expect(houseOf(okF(hireCrew(g, 'house', studioCrew(f, 'house').id))).id).toBe(studioCrew(f, 'house').id);
  });
  it('the right direction raises what they can reach; changing it later loses some work', () => {
    const f = film('drama');
    const by = MUSIC_STYLES.map((s) => musicCeiling(f, s.id));
    expect(Math.max(...by) - Math.min(...by)).toBeGreaterThan(10);
    const g = okF(workWeek(f, all));
    const other = MUSIC_STYLES.find((s) => s.id !== composerOf(g).best[0])!.id;
    expect(okF(directMusic(g, other)).postwork!.theme).toBeLessThan(g.postwork!.theme);
    expect(okF(directMusic(g, composerOf(g).best[0])).postwork!.theme).toBe(g.postwork!.theme);
  });
  it('heavy digital effects hurt a drama; invisible ones do not', () => {
    const f = film('drama');
    const load = (x: Film): Film => ({ ...x, postwork: { ...x.postwork!, fx: Object.fromEntries(x.scenes.map((s) => [s.id, 80])) } });
    expect(postSummary(load(okF(directFx(f, 'digital')))).overproduction).toBeGreaterThan(5);
    expect(postSummary(load(okF(directFx(f, 'invisible')))).overproduction).toBe(0);
  });
  it('every style has a composer and every crew id is unique', () => {
    for (const s of MUSIC_STYLES) expect(COMPOSERS.some((c) => c.best.includes(s.id))).toBe(true);
    expect(new Set([...COMPOSERS, ...FX_HOUSES].map((c) => c.id)).size).toBe(COMPOSERS.length + FX_HOUSES.length);
    expect(fxCeiling(film())).toBeLessThanOrEqual(100);
  });
});

describe('events, hand-over and the lock', () => {
  it('every event has effects for its options and can be settled', () => {
    for (const e of POST_EVENTS) {
      expect(TUNING.postwork.events[e.id]).toHaveLength(2);
      const f = okF(workWeek(film(), all));
      const g = decidePostEvent({ ...f, postwork: { ...f.postwork!, event: e.id } }, 0);
      expect(g.postwork!.event).toBeUndefined();
      expect(g.postwork!.eventsSeen).toContain(e.id);
      expect(g.calendar.postWeeks - f.calendar.postWeeks).toBe(postEventFx(e.id, 0).weeks ?? 0);
    }
  });
  it('the team stays within the money and weeks it is given', () => {
    const f = film();
    const g = autoPost(f, 3000, 3);
    expect(g.postwork!.weeks).toBeLessThanOrEqual(4);
    expect(postSummary(g).cutQuality).toBeGreaterThan(postSummary(f).cutQuality);
    expect(suggestPlan(f, 0)).toEqual(IDLE);
  });
  it('lock: nothing more to pay after weekly work, one week if nothing was done', () => {
    const f = film();
    const worked = okF(workWeek(f, all));
    const g = okF(lockCut({ ...worked, postwork: { ...worked.postwork!, event: undefined } }));
    expect(g.phase).toBe('premiere');
    expect(spent(g)).toBe(spent(worked));
    expect(weeksUsed(okF(lockCut(f)))).toBe(weeksUsed(f) + 1);
  });
  it('a finished film keeps its scores in the save, and its music and effects can win awards', () => {
    const p = postProfile('scifi');
    const f = okF(lockCut(autoPost(openPost(p.activeFilm!), 1e6, 4)));
    const d = awardDrivers(f, { critics: 70, audience: 70 });
    expect(d.vfx!.v).toBeGreaterThan(20);
    expect(d.score!.v).toBeGreaterThan(10);
    const r = runPremiere({ ...p, activeFilm: f });
    expect(r.ok).toBe(true);
    const done = { ...f, phase: 'done' as const };
    expect(postSummary(compactFilm(done)).cutQuality).toBe(postSummary(done).cutQuality);
  });
  it('an old save in the edit drops its unpaid picks and moves to weekly work', () => {
    const raw = { ...postProfile('scifi').activeFilm!, music: 'star' as const };
    const f = openPost(raw);
    expect(f.music).toBe('none');
    expect(spent(f)).toBe(spent(raw));
    expect(openPost({ ...raw, phase: 'done' }).music).toBe('star');
    expect(okF(setCut(f, f.scenes[0].id, true)).postwork).toBeDefined();
  });
});
