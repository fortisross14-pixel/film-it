// The production outlook: the shared forecast (engine/forecast.ts) as a pill in the top bar and
// a sheet with the details. The deciding fact (expected studio grade) comes first and large;
// numbers come as ranges, never exact, so uncertainty stays honest.

import { useMemo, useState } from 'react';
import type { Film, Profile } from '../../engine/types';
import { forecast, type Forecast } from '../../engine/forecast';
import { audienceScore, money } from '../../engine/format';
import { Details, SeverityChip, Sheet } from './ui';

export const useForecast = (p: Profile, film: Film | undefined): Forecast | undefined =>
  useMemo(() => {
    if (!film || film.results) return undefined;
    try {
      return forecast(p, film);
    } catch {
      return undefined;
    }
  }, [p, film]);

export const gradeRange = (f: Forecast) => (f.grade.best === f.grade.worst ? f.grade.likely : `${f.grade.worst}–${f.grade.best}`);
const tone = (g: string) => (g === 'A' || g === 'B' ? 'good' : g === 'D' || g === 'F' ? 'bad' : '');

/** Top-bar pill: "Outlook C–B ⚠". Opens the sheet. */
export function OutlookPill({ f }: { f: Forecast }) {
  const [open, setOpen] = useState(false);
  const high = f.risks.filter((r) => r.level === 'high').length;
  return (
    <>
      <button className={`hud-pill outlook-pill ${tone(f.grade.likely)}`} title="Production outlook: what the studio is likely to think, and the risks" onClick={() => setOpen(true)}>
        Outlook <strong>{gradeRange(f)}</strong>{high > 0 && <span className="bad" aria-label={`${high} serious risks`}> ⚠{high}</span>}
      </button>
      {open && <OutlookSheet f={f} onClose={() => setOpen(false)} />}
    </>
  );
}

export function OutlookSheet({ f, onClose }: { f: Forecast; onClose: () => void }) {
  const over = f.budget.projected - f.budget.budget;
  return (
    <Sheet title="Production outlook" kicker={`Forecast · certainty ${f.certainty}`} onClose={onClose}>
      <div className="outlook-head">
        <span className="kicker">Studio verdict, likely</span>
        <strong className={`outlook-grade ${tone(f.grade.likely)}`}>{f.grade.likely}</strong>
        <span className="small muted">range {f.grade.worst} to {f.grade.best}</span>
      </div>
      <div className="outlook-grid">
        <OutRow k="Budget" v={`${money(f.budget.projected)} of ${money(f.budget.budget)}`} bad={over > 0} sub={over > 0 ? `${money(over)} over` : `${money(-over)} to spare`} />
        <OutRow k="Delivery" v={`Week ${f.schedule.projected} of ${f.schedule.deadline}`} bad={f.schedule.spare < 0} sub={f.schedule.spare < 0 ? `${-f.schedule.spare} wk late` : `${f.schedule.spare} wk spare`} />
        <OutRow k="Contract" v={`${f.reqs.met}/${f.reqs.total} met`} bad={f.reqs.missing.length > 0} sub={f.reqs.pending ? `${f.reqs.pending} checked later` : undefined} />
        <OutRow k="Audience" v={`${audienceScore(f.audience[0])}–${audienceScore(f.audience[1])}`} />
        <OutRow k="Critics" v={`${f.critics[0]}–${f.critics[1]}%`} />
        <OutRow k="Box office" v={`${money(f.boxOffice[0])}–${money(f.boxOffice[1])}`} bad={f.boxOffice[1] < f.target} sub={`target ${money(f.target)}`} />
      </div>
      {f.risks.length > 0 ? (
        <ul className="risk-list">
          {f.risks.slice(0, 3).map((r) => <RiskItem key={r.text} r={r} />)}
        </ul>
      ) : <p className="small good">No risks spotted. Keep going.</p>}
      {f.risks.length > 3 && (
        <Details label={`${f.risks.length - 3} more`}>
          <ul className="risk-list">{f.risks.slice(3).map((r) => <RiskItem key={r.text} r={r} />)}</ul>
        </Details>
      )}
      {f.reqs.missing.length > 0 && (
        <p className="small">Missing: {f.reqs.missing.map((m) => <span key={m.text}>{m.text} <SeverityChip severity={m.severity} /> </span>)}</p>
      )}
      <Details label="Quality so far">
        <div className="outlook-grid">
          {f.quality.script !== undefined && <OutRow k="Script" v={String(f.quality.script)} />}
          {f.quality.cast !== undefined && <OutRow k="Cast acting" v={String(f.quality.cast)} />}
          {f.quality.footage !== undefined && <OutRow k="Footage" v={String(f.quality.footage)} />}
          {f.quality.chemistry !== undefined && <OutRow k="Chemistry" v={String(f.quality.chemistry)} />}
        </div>
        <p className="small muted">The forecast plays the rest of the film with what you have now: typical actors for open roles, the best expected take for scenes not shot yet, and the edit as it stands.</p>
      </Details>
    </Sheet>
  );
}

function OutRow({ k, v, sub, bad }: { k: string; v: string; sub?: string; bad?: boolean }) {
  return (
    <span className="out-row">
      <span className="out-k">{k}</span>
      <strong className={bad ? 'bad' : ''}>{v}</strong>
      {sub && <span className={`out-sub ${bad ? 'bad' : 'muted'}`}>{sub}</span>}
    </span>
  );
}

function RiskItem({ r }: { r: Forecast['risks'][number] }) {
  return (
    <li className={`risk r-${r.level}`}>
      <span className="risk-text">{r.level === 'high' ? '⚠ ' : r.level === 'medium' ? '• ' : 'ℹ '}{r.text}</span>
      {r.fix && <span className="small muted"> {r.fix}</span>}
    </li>
  );
}

/** One line for a busy screen: the most serious risk, if any. */
export function TopRisk({ f, onOpen }: { f: Forecast; onOpen?: () => void }) {
  const r = f.risks.find((x) => x.level !== 'info');
  if (!r) return null;
  return (
    <button className={`top-risk r-${r.level}`} onClick={onOpen}>
      {r.level === 'high' ? '⚠' : '•'} {r.text}
    </button>
  );
}
