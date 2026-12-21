import { useMemo, useRef, useState } from 'react';
import { FilmPoster } from '../components/Poster';
import { TitleField } from '../components/TitleField';
import { CharacterSheet } from '../components/CharacterSheet';
import { characterReport, personaLine, promisesFor } from '../../engine/characters';
import { FullScriptView, ScreenwriterPanel } from '../components/Screenwriter';
import { fullScriptStale, scriptScore } from '../../engine/screenplay';
import { LOCKED_MSG, useReview } from '../review';
import type { Beat, Film, RoleType, Scene, Tone } from '../../engine/types';
import { useGame, useProfile } from '../store';
import { directorById } from '../../engine/data/directors';
import { actionById } from '../../engine/data/actions';
import { AXES, TONES, toneById } from '../../engine/data/tones';
import { TOPICS } from '../../engine/data/topics';
import { genreName } from '../../engine/data/genres';
import { describeBeat, describeHardReq, money, ROLE_TYPE_NAMES } from '../../engine/format';
import { ActionBar, Details, Hint, SeverityChip, Sheet, useToast } from '../components/ui';
import { reqSeverity } from '../../engine/grade';
import { Monitor, NleTimeline, Panel, timecode, type Track } from '../components/Nle';
import { ActionBubbles } from '../components/ActionBubbles';
import { Glyph, Medallion, type GlyphName } from '../components/GameIcons';
import { TUNING } from '../../engine/tuning';
import {
  ACTS, ACT_NAMES, DURATIONS, ROLE_TYPES, addBeat, addRole, addScene, availableActions, canAddRole, checkRequirements, fillerShare,
  finishScript, genreTarget, layout, moveScene, placeScene, participants, removeBeat, removeRole, removeScene, sceneCost,
  sceneMinutes, screenTime, scriptBlockers, scriptCost, scriptQuality, setRuntime, setTopic, updateBeat, updateScene,
  type Act, type EditResult,
} from '../../engine/script';

type Apply = (r: EditResult & { removedBeats?: number }) => boolean;

const DEPTH_LABEL = ['no actions', 'shallow', 'ideal', 'good', 'too complex'];

/** Make a beat satisfy its action's target rule (used when the user changes one field). */
function fixBeat(film: Film, beat: Beat): Beat {
  const a = actionById(beat.actionId);
  if (a.target === 'none') return { ...beat, targetId: undefined };
  if (beat.targetId === beat.roleId) beat = { ...beat, targetId: undefined };
  if (a.target === 'required' && !beat.targetId) beat = { ...beat, targetId: film.roles.find((r) => r.id !== beat.roleId)?.id };
  return beat;
}

type ScriptTab = 'story' | 'scenes' | 'writer' | 'check';

