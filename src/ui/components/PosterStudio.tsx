import { TitleField } from './TitleField';
import type { Film, MarketingLevel } from '../../engine/types';
import { gear } from '../../engine/data/upgrades';
import { FilmPoster } from './Poster';
import { Face } from './Face';
import { Popcorn, Ticket } from './Icons';
import { money } from '../../engine/format';
import { RELEASES, releaseId, releasePlan, setRelease } from '../../engine/marketing';
import {
  effectiveBoxOfficeTarget, marketingLevel, marketingSpend, posterOf, posterScore,
  requestMarketing, type MarketingResult,
} from '../../engine/marketing';
import type { FilmRecord } from '../../engine/types';
import { TUNING } from '../../engine/tuning';

const starTag = (sp: number) => (sp >= TUNING.poster.superstarAt ? 'Superstar' : sp >= TUNING.poster.starAt ? 'Star' : sp < TUNING.poster.nobodyBelow ? 'Unknown' : 'Known');

export function PosterStudio({ film, history, onApply }: { film: Film; history: FilmRecord[]; onApply: (r: MarketingResult) => boolean }) {
  const d = posterOf(film);
  const score = posterScore(film, history, d);
  const billed = film.roles.filter((r) => r.actor && (d.billing[r.id] ?? 'hidden') !== 'hidden');

  return (
    <div className="card poster-studio">
      <h3 className="panel-title small-title">🖼 The poster</h3>
      <div className="poster-studio-grid">
        <div className="poster-preview">
          <FilmPoster film={film} width={250} />
          <p className="small muted">Made by {film.contract.studio.name}'s marketing team. It's how audiences will remember the film.</p>
        </div>
        <div className="poster-controls">
          <TitleField film={film} onApply={onApply} />
          <div className="poster-score">
            <span className="big">{score.total}</span>
            <span className="small">Poster score<br /><span className="muted">adds buzz and opening weekend · stars on the cast make it sell</span></span>
          </div>
          {(['style', 'title', 'billing', 'faces'] as const).map((k) => (
            <div key={k} className="weight"><span>{k[0].toUpperCase() + k.slice(1)}</span><span className="bar"><span style={{ width: `${score[k]}%` }} /></span><span className="muted">{score[k]}</span></div>
          ))}
          {billed.length > 0 && (
            <>
              <div className="section-label">On the poster</div>
              {billed.map((r) => (
                <div key={r.id} className="billing-row">
                  <Face actor={r.actor!} size={32} />
                  <span className="billing-name"><strong>{r.actor!.name}</strong><span className="small muted">{starTag(r.actor!.starPower)} · ★{r.actor!.starPower}</span></span>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const LEVEL_TEXT: Record<MarketingLevel, { name: string; what: string }> = {
  cut: { name: 'Reduced', what: 'Smaller box office, but the studio lowers its target.' },
  standard: { name: 'Standard', what: 'The studio’s planned campaign.' },
  push: { name: 'Big push', what: 'Much bigger box office and a small awards campaign — the studio expects more.' },
};

export function MarketingCard({ film, onApply }: { film: Film; onApply: (r: MarketingResult) => boolean }) {
  const level = marketingLevel(film);
  return (
    <div className="card marketing">
      <h3 className="panel-title small-title"><Popcorn size={22} /> Marketing</h3>
      <p>Studio campaign: <strong>{money(marketingSpend(film))}</strong> · {LEVEL_TEXT[level].name}</p>
      <p className="small"><Ticket size={16} /> Box office target <strong>{money(effectiveBoxOfficeTarget(film))}</strong>{effectiveBoxOfficeTarget(film) !== film.contract.boxOfficeTarget && <span className="muted"> (was {money(film.contract.boxOfficeTarget)})</span>}</p>
      <p className="small muted">{LEVEL_TEXT[level].what}</p>
      <div className="row">
        {(['cut', 'standard', 'push'] as const).filter((l) => l !== level).map((l) => {
          const locked = !gear(film.upgrades).marketing.includes(l);
          return (
            <button key={l} disabled={locked} className={l === 'push' ? 'primary' : ''} onClick={() => onApply(requestMarketing(film, l))}>
              {locked ? '🔒 ' : ''}{l === 'push' ? 'Ask for more' : l === 'cut' ? 'Ask to reduce' : 'Back to standard'} · 1 week
            </button>
          );
        })}
      </div>
      {!gear(film.upgrades).marketing.includes('push') && <p className="small muted">Pushing a film needs the Marketing department (Shop → Team).</p>}
      <ReleasePicker film={film} onApply={onApply} />
    </div>
  );
}

const pct = (x: number) => `${x >= 1 ? '+' : '−'}${Math.round(Math.abs(x - 1) * 100)}%`;

/** Release plan: free to change during the edit. */
function ReleasePicker({ film, onApply }: { film: Film; onApply: (r: MarketingResult) => boolean }) {
  const cur = releaseId(film);
  return (
    <div className="release stack">
      <div className="section-label">Release plan</div>
      <div className="release-grid">
        {RELEASES.map((r) => {
          const plan = releasePlan({ ...film, release: r.id });
          const fx = [
            plan.opening !== 1 && `Opening ${pct(plan.opening)}`,
            plan.target !== 1 && `Target ${pct(plan.target)}`,
            plan.critics && `Critics ${plan.critics > 0 ? '+' : ''}${plan.critics}`,
            plan.awards > 0 && 'More award noms',
            plan.awards < 0 && 'Fewer award noms',
          ].filter(Boolean) as string[];
          return (
            <button key={r.id} title={r.what} className={`list-row pick release-row ${cur === r.id ? 'on' : ''}`} aria-pressed={cur === r.id}
              onClick={() => cur !== r.id && onApply(setRelease(film, r.id))}>
              <span className="list-main">
                <strong>{r.name}</strong>
                {cur === r.id && <span className="small muted">{r.what}</span>}
                {fx.length > 0 && <span className="release-fx">{fx.map((t) => <span key={t} className="tag">{t}</span>)}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
