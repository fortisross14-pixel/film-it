import type { Contract, GenreId } from '../../engine/types';
import { Glyph, type GlyphName } from './GameIcons';
import { ARCHETYPE_NAMES } from '../../engine/contracts';
import { genreName } from '../../engine/data/genres';
import { describeBonus, describeHardReq, money } from '../../engine/format';
import { Calendar, Clapper, Coins } from './Icons';
import { TUNING } from '../../engine/tuning';
import { Details, Difficulty, Hint, SeverityChip } from './ui';
import { reqSeverity } from '../../engine/grade';

const WEIGHT_LABELS = { boxOffice: 'Box office', public: 'Audience', critics: 'Critics', awards: 'Awards' } as const;
const strictLabel = (s: number) => (s > 1.2 ? 'strict' : s < 0.9 ? 'lenient' : 'normal');

const GENRE_GLYPH: Record<GenreId, GlyphName> = {
  action: 'bolt', drama: 'speech', romance: 'romance', comedy: 'comic', thriller: 'target', horror: 'scary', scifi: 'sparkle', fantasy: 'star',
};

/** The genre as a coloured badge: the first thing you read on an offer. */
export function GenreBadge({ c, big }: { c: Contract; big?: boolean }) {
  return (
    <span className={`genre-badge g-${c.genre} ${big ? 'big' : ''}`}>
      <Glyph name={GENRE_GLYPH[c.genre]} size={big ? 22 : 16} />
      {genreName(c.genre)}{c.secondaryGenre && <span className="gb-second"> / {genreName(c.secondaryGenre)}</span>}
    </span>
  );
}

export const contractGenre = (c: Contract) => `${genreName(c.genre)}${c.secondaryGenre ? ' / ' + genreName(c.secondaryGenre) : ''}`;

/** Key numbers as chips (used in list rows and the detail sheet). */
export function ContractFacts({ c }: { c: Contract }) {
  return (
    <span className="facts">
      <span className="fact-chip"><Coins size={16} /> {money(c.budget)}</span>
      <span className="fact-chip"><Calendar size={16} /> {c.deadlineWeeks} wk</span>
      <span className="fact-chip"><Clapper size={16} /> {c.runtime}′ · {c.rating}</span>
    </span>
  );
}

/** The full brief: what is graded, what must be in the film, bonuses, rewards. */
export function ContractDetails({ c }: { c: Contract }) {
  const weights = (Object.entries(c.weights) as [keyof typeof WEIGHT_LABELS, number][]).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]);
  return (
    <div className="stack contract-details">
      <div className="brief-head">
        <GenreBadge c={c} big />
        <span className="brief-studio">{c.studio.name}</span>
      </div>
      <div className="row between">
        <span className="tag">{ARCHETYPE_NAMES[c.archetype]}</span>
        <Difficulty n={c.difficulty} />
      </div>
      <ContractFacts c={c} />
      <div className="reward-row">
        <span><Coins size={18} /> {money(c.rewards.fee)}<Hint>The fee at a C; ×{TUNING.rewards.gradeMult.A} for an A, plus bonuses for box office, ratings and awards. A B earns a {TUNING.talentPacks.casting.name}, an A a {TUNING.talentPacks.star.name}.</Hint></span>
        <span className="muted">Level {c.level}</span>
      </div>

      <section>
        <div className="section-label">Must have</div>
        <ul className="reqs">{c.hardReqs.map((r, i) => <li key={i}>{describeHardReq(r)} <SeverityChip severity={reqSeverity(r)} /></li>)}</ul>
      </section>
      <Details label="How it's graded">
      <section>
        <div className="section-label">Graded on</div>
        <div className="weights">
          {weights.map(([k, w]) => (
            <div key={k} className="weight">
              <span>{WEIGHT_LABELS[k]}</span>
              <span className="bar"><span style={{ width: `${w * 100}%` }} /></span>
              <span className="muted">{Math.round(w * 100)}%</span>
            </div>
          ))}
        </div>
        <p className="small muted">Box office target {money(c.boxOfficeTarget)} · late {strictLabel(c.delivery.late)} · over budget {strictLabel(c.delivery.overBudget)}</p>
      </section>
      {c.bonusGoals.length > 0 && (
        <section>
          <div className="section-label">Bonus</div>
          <ul className="reqs bonus">{c.bonusGoals.map((b, i) => <li key={i}>{describeBonus(b)} <span className="muted">+{b.points}</span></li>)}</ul>
        </section>
      )}
      <p className="small muted">{c.studio.name} · {contractGenre(c)}</p>
      </Details>
    </div>
  );
}