export function ScriptEditor() {
  const p = useProfile();
  const { update } = useGame();
  const film = p.activeFilm!;
  const director = directorById(film.directorId);
  const level = film.directorLevel ?? p.directors[film.directorId]?.level ?? 1;
  const [tab, setTab] = useState<ScriptTab>(film.roles.length ? 'scenes' : 'story');
  const [open, setOpen] = useState<string | null>(null);
  const toast = useToast();

  const review = useReview();
  const apply: Apply = (r) => {
    if (review.readOnly) return toast.show(LOCKED_MSG), false;
    if (!r.ok) return toast.show(r.reason), false;
    update((q) => ({ ...q, activeFilm: r.film }));
    if (r.removedBeats) toast.show(`${r.removedBeats} action(s) removed: their topic is gone.`);
    return true;
  };

  const quality = useMemo(() => scriptQuality(film, director, level), [film, director, level]);
  const score = useMemo(() => scriptScore(film, director, level), [film, director, level]);
  const stale = fullScriptStale(film);
  const reqs = checkRequirements(film);
  const blockers = scriptBlockers(film);
  const met = reqs.filter((r) => r.status === 'met').length;
  const scene = film.scenes.find((s) => s.id === open);

  const slots = layout(film);
  const [sel, setSel] = useState<string | undefined>(film.scenes[0]?.id);
  const selScene = film.scenes.find((x) => x.id === sel) ?? film.scenes[0];
  const selIdx = selScene ? slots.findIndex((x) => x.sceneId === selScene.id) : -1;
  const slot = selIdx >= 0 ? slots[selIdx] : undefined;
  const roleName = (id?: string) => film.roles.find((r) => r.id === id)?.name ?? '';
  const select = (id: string) => setSel(id);
  const stepScene = (d: number) => { if (!slots.length) return; const n = slots[(Math.max(0, selIdx) + d + slots.length) % slots.length]; setSel(n.sceneId); };
  const openActs = ACTS.filter((a) => !slots.some((x) => x.act === a));
  /** One button per act without its key scene; pick a tone to write it. */
  const writeAct = (act: Act) => film.roles.length > 0 && film.scenes.length < TUNING.script.maxScenes && openActs.includes(act) && (
    <ActionBubbles
      key={`act${act}`}
      label={`Write ${ACT_NAMES[act]}`}
      primary={act === openActs[0]}
      closeOnPick
      actions={TONES.map((t) => ({
        id: t.id, label: t.name, icon: TONE_GLYPH[t.id],
        highlight: reqs.some((x) => x.req.kind === 'tone' && x.req.tone === t.id && x.status !== 'met'),
        onPick: () => {
          const r = addScene(film, { duration: 'medium', tone: t.id, act });
          if (apply(r) && r.ok && r.sceneId) { setSel(r.sceneId); setOpen(r.sceneId); }
        },
      }))}
    />
  );
  const tracks: Track[] = [{
    id: 'V1', name: 'Key scenes', tall: true, clips: [],
    lane: <Timeline film={film} selected={selScene?.id ?? null} onSelect={(id) => { select(id); }} onApply={apply} bare />,
  }];

  return (
    <>
      <Panel area="props" tabs={[{ id: 'story', label: 'Story' }, { id: 'scenes', label: `Key scenes ${film.scenes.length}/3` }, { id: 'writer', label: `Writer${stale ? ' !' : ''}` }, { id: 'check', label: `Check ${met}/${reqs.length}` }]} tab={tab} onTab={setTab}>
        {tab === 'story' && (
          <>
            <CharactersPanel film={film} onApply={apply} />
            <RuntimeTopicBar film={film} onApply={apply} unlocked={p.unlocks.topics} />
          </>
        )}
        {tab === 'scenes' && (
          film.roles.length === 0 ? (
            <div className="card empty">
              <p>Add your characters first.</p>
              <button className="primary" onClick={() => setTab('story')}>Go to Story</button>
            </div>
          ) : (
            <>
              {ACTS.map((act) => (
                <section key={act} className="act-slot">
                  <h3>{ACT_NAMES[act]} <span className="muted small">{ACT_JOB[act]}</span></h3>
                  <SceneList film={film} act={act} onOpen={(id) => { setSel(id); setOpen(id); }} />
                  {writeAct(act)}
                </section>
              ))}
              <p className="small muted center">One key scene per act<Hint>The screenwriter fills in the rest (Writer tab). Drag a clip on the timeline to another act to swap them.</Hint></p>
            </>
          )
        )}
        {tab === 'writer' && (
          <ScreenwriterPanel film={film} director={director} level={level} workedWith={p.filmography.filter((r) => r.careerId && r.careerId === film.careerId && r.film.writerId).map((r) => r.film.writerId!)} onApply={apply} />
        )}
        {tab === 'check' && <CheckPanel film={film} quality={quality} reqs={reqs} cost={scriptCost(film, director, level)} />}
      </Panel>

      <Monitor
        title={tab === 'writer' && film.fullScript ? 'Full script' : selScene ? `${ACT_NAMES[slot?.act ?? 1]} · key scene` : 'Script'}
        current={timecode(slot?.start ?? 0)}
        duration={timecode(film.runtime)}
        transport={<>
          <button aria-label="Previous key scene" onClick={() => stepScene(-1)}>⏮</button>
          <button className="play" aria-label="Edit this scene" title="Edit this scene" disabled={!selScene} onClick={() => selScene && setOpen(selScene.id)}>✎</button>
          <button aria-label="Next key scene" onClick={() => stepScene(1)}>⏭</button>
        </>}
      >
        {tab === 'writer' && film.fullScript ? (
          <FullScriptView film={film} onEditKey={(id) => { setSel(id); setOpen(id); }} />
        ) : selScene && slot ? (
          <div className="screenplay" onClick={() => setOpen(selScene.id)} role="button" tabIndex={0} aria-label="Edit this scene">
            <div className="sp-head">{ACT_NAMES[slot.act]} · {toneById(selScene.tone).name} · {slot.minutes} min</div>
            {selScene.beats.length === 0 && <p className="sp-empty">Nothing happens yet. Tap to write this scene.</p>}
            {selScene.beats.map((b, i) => (
              <p key={i} className="sp-action">{describeBeat(roleName(b.roleId), b.actionId, b.targetId ? roleName(b.targetId) : undefined)}.</p>
            ))}
            {participants(selScene).length > 0 && <p className="sp-char">{participants(selScene).map(roleName).join(', ')}</p>}
          </div>
        ) : (
          <div className="slate">
            <strong>{film.roles.length ? 'No key scenes yet' : 'Fade in…'}</strong>
            <span>{film.roles.length ? 'Three acts, one key scene each' : 'Add your characters in Story first'}</span>
            {openActs[0] && writeAct(openActs[0])}
          </div>
        )}
      </Monitor>

      <Panel area="side" title="Brief">
        <div className="side-poster"><FilmPoster film={film} width={180} /></div>
        <TitleField film={film} onApply={apply} />
        <Requirements reqs={reqs} />
        <div className="icon-stats">
          <span title="Script score"><Glyph name="book" size={16} /> {score.total}</span>
          <span title="Runtime"><Glyph name="clock" size={16} /> {film.runtime}′</span>
        </div>
      </Panel>

      <NleTimeline
        runtime={film.runtime}
        tracks={tracks}
        playhead={slot?.start}
        sequence={`${film.title} · script`}
        markers={[{ at: film.runtime * 0.25, label: 'Act II' }, { at: film.runtime * 0.75, label: 'Act III' }]}
      />

      {scene && (
        <SceneSheet
          key={scene.id}
          film={film}
          scene={scene}
          level={level}
          onApply={apply}
          onClose={() => setOpen(null)}
        />
      )}
      {toast.node}

      <div className="nle-status">
      <ActionBar>
        <button className="bar-stat" onClick={() => setTab('check')}>
          <span className="kicker">Script</span><strong>{score.total}</strong>
        </button>
        <button className="bar-stat" onClick={() => setTab('check')}>
          <span className="kicker">Must-haves</span><strong className={met < reqs.length ? 'bad' : 'good'}>{met}/{reqs.length}</strong>
        </button>
        <button
          className="primary grow"
          disabled={blockers.length > 0}
          title={blockers[0]}
          onClick={() => {
            const missing = reqs.filter((r) => r.status === 'missing').length;
            if (missing && !confirm(`${missing} must-have(s) missing. Lock anyway?`)) return;
            apply(finishScript(film, director, level));
          }}
        >
          {blockers.length ? blockers[0] : 'Lock script ›'}
        </button>
      </ActionBar>
      </div>
    </>
  );
}

