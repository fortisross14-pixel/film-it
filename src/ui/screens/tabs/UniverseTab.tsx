import { useMemo, useState } from 'react';
import { useProfile } from '../../store';
import { FEATS, sortUniverse, universeDirectors, universeFilms, UNIVERSE_SORT_LABEL, type UniverseSort } from '../../../engine/universe';
import { audienceScore, criticsScore, money } from '../../../engine/format';
import { GENRE_IDS, genreName } from '../../../engine/data/genres';
import { Tabs } from '../../components/ui';
import type { GenreId } from '../../../engine/types';

/** The whole industry: your directors and films ranked against everyone else's. */
export function UniverseTab() {
  const p = useProfile();
  const [view, setView] = useState<'goals' | 'directors' | 'films'>('goals');
  const [key, setKey] = useState<UniverseSort>('boxOffice');
  const [genre, setGenre] = useState<GenreId | 'all'>('all');
  const [mineOnly, setMineOnly] = useState(false);
  const directors = useMemo(() => universeDirectors(p), [p]);
  const films = useMemo(() => universeFilms(p), [p]);
  const keys: UniverseSort[] = view === 'directors' ? ['boxOffice', 'awards', 'critics', 'audience', 'films', 'legacy'] : ['boxOffice', 'awards', 'critics', 'audience'];
  const sortKey = keys.includes(key) ? key : 'boxOffice';
  const value = (x: { boxOffice: number; wins: number; nominations: number; critics: number; audience: number; films?: number; legacy?: number }) =>
    sortKey === 'boxOffice' ? money(x.boxOffice) : sortKey === 'awards' ? `${x.wins} won · ${x.nominations} noms` : sortKey === 'critics' ? criticsScore(x.critics)
      : sortKey === 'audience' ? `${audienceScore(x.audience)}/10` : sortKey === 'films' ? `${x.films} films` : `${x.legacy} pts`;
  const dRows = sortUniverse(directors, sortKey).map((d, i) => ({ d, rank: i + 1 })).filter(({ d }) => !mineOnly || d.ours);
  const fRows = sortUniverse(films.filter((f) => genre === 'all' || f.genre === genre), sortKey).map((f, i) => ({ f, rank: i + 1 })).filter(({ f }) => !mineOnly || f.ours);
  return (
    <div className="stack universe">
      <p className="small muted">Your directors and films (gold) ranked against the rest of the industry. Records here add to a director's legacy.</p>
      <Tabs tabs={[{ id: 'goals', label: 'Goals', badge: p.feats?.length || undefined }, { id: 'directors', label: 'Directors' }, { id: 'films', label: 'Films' }]} value={view} onChange={setView} />
      {view === 'goals' && <Goals />}
      {view !== 'goals' && <Tabs tabs={keys.map((k) => ({ id: k, label: UNIVERSE_SORT_LABEL[k] }))} value={sortKey} onChange={setKey} label="Sort by" />}
      {view !== 'goals' && <div className="row wrap universe-filters">
        {view === 'films' && (
          <select value={genre} onChange={(e) => setGenre(e.target.value as GenreId | 'all')} aria-label="Genre">
            <option value="all">All genres</option>
            {GENRE_IDS.map((g) => <option key={g} value={g}>{genreName(g)}</option>)}
          </select>
        )}
        <label className="small"><input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} /> Only mine</label>
      </div>}
      <div className="list leaderboard">
        {view === 'directors' && dRows.map(({ d, rank }) => (
          <div key={d.name + (d.careerId ?? '')} className={`list-row static lb-row ${d.ours ? 'ours' : ''}`}>
            <span className={`rank rank-${rank}`}>{rank}</span>
            <span className="list-main">
              <strong>{d.name}</strong>
              <span className="small muted">{d.films} film{d.films === 1 ? '' : 's'}{d.best ? ` · best: ${d.best}` : ''}</span>
            </span>
            <span className="lb-value">{value(d)}</span>
          </div>
        ))}
        {view === 'films' && fRows.slice(0, mineOnly ? 500 : 100).map(({ f, rank }) => (
          <div key={f.id} className={`list-row static lb-row ${f.ours ? 'ours' : ''}`}>
            <span className={`rank rank-${rank}`}>{rank}</span>
            <span className="list-main">
              <strong>{f.title}</strong>
              <span className="small muted">{genreName(f.genre)} · {f.director}{f.grade ? ` · grade ${f.grade}` : ''}</span>
            </span>
            <span className="lb-value">{value({ ...f, films: 1 })}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The ultimate achievements of this universe: who got there first. */
function Goals() {
  const p = useProfile();
  const got = new Map((p.feats ?? []).map((f) => [f.id, f]));
  const groups = [...new Set(FEATS.map((f) => f.group))];
  return (
    <div className="stack">
      <p className="small muted">The ultimate achievements of this universe. Each one is held forever by the first director to reach it. {got.size} of {FEATS.length} done.</p>
      <div className="feat-grid">
        {groups.map((g) => (
          <div key={g} className="card feat-group">
            <span className="kicker">{g}</span>
            {FEATS.filter((f) => f.group === g).map((f) => {
              const h = got.get(f.id);
              return (
                <div key={f.id} className={`feat ${h ? 'done' : ''}`}>
                  <span className="feat-mark">{h ? '★' : '☆'}</span>
                  <span>
                    <strong>{f.name}</strong>
                    <span className="small muted">{h ? `${h.film} · ${h.director}` : 'Not yet'}</span>
                  </span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
