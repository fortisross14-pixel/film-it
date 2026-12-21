// The post-production desk: plan the week for music, effects and sound, pick who does it and
// the direction they follow, and settle what comes up. Rules live in engine/postwork.ts.

import { useEffect, useState } from 'react';
import type { Dept, Effort, Film, PostPlan, Scene } from '../../engine/types';
import { money } from '../../engine/format';
import type { PostResult } from '../../engine/post';
import { postSummary } from '../../engine/post';
import {
  DEPTS, autoPost, deptCost, describePostFx, directFx, directMusic, hireCrew, postEventById, postEventFx, previewWeek, suggestPlan,
} from '../../engine/postwork';
import {
  composerOf, crewFee, fxCeiling, fxFit, hireableCrews, houseOf, musicCeiling, musicFit, soundCeiling, studioCrew, type CrewKind,
} from '../../engine/postCrews';
import { FX_APPROACHES, MUSIC_STYLES } from '../../engine/data/postCrew';
import { gear, upgradeById } from '../../engine/data/upgrades';
import { play } from '../audio';
import { Hint, Sheet } from './ui';

type Apply = (r: PostResult) => boolean;
const NAME: Record<Dept, string> = { music: '♪ Music', fx: '✦ Visual effects', sound: '◉ Sound' };
const live = (film: Film) => film.scenes.filter((s) => !s.cut);
const stars = (fit: number) => (fit >= 85 ? '★★★' : fit >= 65 ? '★★' : fit >= 45 ? '★' : '');
const avg = (film: Film, m: Record<string, number>) => { const l = live(film); return Math.round(l.reduce((a, s) => a + (m[s.id] ?? 0), 0) / Math.max(1, l.length)); };

/** Work so far, with a mark where this crew tops out. */
function Progress({ label, value, top }: { label: string; value: number; top: number }) {
  return (
    <div className="pd-progress">
      <span>{label}</span>
      <span className="bar" title={`${value} now, up to about ${top} with this crew`}><span style={{ width: `${value}%` }} /><i style={{ left: `${Math.min(99, top)}%` }} /></span>
      <strong>{value}</strong>
    </div>
  );
}

export function WeekPlanner({ film, plan, setPlan, budgetLeft, weeksLeft, onApply }: {
  film: Film; plan: PostPlan; setPlan: (p: PostPlan) => void; budgetLeft: number; weeksLeft: number; onApply: Apply;
}) {
  const w = film.postwork!;
  const idle = DEPTS.every((d) => plan[d].effort === 'off');
  const pre = previewWeek(film, plan);
  const who: Record<Dept, string> = { music: composerOf(film).name, fx: houseOf(film).name, sound: 'Studio sound team' };
  const set = <D extends Dept>(d: D, patch: Partial<PostPlan[D]>) => setPlan({ ...plan, [d]: { ...plan[d], ...patch } });
  const sceneNo = (s: Scene) => film.scenes.indexOf(s) + 1;
  const target = (d: 'fx' | 'sound') => (
    <label className="pd-focus">
      <span className="small muted">Work on</span>
      <select value={live(film).some((s) => s.id === plan[d].target) ? plan[d].target : 'all'} onChange={(e) => set(d, { target: e.target.value })}>
        <option value="all">All scenes, a little each</option>
        {live(film).map((s) => <option key={s.id} value={s.id}>Scene {sceneNo(s)} only ({w[d][s.id] ?? 0} so far)</option>)}
      </select>
    </label>
  );
  const teamWeeks = Math.max(1, Math.min(4, weeksLeft));
  return (
    <>
      <div className="row between">
        <strong>Plan week {w.weeks + 1} of the edit</strong>
        <Hint>Each week, choose who works and how hard. All together is quick but expensive. One at a time is cheaper each week, but the editing crew is paid every week and the deadline keeps coming. The first weeks on something bring the most.</Hint>
      </div>
      {DEPTS.map((d) => (
        <div key={d} className={`card pd-dept d-${d} ${plan[d].effort === 'off' ? 'is-off' : ''}`}>
          <div className="row between"><h3>{NAME[d]}</h3><span className="small muted">{who[d]}</span></div>
          {d === 'music' && <><Progress label="Main theme" value={w.theme} top={musicCeiling(film)} /><Progress label="Big moments" value={w.moments} top={musicCeiling(film)} /></>}
          {d === 'fx' && <Progress label="Average" value={avg(film, w.fx)} top={fxCeiling(film)} />}
          {d === 'sound' && <Progress label="Average" value={avg(film, w.sound)} top={soundCeiling(film)} />}
          <div className="seg" role="group" aria-label={`${NAME[d]} effort`}>
            {(['off', 'steady', 'rush'] as Effort[]).map((e) => (
              <button key={e} className={plan[d].effort === e ? 'on' : ''} aria-pressed={plan[d].effort === e} onClick={() => set(d, { effort: e })}>
                {e}{e !== 'off' && <small>{money(deptCost(film, d, e))}</small>}
              </button>
            ))}
          </div>
          {plan[d].effort !== 'off' && (d === 'music' ? (
            <div className="seg" role="group" aria-label="Music focus">
              <button className={plan.music.focus === 'theme' ? 'on' : ''} title="Lifts every scene a little" onClick={() => set('music', { focus: 'theme' })}>Main theme</button>
              <button className={plan.music.focus === 'moments' ? 'on' : ''} title="Lifts emotional scenes a lot, tense ones a bit" onClick={() => set('music', { focus: 'moments' })}>Big moments</button>
            </div>
          ) : target(d))}
          {plan[d].effort === 'rush' && <p className="small warn">Overtime: faster, but one time in five it goes wrong.</p>}
        </div>
      ))}
      <div className="card pd-forecast">
        <span>This week <strong className={pre.cost > budgetLeft ? 'bad' : ''}>{money(pre.cost)}</strong></span>
        <span>Final cut <strong className={pre.cut > 0 ? 'good' : ''}>{idle ? '–' : pre.cut > 0 ? `about +${pre.cut}` : 'no change'}</strong></span>
      </div>
      {pre.cost > budgetLeft && !idle && <p className="small bad">That is more than the {money(Math.max(0, budgetLeft))} left. Going over costs you with the studio.</p>}
      {weeksLeft <= 0 && <p className="small bad">You are at the deadline: every extra week makes the film late.</p>}
      <div className="row wrap">
        <button onClick={() => setPlan(suggestPlan(film, budgetLeft))}>Suggest a plan</button>
        <button onClick={() => {
          if (confirm(`Let the team run up to ${teamWeeks} week${teamWeeks === 1 ? '' : 's'} with at most ${money(Math.round(budgetLeft * 0.6))}? They settle anything that comes up the safe way.`)) onApply({ ok: true, film: autoPost(film, budgetLeft * 0.6, teamWeeks) });
        }} disabled={budgetLeft <= 0}>Leave it to the team</button>
      </div>
    </>
  );
}