function CheckPanel({ film, quality, reqs, cost }: { film: Film; quality: ReturnType<typeof scriptQuality>; reqs: ReturnType<typeof checkRequirements>; cost: number }) {
  const target = genreTarget(film).target;
  return (
    <>
      <Requirements reqs={reqs} />
      <div className="card">
        <div className="row between">
          <h3>Key scenes quality</h3>
          <span className="big">{quality.total}</span>
        </div>
        {quality.notes[0] && <p className="small">{quality.notes[0]}</p>}
        {quality.ceiling < 100 && <p className="small muted">Ceiling {quality.ceiling} with this director</p>}
        <Details>
        {(['fit', 'depth', 'structure', 'characters', 'coherence', 'pacing'] as const).map((k) => (
          <div key={k} className="weight">
            <span>{k[0].toUpperCase() + k.slice(1)}</span>
            <span className="bar"><span style={{ width: `${quality[k]}%` }} /></span>
            <span className="muted">{quality[k]}</span>
          </div>
        ))}
        {quality.directorBonus !== 0 && <p className="small">Director {quality.directorBonus > 0 ? '+' : ''}{quality.directorBonus}</p>}
        {quality.notes.length > 1 && <ul className="reqs small muted">{quality.notes.slice(1, 4).map((n) => <li key={n}>{n}</li>)}</ul>}
        <h3>Feel <span className="muted small">· ▮ = what {genreName(film.contract.genre)} fans expect</span></h3>
        {AXES.map((ax) => (
          <div key={ax.id} className="axis">
            <div className="row between small"><span className="muted">{ax.low}</span><strong>{ax.name}</strong><span className="muted">{ax.high}</span></div>
            <span className="bar axis-bar"><span style={{ width: `${quality.profile[ax.id]}%` }} /><i className="target" style={{ left: `${target[ax.id]}%` }} /></span>
          </div>
        ))}
        <p className="small muted">Filler {Math.round(fillerShare(film) * 100)}% · script cost {money(cost)}</p>
        </Details>
      </div>
    </>
  );
}

