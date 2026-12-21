// The director's story: reputations, genre mastery, titles (pick which perks are active),
// the ambition, and the end-of-career retrospective.

import { useGame, useProfile } from '../store';
import { Sheet, Stat } from './ui';
import { FilmPoster } from './Poster';
import { genreName } from '../../engine/data/genres';
import { audienceScore, criticsScore, money } from '../../engine/format';
import { careerName } from '../../engine/career';
import {
  AMBITIONS, activePerks, ambitionProgress, masteryTier, retrospective, setActiveTitles, titleById, topGenres,
} from '../../engine/reputation';
import { TUNING } from '../../engine/tuning';
import type { Career } from '../../engine/types';

const Meter = ({ label, value }: { label: string; value: number }) => (
  <div className="story-meter">
    <span className="small">{label}</span>
    <span className="bar"><span style={{ width: `${Math.max(2, value)}%` }} /></span>
    <strong className="small">{value}</strong>
  </div>
);

/** Career screen card: who this director is becoming. */
export function StoryCard({ c }: { c: Career }) {
  const p = useProfile();
  const { update } = useGame();
  const genres = topGenres(c).slice(0, 4);
  const active = activePerks(c);
  const amb = ambitionProgress(p, c);
  const toggle = (id: string) => {
    const on = active.includes(id);
    const next = on ? active.filter((t) => t !== id) : [...active, id].slice(-TUNING.titles.maxActive);
    update((x) => setActiveTitles(x, next));
  };
  return (
    <div className="card stack story">
      <div className="section-label">Reputation</div>
      {c.rep ? (
        <>
          <Meter label="Box office" value={c.rep.commercial} />
          <Meter label="Critics" value={c.rep.critical} />
          <Meter label="Reliability" value={c.rep.reliability} />
        </>
      ) : <p className="small muted">Builds with your first film.</p>}

      <div className="section-label">Genres</div>
      {genres.length ? genres.map(({ g, v }) => (
        <Meter key={g} label={`${genreName(g)} · ${masteryTier(v)}`} value={v} />
      )) : <p className="small muted">Each film teaches you its genre. Specialists ({TUNING.mastery.tailoredAt}+) get briefs made for them.</p>}

      <div className="section-label">Titles {c.titles?.length ? <span className="muted">· {TUNING.titles.maxActive} active at a time</span> : null}</div>
      {c.titles?.length ? (
        <div className="title-list">
          {c.titles.map((id) => {
            const t = titleById(id);
            const on = active.includes(id);
            return (
              <button key={id} className={`title-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => toggle(id)}>
                <strong>{t?.name ?? id}</strong>
                <span className="small">{t?.perk}</span>
              </button>
            );
          })}
        </div>
      ) : <p className="small muted">Earned by how you work: hits, festivals, great casts, on-time deliveries, comebacks.</p>}

      {amb && (
        <>
          <div className="section-label">Ambition</div>
          <p className="small"><strong>{amb.def.name}</strong>: {amb.def.text} {amb.done ? '✓ Achieved' : `· ${fmt(amb.def.id, amb.value)} / ${fmt(amb.def.id, amb.goal)}`}</p>
        </>
      )}
    </div>
  );
}

const fmt = (id: string, v: number) => (id === 'titan' ? money(v) : String(v));

/** New-career picker: an optional ambition. */
export function AmbitionPicker({ value, onChange }: { value?: string; onChange: (id?: string) => void }) {
  return (
    <div className="stack">
      <div className="section-label">Ambition <span className="muted">· optional, pays {money(TUNING.ambitionReward)} when reached</span></div>
      <div className="ambition-grid">
        <button className={`list-row pick ${!value ? 'on' : ''}`} onClick={() => onChange(undefined)}>
          <span className="list-main"><strong>No ambition</strong><span className="small muted">Just make films</span></span>
        </button>
        {AMBITIONS.map((a) => (
          <button key={a.id} className={`list-row pick ${value === a.id ? 'on' : ''}`} onClick={() => onChange(a.id)}>
            <span className="list-main"><strong>{a.name}</strong><span className="small muted">{a.text}</span></span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** End-of-career documentary. */
export function RetrospectiveSheet({ c, onClose }: { c: Career; onClose: () => void }) {
  const p = useProfile();
  const r = retrospective(p, c);
  const ending = c.status === 'wrapped' ? `${c.films} films. A complete career.`
    : c.status === 'retired' ? (c.films >= 3 && r.critics >= 60 ? 'Retired on their own terms, at the top.' : 'Retired on their own terms.')
    : c.status === 'fired' ? 'The industry stopped calling. For now.' : 'Still working.';
  return (
    <Sheet title={careerName(c)} kicker="Career retrospective" onClose={onClose} wide footer={<button className="primary" onClick={onClose}>Close</button>}>
      <p className="retro-ending">{ending}</p>
      {r.films.length > 0 && (
        <div className="retro-posters">
          {r.films.map((f) => (
            <span key={f.id} className="retro-poster" title={`${f.title} · ${f.grade ?? ''}`}>
              <FilmPoster film={f} width={84} />
              <span className="small">{f.grade}</span>
            </span>
          ))}
        </div>
      )}
      <div className="stat-row">
        <Stat label="Box office" value={money(r.boxOffice)} />
        <Stat label="Critics" value={criticsScore(r.critics)} />
        <Stat label="Audience" value={audienceScore(r.audience)} />
        <Stat label="Awards" value={`${r.wins} / ${r.nominations}`} />
        <Stat label="Rank" value={`#${r.rank} of ${r.of}`} />
        <Stat label="Legacy" value={`${c.legacy ?? 0} pts`} />
      </div>
      <ul className="retro-list">
        {r.best && <li><strong>Best film:</strong> {r.best.title} ({r.best.grade}, {criticsScore(r.best.results!.criticsRating)} critics)</li>}
        {r.worst && <li><strong>Hardest one:</strong> {r.worst.title} ({r.worst.grade})</li>}
        {r.signature && <li><strong>Signature genre:</strong> {genreName(r.signature.genre)} · {r.signature.tier}</li>}
        {r.collaborators.length > 0 && <li><strong>Favourite actors:</strong> {r.collaborators.map((x) => `${x.name} (${x.films} films)`).join(', ')}</li>}
        {r.titles.length > 0 && <li><strong>Titles:</strong> {r.titles.join(', ')}</li>}
        {(c.milestones ?? []).map((m) => <li key={m}><strong>Record:</strong> {m}</li>)}
        {r.ambition && <li><strong>Ambition:</strong> {r.ambition.name} {r.ambition.done ? '✓ achieved' : '· not reached'}</li>}
      </ul>
    </Sheet>
  );
}
