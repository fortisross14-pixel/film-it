import { useEffect, useState } from 'react';
import type { Film, FilmResults } from '../../engine/types';
import type { AwardEntry } from '../../engine/awards';
import { Laurels, Trophy, Star } from './Icons';
import { art } from '../art';
import { play } from '../audio';

const ODDS: Record<AwardEntry['odds'], { label: string; cls: string }> = {
  favourite: { label: 'Favourite', cls: 'odds-fav' },
  contender: { label: 'Contender', cls: 'odds-con' },
  longshot: { label: 'Long shot', cls: 'odds-long' },
  out: { label: 'Not in the race', cls: 'odds-out' },
};

/**
 * The awards season in three steps: the buzz (where the film stands in every category),
 * the nominations, and the ceremony, one envelope at a time. `all` shows everything at once.
 */
export function AwardsNight({ film, r, active, all }: { film: Film; r: FilmResults; active: boolean; all: boolean }) {
  const all_ = r.awardSeason ?? [];
  const reels = all_.filter((e) => e.show === 'genre');
  const season = all_.filter((e) => e.show !== 'genre');
  const noms = season.filter((e) => e.nominated);
  const festivals = r.nominations.filter((n) => n.startsWith('Festival'));
  // With Golden Reels: step 0 = the reels, then the academy (offset 1).
  // Academy: buzz, nominations, then one envelope per nomination.
  const off = reels.length ? 1 : 0;
  const [step, setStep] = useState(0);
  const last = off + 1 + noms.length;
  const raw = all ? last : step;
  const onReels = off === 1 && raw === 0;
  const s = Math.max(0, raw - off);
  const opened = Math.max(0, s - 1);
  const reelWins = reels.filter((e) => e.won).length;
  const next = noms[opened];
  useEffect(() => {
    if (all || step - off < 2) return;
    play(noms[step - off - 2]?.won ? 'fanfare' : 'shutter');
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!active) {
    return (
      <div className="card awards-row">
        <span className="awards-label"><Laurels size={70}><span className="kicker">Awards</span></Laurels></span>
        <span className="muted">The awards season starts after the run…</span>
      </div>
    );
  }
  // Old films (before the season existed): a plain list.
  if (!season.length) {
    return (
      <div className="card awards-row">
        <span className="awards-label"><Laurels size={70}><span className="kicker">Awards</span></Laurels></span>
        {r.nominations.length === 0 ? <span className="muted">No nominations this year.</span> : r.nominations.map((n) => (
          <span key={n} className="award"><strong>{n}</strong>{r.wins.includes(n) && <span className="chip win"><Trophy size={14} /> Winner</span>}</span>
        ))}
      </div>
    );
  }
  const wins = noms.slice(0, opened).filter((e) => e.won).length;
  return (
    <div className="card awards-night">
      <div className="row between wrap">
        <span className="awards-label"><Laurels size={60}><span className="kicker">Awards</span></Laurels> <strong className="small">{film.title}</strong></span>
        <span className="small muted">
          {onReels ? 'The Golden Reels: the genre awards' : s === 0 ? 'The academy: the buzz before the nominations' : s === 1 ? `${noms.length} nomination${noms.length === 1 ? '' : 's'}` : `Ceremony · ${wins} win${wins === 1 ? '' : 's'} of ${noms.length}`}
        </span>
      </div>
      {festivals.length > 0 && (
        <p className="small">{festivals.map((f) => <span key={f} className={`chip odds-con ${r.wins.includes(f) ? 'win' : ''}`}>{f.replace('Festival: ', '')}{r.wins.includes(f) ? ' · winner' : ' · selected'}</span>)}</p>
      )}
      {onReels ? (
        <div className="award-grid">
          {reels.map((e) => (
            <div key={e.name} className={`award-cell ${e.won ? 'winner reveal' : e.nominated ? 'nominee' : 'passed'}`}>
              <strong>{e.name.replace('Golden Reel: ', '').split(':')[0]}</strong>
              {e.person && <span className="small">{e.person}</span>}
              {e.won ? <span className="chip win">★ Golden Reel</span> : e.nominated ? <span className="small muted" title={e.nominees.join(' · ')}>Nominated · won by {e.winner}</span> : <span className="small muted">Not nominated</span>}
            </div>
          ))}
        </div>
      ) : (
      <div className="award-grid">
        {season.map((e) => {
          const idx = noms.indexOf(e);
          const revealed = e.nominated && idx < opened;
          return (
            <div key={e.id} className={`award-cell ${s >= 1 ? (e.nominated ? 'nominee' : 'passed') : ''} ${revealed ? (e.won ? 'winner reveal' : 'lost reveal') : ''}`}>
              <strong>{e.name.split(':')[0]}</strong>
              {e.person && <span className="small">{e.person}</span>}
              {s === 0 && <span className={`chip ${ODDS[e.odds].cls}`}>{ODDS[e.odds].label}</span>}
              {s >= 1 && !e.nominated && <span className="small muted">Not nominated</span>}
              {s >= 1 && e.nominated && !revealed && <span className="chip odds-con"><Star size={12} /> Nominated</span>}
              {revealed && (e.won
                ? <span className="chip win"><img src={art('trophy')} alt="" className="trophy-mini" style={{ width: 14, height: 14, objectFit: 'contain' }} /> Winner</span>
                : <span className="small muted" title={e.nominees.join(' · ')}>Won by {e.winner}</span>)}
            </div>
          );
        })}
      </div>
      )}
      {!onReels && reels.length > 0 && <p className="small muted">Golden Reels: {reelWins ? `${reelWins} won` : 'no wins'} of {reels.filter((e) => e.nominated).length} nominations.</p>}
      {raw < last && (
        <div className="row">
          {onReels && <button className="primary" onClick={() => setStep(1)}>On to the academy awards ▶</button>}
          {!onReels && s === 0 && <button className="primary" onClick={() => setStep(off + 1)}>Announce the nominations ▶</button>}
          {!onReels && s >= 1 && next && <button className="primary" onClick={() => setStep(raw + 1)}>Open the envelope: {next.name.split(':')[0]} ▶</button>}
          <button onClick={() => setStep(last)}>Reveal all awards</button>
        </div>
      )}
      {!onReels && s >= 1 && noms.length === 0 && <p className="muted small">No nominations this year. {season.some((e) => e.odds === 'longshot' || e.odds === 'contender') ? 'It was close in places.' : ''}</p>}
      {raw === last && noms.length > 0 && (
        <p className="small"><Trophy size={14} /> <strong>{wins ? `${wins} award${wins === 1 ? '' : 's'}` : 'No wins'}</strong> from {noms.length} nomination{noms.length === 1 ? '' : 's'}{wins >= 5 ? ' — a sweep!' : ''}</p>
      )}
    </div>
  );
}