const ACT_JOB: Record<Act, string> = { 1: 'who they are', 2: 'what goes wrong', 3: 'how it ends' };

function SceneList({ film, act, onOpen }: { film: Film; act: Act; onOpen: (id: string) => void }) {
  const slots = layout(film).filter((x) => x.act === act);
  if (!slots.length) return null;
  const roleName = (id?: string) => film.roles.find((r) => r.id === id)?.name ?? '';
  return (
    <div className="list">
      {slots.map((sl) => {
        const s = film.scenes.find((x) => x.id === sl.sceneId)!;
        const clash = s.beats.some((b) => !actionById(b.actionId).tones.includes(s.tone));
        return (
          <button key={s.id} className={`list-row scene-row t-border-${s.tone}`} onClick={() => onOpen(s.id)}>
            <span className="list-main">
              <strong>{s.beats.length ? s.beats.map((b) => describeBeat(roleName(b.roleId), b.actionId)).join(' · ') : 'Empty key scene: add actions'}</strong>
              <span className="small muted">
                <span className={`tone-dot t-${s.tone}`} /> {toneById(s.tone).name} · {sl.minutes} min
                {clash && <span className="bad"> · tone clash</span>}
              </span>
            </span>
            <span aria-hidden="true">›</span>
          </button>
        );
      })}
    </div>
  );
}

export function Requirements({ reqs }: { reqs: ReturnType<typeof checkRequirements> }) {
  return (
    <div className="card">
      <h3>Must-haves <span className={`tag ${reqs.every((c) => c.status === 'met') ? 'good' : ''}`}>{reqs.filter((c) => c.status === 'met').length}/{reqs.length}</span></h3>
      {reqs.some((c) => c.status === 'missing') && <p className="small muted">A missed one costs studio score: −{TUNING.requirements.penalty.essential} essential (and caps the grade at C), −{TUNING.requirements.penalty.major} major, −{TUNING.requirements.penalty.preferred} preferred.</p>}
      <ul className="checklist">
        {reqs.filter((c) => c.status !== 'met').map((c, i) => (
          <li key={i} className={c.status}>
            <span className="mark">{c.status === 'missing' ? '✗' : '…'}</span>
            {describeHardReq(c.req)} <SeverityChip severity={reqSeverity(c.req)} />
            {c.detail && <span className="muted small"> · {c.detail}</span>}
          </li>
        ))}
      </ul>
      {reqs.some((c) => c.status === 'met') && (
        <Details label="Done">
          <ul className="checklist">{reqs.filter((c) => c.status === 'met').map((c, i) => <li key={i} className="met"><span className="mark">✓</span>{describeHardReq(c.req)}</li>)}</ul>
        </Details>
      )}
    </div>
  );
}

const ROLE_GLYPH: Record<RoleType, GlyphName> = { main: 'hero', villain: 'villain', coVillain: 'coVillain', romanticInterest: 'romance', comicRelief: 'comic', supporting: 'supporting' };
const TONE_GLYPH: Record<Tone, GlyphName> = { happy: 'happy', sad: 'sad', thrill: 'thrill', calm: 'calm', romantic: 'romantic', scary: 'scary' };