function CrewCard({ film, kind, known, onApply }: { film: Film; kind: CrewKind; known: string[]; onApply: Apply }) {
  const [open, setOpen] = useState(false);
  const cur = kind === 'composer' ? composerOf(film) : houseOf(film);
  const studio = studioCrew(film, kind);
  const names = kind === 'composer' ? MUSIC_STYLES : FX_APPROACHES;
  const nameOf = (id: string) => names.find((x) => x.id === id)!.name.toLowerCase();
  const started = kind === 'composer' ? film.postwork!.theme + film.postwork!.moments > 0 : Object.values(film.postwork!.fx).some((x) => x > 0);
  const g = gear(film.upgrades);
  const more = kind === 'composer' ? (!g.music.includes('composer') ? 'composer' : !g.music.includes('star') ? 'starComposer' : undefined) : !g.polish.includes('pro') ? 'post1' : !g.polish.includes('premium') ? 'post2' : undefined;
  return (
    <div className="card writer-card">
      <div className="row between">
        <div>
          <span className="kicker">{kind === 'composer' ? 'Composer' : 'Effects house'} · {cur.id === studio.id ? 'assigned by the studio' : 'your hire'}</span>
          <h3>{cur.name}</h3>
        </div>
        <span className="writer-q" title="Quality">{cur.quality}</span>
      </div>
      <p className="small muted">Best at {cur.best.map(nameOf).join(' and ')} · weak at {nameOf(cur.weak)}</p>
      <button onClick={() => setOpen(true)}>Change</button>
      {open && (
        <Sheet title={kind === 'composer' ? 'Choose your composer' : 'Choose your effects house'} kicker="The studio's pick is free; hiring your own costs a fee" onClose={() => setOpen(false)}>
          <div className="list">
            {[studio, ...hireableCrews(film, kind, known)].map((c) => {
              const old = known.includes(c.id);
              const fee = c.id === studio.id ? 0 : crewFee(film, kind, c, old);
              return (
                <button key={c.id} className={`list-row pick ${c.id === cur.id ? 'on' : ''}`} onClick={() => {
                  if (c.id === cur.id) return setOpen(false);
                  if (!confirm(`${c.name}${fee ? ` for ${money(fee)}, paid now` : ''}?${started ? ' Part of the work so far will be lost.' : ''}`)) return;
                  if (onApply(hireCrew(film, kind, c.id, old))) setOpen(false);
                }}>
                  <span className="writer-q small-q">{c.quality}</span>
                  <span className="list-main">
                    <strong>{c.name}{c.id === studio.id && <span className="tag">Studio's pick</span>}{old && <span className="tag good">Worked together</span>}</strong>
                    <span className="small muted">Best at {c.best.map(nameOf).join(', ')}</span>
                  </span>
                  <span className={fee ? '' : 'good'}>{fee ? money(fee) : 'Free'}</span>
                </button>
              );
            })}
          </div>
          {more && <p className="small muted">Better names need the {upgradeById(more)?.name} (Shop → Team).</p>}
        </Sheet>
      )}
    </div>
  );
}

/** Who makes the music and effects, and the direction you give them. */
export function CrewDirection({ film, known, onApply }: { film: Film; known: { composer: string[]; house: string[] }; onApply: Apply }) {
  const w = film.postwork!;
  const comp = composerOf(film), house = houseOf(film);
  const style = w.musicStyle ?? comp.best[0], approach = w.fxApproach ?? house.best[0];
  const ask = (begun: boolean) => !begun || confirm('Change direction? Part of the work so far will be lost.');
  return (
    <>
      <CrewCard film={film} kind="composer" known={known.composer} onApply={onApply} />
      <div className="card stack">
        <h3>Style of the score<Hint>★ shows how well it suits the genre. ✎ marks what your composer does best. Both raise how good the music can get.</Hint></h3>
        <div className="topic-chips">
          {MUSIC_STYLES.map((s) => (
            <button key={s.id} className={`topic-chip ${s.id === style ? 'on' : ''}`} title={s.blurb} onClick={() => s.id !== style && ask(w.theme + w.moments > 0) && onApply(directMusic(film, s.id))}>
              {comp.best.includes(s.id) && '✎ '}{s.name}<span className="tc-fit">{stars(musicFit(film, s.id))}</span>
            </button>
          ))}
        </div>
        <p className="small muted">{MUSIC_STYLES.find((s) => s.id === style)!.blurb} The music can reach about <strong>{musicCeiling(film)}</strong>.</p>
      </div>
      <CrewCard film={film} kind="house" known={known.house} onApply={onApply} />
      <div className="card stack">
        <h3>Kind of effects</h3>
        <div className="topic-chips">
          {FX_APPROACHES.map((a) => (
            <button key={a.id} className={`topic-chip ${a.id === approach ? 'on' : ''}`} title={a.blurb} onClick={() => a.id !== approach && ask(Object.values(w.fx).some((x) => x > 0)) && onApply(directFx(film, a.id))}>
              {house.best.includes(a.id) && '✎ '}{a.name}<span className="tc-fit">{stars(fxFit(film, a.id))}</span>
            </button>
          ))}
        </div>
        <p className="small muted">{FX_APPROACHES.find((a) => a.id === approach)!.blurb} The effects can reach about <strong>{fxCeiling(film)}</strong>.</p>
      </div>
    </>
  );
}

export interface WeekReport { week: number; text: string; cost: number; before: number; after: number; scenes: { n: number; before: number; after: number }[] }
export function weekReport(before: Film, after: Film, cost: number): WeekReport {
  const level = after.directorLevel ?? 1;
  const a = postSummary(before, level), b = postSummary(after, level);
  const w = after.postwork!;
  return {
    week: w.weeks, text: w.log[w.log.length - 1]?.text ?? '', cost, before: a.cutQuality, after: b.cutQuality,
    scenes: b.scores.map((s) => ({ n: after.scenes.findIndex((x) => x.id === s.sceneId) + 1, before: a.scores.find((x) => x.sceneId === s.sceneId)?.total ?? 0, after: s.total })),
  };
}

export function WeekReportCard({ r, onClose }: { r: WeekReport; onClose: () => void }) {
  return (
    <div className="card week-result" role="status">
      <div className="row between">
        <span className="kicker">Edit week {r.week} done · −{money(r.cost)}</span>
        <button className="icon ghost-btn small" aria-label="Dismiss" onClick={onClose}>✕</button>
      </div>
      <strong className="wr-text">{r.text}</strong>
      <div className="wr-deltas">
        <span className={`delta ${r.after > r.before ? 'good' : ''}`}>Final cut {r.before} → {r.after}</span>
        {r.scenes.filter((s) => s.after !== s.before).map((s) => <span key={s.n} className="delta good">Scene {s.n}: {s.before} → {s.after}</span>)}
      </div>
    </div>
  );
}

export function PostEventSheet({ film, onChoose }: { film: Film; onChoose: (c: 0 | 1) => void }) {
  const ev = postEventById(film.postwork?.event);
  useEffect(() => { play('event'); }, [ev?.id]);
  if (!ev) return null;
  return (
    <Sheet title={ev.title} kicker="In the editing room" onClose={() => onChoose(1)}>
      <p className="event-text">{ev.text}</p>
      <div className="event-choices">
        {([0, 1] as const).map((c) => (
          <button key={c} className={`event-choice ${c === 0 ? 'primary' : ''}`} onClick={() => onChoose(c)}>
            <strong>{ev.options[c]}</strong>
            <span className="event-fx">{describePostFx(film, postEventFx(ev.id, c), money).map((t) => <span key={t} className="tag">{t}</span>)}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}