/** The cast as tokens; one "Add a character" button pops the roles you can add (the brief's needs pulse). */
function CharactersPanel({ film, onApply }: { film: Film; onApply: Apply }) {
  const st = screenTime(film);
  const [open, setOpen] = useState<string | null>(null);
  const locked = useReview().readOnly;
  const role = film.roles.find((r) => r.id === open);
  const drop = (r: Film['roles'][number]) => {
    if (st[r.id] && !confirm(`Remove ${r.name}? Their actions are removed from every scene.`)) return;
    setOpen(null);
    onApply(removeRole(film, r.id));
  };
  const needed = new Set<RoleType>(['main', ...film.contract.hardReqs.flatMap((r) => (r.kind === 'role' ? [r.roleType] : []))]);
  const have = new Set(film.roles.map((r) => r.type));
  return (
    <div className="card characters-card">
      {film.roles.length > 0 && (
        <div className="role-tokens">
          {film.roles.map((r, i) => {
            const rep = characterReport(film, r);
            return (
              <button key={r.id} className="role-token on deal" style={{ ['--i' as string]: i }} onClick={() => !locked && setOpen(r.id)} aria-label={`Shape ${r.name}`}>
                <Medallion name={ROLE_GLYPH[r.type]} size={52} tone={r.type === 'villain' || r.type === 'coVillain' ? 'dark' : 'gold'} />
                <strong>{r.name}</strong>
                <span className={`rt-sub ${st[r.id] ? '' : 'bad'}`}>{ROLE_TYPE_NAMES[r.type]} · {st[r.id] ?? 0}′</span>
                {rep.flat
                  ? <span className="rt-cta">{locked ? 'Flat character' : 'Who are they? ›'}</span>
                  : <><span className="rt-who">{personaLine(r)}</span><span className="bar rt-bar" title={`Character ${rep.score}/100`}><span style={{ width: `${rep.score}%` }} /></span></>}
              </button>
            );
          })}
        </div>
      )}
      <ActionBubbles
        label={film.roles.length ? 'Add a character' : 'Add your hero'}
        primary={film.roles.length === 0}
        actions={ROLE_TYPES.map((t: RoleType) => ({
          id: t, label: ROLE_TYPE_NAMES[t], icon: ROLE_GLYPH[t], disabled: !canAddRole(film, t),
          highlight: needed.has(t) && !have.has(t), badge: needed.has(t) && !have.has(t) ? 'needed' : undefined,
          onPick: () => onApply(addRole(film, t)),
        }))}
      />
      {role && <CharacterSheet film={film} role={role} onApply={onApply} onClose={() => setOpen(null)} onRemove={() => drop(role)} />}
    </div>
  );
}

const fitStars = (fit: number) => (fit >= 85 ? '★★★' : fit >= 65 ? '★★' : fit >= 45 ? '★' : '');

function RuntimeTopicBar({ film, unlocked, onApply }: { film: Film; unlocked: string[]; onApply: Apply }) {
  const [rt, setRt] = useState(String(film.runtime));
  const commit = (v: number) => setRt(String(onApply(setRuntime(film, v)) ? v : film.runtime));
  const ok = Math.abs(film.runtime - film.contract.runtime) <= film.contract.runtimeTolerance;
  const pick = (id?: string) => {
    const r = setTopic(film, id, unlocked);
    if (r.ok && r.removedBeats && !confirm(`${r.removedBeats} topic action(s) will be removed. Continue?`)) return;
    onApply(r);
  };
  const topics = [...TOPICS.filter((t) => unlocked.includes(t.id))].sort((a, b) => b.genreFit[film.contract.genre] - a.genreFit[film.contract.genre]);
  return (
    <div className="card stack">
      <div className="runtime-row">
        <span className="field-label"><Glyph name="clock" size={18} /> Runtime</span>
        <button aria-label="5 minutes shorter" onClick={() => commit(film.runtime - 5)}>−</button>
        <input className="num" aria-label="Runtime in minutes" value={rt} onChange={(e) => setRt(e.target.value)} onBlur={() => commit(Number(rt))} onKeyDown={(e) => e.key === 'Enter' && commit(Number(rt))} />
        <button aria-label="5 minutes longer" onClick={() => commit(film.runtime + 5)}>+</button>
        <span className={`tag ${ok ? 'good' : 'bad'}`}><Glyph name="target" size={14} /> {film.contract.runtime}′</span>
      </div>
      <div>
        <span className="field-label">Topic<Hint>A topic that suits the genre lifts the script; ★ shows how well it fits {film.contract.genre}. Topic packs add new actions and sets.</Hint></span>
        <div className="topic-chips">
          <button className={`topic-chip ${!film.topicId ? 'on' : ''}`} onClick={() => pick(undefined)}>None</button>
          {topics.map((t) => (
            <button key={t.id} className={`topic-chip ${film.topicId === t.id ? 'on' : ''}`} onClick={() => pick(t.id)}>
              {t.name}<span className="tc-fit">{fitStars(t.genreFit[film.contract.genre])}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The script as one long film strip: scenes are frames you drag along it; empty film is filler. */
function Timeline({ film, selected, onSelect, onApply, bare }: {
  film: Film; selected: string | null; onSelect: (id: string) => void; onApply: Apply; bare?: boolean;
}) {
  const slots = layout(film);
  const ref = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ id: string; grab: number; minute: number; moved: boolean } | null>(null);
  const pct = (m: number) => `${(m / film.runtime) * 100}%`;
  const minuteAt = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * film.runtime;
  };
  const roleName = (id?: string) => film.roles.find((r) => r.id === id)?.name ?? '';
  return (
    <div className={bare ? 'strip-bare' : 'card strip-card'}>
      {!bare && <div className="strip-acts">
        <span style={{ width: '25%' }}>Act I</span>
        <span style={{ width: '50%' }}>Act II</span>
        <span style={{ width: '25%' }}>Act III</span>
      </div>}
      <div className="filmstrip" ref={ref}>
        <div className="act-line" style={{ left: '25%' }} />
        <div className="act-line" style={{ left: '75%' }} />
        {ACTS.filter((a) => !slots.some((x) => x.act === a)).map((a) => <span key={a} className="act-empty" style={{ left: `${[0, 25, 75][a - 1]}%`, width: `${[25, 50, 25][a - 1]}%` }}>{ACT_NAMES[a]}: not written</span>)}
        {slots.map((sl, i) => {
          const s = film.scenes.find((x) => x.id === sl.sceneId)!;
          const dragging = drag?.id === s.id;
          const left = dragging ? Math.max(0, Math.min(film.runtime - sl.minutes, Math.round(drag.minute - drag.grab))) : sl.start;
          const first = s.beats[0];
          const who = participants(s).map((id) => film.roles.find((r) => r.id === id)).filter(Boolean);
          return (
            <button
              key={s.id}
              className={`frame t-${s.tone} ${selected === s.id ? 'selected' : ''} ${dragging ? 'dragging' : ''}`}
              style={{ left: pct(left), width: pct(sl.minutes) }}
              aria-label={`Scene ${i + 1}, ${toneById(s.tone).name}, starts at minute ${sl.start}, act ${sl.act}. Arrow keys move it.`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                const m = minuteAt(e.clientX);
                setDrag({ id: s.id, grab: m - sl.start, minute: m, moved: false });
              }}
              onPointerMove={(e) => {
                if (drag?.id !== s.id) return;
                const m = minuteAt(e.clientX);
                setDrag({ ...drag, minute: m, moved: drag.moved || Math.abs(m - drag.minute) > 0.5 });
              }}
              onPointerUp={() => {
                if (drag?.id === s.id && drag.moved) onApply(placeScene(film, s.id, drag.minute - drag.grab));
                onSelect(s.id);
                setDrag(null);
              }}
              onPointerCancel={() => setDrag(null)}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                onApply(placeScene(film, s.id, sl.start + (e.shiftKey ? 5 : 1) * (e.key === 'ArrowLeft' ? -1 : 1)));
                onSelect(s.id);
              }}
            >
              <span className="frame-num">{i + 1}</span>
              <span className="frame-tone">{toneById(s.tone).name}</span>
              <span className="frame-name">{first ? describeBeat(roleName(first.roleId), first.actionId) : 'No action yet'}</span>
              <span className="frame-cast">{who.map((r) => <span key={r!.id} className="initial" title={r!.name}>{r!.name.replace(/^The /, '')[0]}</span>)}</span>
              <span className="frame-min">{dragging ? `@${left}′` : `${sl.minutes}′`}</span>
            </button>
          );
        })}
      </div>
      {!bare && <div className="ticks">
        {Array.from({ length: Math.floor(film.runtime / 10) + 1 }, (_, i) => i * 10).map((m) => <span key={m} style={{ left: pct(m) }}>{m}</span>)}
      </div>}
    </div>
  );
}

function SceneSheet({
  film, scene, level, onApply, onClose,
}: { film: Film; scene: Scene; level: number; onApply: Apply; onClose: () => void }) {
  const actions = availableActions(film);
  const inBeats = new Set(participants({ ...scene, others: [] }));
  const n = scene.beats.length;
  const act = layout(film).find((l) => l.sceneId === scene.id)?.act;
  const director = directorById(film.directorId);
  const setBeat = (i: number, patch: Partial<Beat>) => onApply(updateBeat(film, scene.id, i, fixBeat(film, { ...scene.beats[i], ...patch })));
  const others = film.roles.filter((r) => !inBeats.has(r.id));
  const promises = promisesFor(film, scene).slice(0, 3);

  return (
    <Sheet
      title={`${ACT_NAMES[act ?? 1]} · key scene`}
      kicker={`${sceneMinutes(scene.duration, film.runtime)} min · ${money(sceneCost(scene, director, level, film.contract.budget))}`}
      onClose={onClose}
      footer={<>
        <button className="danger icon" aria-label="Delete scene" onClick={() => { onApply(removeScene(film, scene.id)); onClose(); }}>🗑</button>
        <button className="icon" aria-label="Move an act earlier" disabled={act === 1} onClick={() => onApply(moveScene(film, scene.id, -1))}>◀</button>
        <button className="icon" aria-label="Move an act later" disabled={act === 3} onClick={() => onApply(moveScene(film, scene.id, 1))}>▶</button>
        <button className="primary grow" onClick={onClose}>Done</button>
      </>}
    >
      <div className="section-label">Length</div>
      <div className="seg">
        {DURATIONS.map((d) => (
          <button key={d} className={scene.duration === d ? 'on' : ''} onClick={() => onApply(updateScene(film, scene.id, { duration: d }))}>{d}</button>
        ))}
      </div>
      <div className="section-label">Tone</div>
      <div className="chip-grid">
        {TONES.map((t) => (
          <button key={t.id} className={`tone-btn t-${t.id} ${scene.tone === t.id ? 'on' : ''}`} onClick={() => onApply(updateScene(film, scene.id, { tone: t.id }))}>{t.name}</button>
        ))}
      </div>

      <div className="section-label">Actions · {DEPTH_LABEL[Math.min(n, 4)]} <span className="muted">(2 is ideal)</span></div>
      {scene.beats.map((b, i) => {
        const a = actionById(b.actionId);
        const clash = !a.tones.includes(scene.tone);
        return (
          <div key={i} className={`beat2 ${clash ? 'clash' : ''}`}>
            <select value={b.roleId} onChange={(e) => setBeat(i, { roleId: e.target.value })} aria-label="Who">
              {film.roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <select value={b.actionId} onChange={(e) => setBeat(i, { actionId: e.target.value })} aria-label="Does">
              {actions.map((x) => <option key={x.id} value={x.id}>{x.verb}{x.climax ? ' ★' : ''}</option>)}
            </select>
            {a.target !== 'none' && (
              <select value={b.targetId ?? ''} onChange={(e) => setBeat(i, { targetId: e.target.value || undefined })} aria-label={a.prep || 'Target'}>
                {a.target === 'optional' && <option value="">{a.prep || 'with'} nobody</option>}
                {film.roles.filter((r) => r.id !== b.roleId).map((r) => <option key={r.id} value={r.id}>{a.prep ? `${a.prep} ` : ''}{r.name}</option>)}
              </select>
            )}
            <button className="icon ghost-btn" aria-label="Remove action" onClick={() => onApply(removeBeat(film, scene.id, i))}>✕</button>
            {clash && <span className="small bad">Clashes with a {toneById(scene.tone).name.toLowerCase()} tone</span>}
          </div>
        );
      })}
      {n < 4 && (
        <button className="wide" onClick={() => {
          const roleId = film.roles.find((r) => r.type === 'main')?.id ?? film.roles[0].id;
          onApply(addBeat(film, scene.id, fixBeat(film, { roleId, actionId: 'plans' })));
        }}>+ Action</button>
      )}

      {promises.length > 0 && (
        <div className="promises small"><strong>Still to show</strong><ul>{promises.map((x) => <li key={x}>{x}</li>)}</ul></div>
      )}

      {others.length > 0 && (
        <>
          <div className="section-label">Also in the scene</div>
          <div className="chip-grid">
            {others.map((r) => {
              const on = scene.others.includes(r.id);
              return (
                <button key={r.id} className={`chip-btn ${on ? 'on' : ''}`} aria-pressed={on}
                  onClick={() => onApply(updateScene(film, scene.id, { others: on ? scene.others.filter((x) => x !== r.id) : [...scene.others, r.id] }))}>
                  {on ? '✓ ' : ''}{r.name}
                </button>
              );
            })}
          </div>
        </>
      )}
    </Sheet>
  );
}
