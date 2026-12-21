// Grade: weighted studio satisfaction, then delivery effects (late / over budget).
// Hard-requirement caps and the full premiere inputs arrive in Milestone 6.

import type { Assessment, AssessmentLevel, Contract, ExpectationWeights, Film, FilmRecord, FilmResults, Grade, GradeComponent, GradeReport, HardRequirement, ReqSeverity } from './types';
import { checkRequirements, spent } from './script';
import { weeksUsed } from './shooting';
import { describeBonus, describeHardReq } from './format';
import { effectiveBoxOfficeTarget } from './marketing';
import { TUNING } from './tuning';

/** Linear interpolation over [x, y] points, clamped at both ends. */
export function curve(points: readonly (readonly [number, number])[], x: number): number {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x0, y0] = points[i - 1];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return points[points.length - 1][1];
}

/** Weighted satisfaction 0–100 from component scores 0–100. */
export function satisfaction(scores: Record<GradeComponent, number>, w: ExpectationWeights): number {
  return (Object.keys(w) as GradeComponent[]).reduce((a, k) => a + scores[k] * w[k], 0);
}

export interface DeliveryEffect {
  latePenalty: number;
  overBudgetPenalty: number;
  final: number;
}

/**
 * Apply on-time / on-budget effects to a satisfaction score.
 * weeksLate may be fractional; overBudgetPct is % over budget (≤ 0 = on budget).
 */
export function applyDelivery(
  score: number,
  weeksLate: number,
  overBudgetPct: number,
  strictness: Contract['delivery'],
): DeliveryEffect {
  const latePenalty = weeksLate > 0 ? curve(TUNING.latePenalty, weeksLate) * strictness.late : 0;
  const overBudgetPenalty = overBudgetPct > 0 ? curve(TUNING.overBudgetPenalty, overBudgetPct) * strictness.overBudget : 0;
  const final = Math.max(0, Math.min(100, score - latePenalty - overBudgetPenalty));
  return { latePenalty, overBudgetPenalty, final };
}

export const GRADE_THRESHOLDS: [Grade, number][] = (['A', 'B', 'C', 'D', 'F'] as Grade[]).map((g) => [g, TUNING.gradeThresholds[g]]);

export function letterFor(score: number): Grade {
  return GRADE_THRESHOLDS.find(([, min]) => score >= min)![0];
}

// ---------------- Pay ----------------

const r5 = (n: number) => Math.round(n / 5) * 5;

/** What a film pays the studio: fee by grade, plus box office, ratings and awards bonuses. */
export function filmPay(c: Contract, grade: Grade, results: Pick<FilmResults, 'boxOffice' | 'publicRating' | 'criticsRating' | 'nominations' | 'wins'>, target = c.boxOfficeTarget): GradeReport['rewards'] {
  const R = TUNING.rewards;
  if (grade === 'F') return { fee: 0, boxOfficeBonus: 0, ratingBonus: 0, awardBonus: 0, total: 0, pack: undefined };
  const fee = r5(c.rewards.fee * R.gradeMult[grade]);
  const beat = target > 0 ? Math.max(0, results.boxOffice / target - 1) : 0;
  const boxOfficeBonus = r5(c.rewards.fee * Math.min(R.boxOfficeBonusCap, beat));
  const rating = (results.publicRating + results.criticsRating) / 2;
  const ratingBonus = r5((c.rewards.fee * Math.max(0, rating - R.ratingFloor)) / 100);
  const wins = results.wins.length;
  const awardBonus = r5(((results.nominations.length - wins) * R.nominationBonus + wins * (R.winBonus + R.nominationBonus)) * (1 + R.awardPerLevel * ((c.level ?? 1) - 1)));
  return { fee, boxOfficeBonus, ratingBonus, awardBonus, total: fee + boxOfficeBonus + ratingBonus + awardBonus, pack: TUNING.packForGrade[grade] };
}

// ---------------- Full grade ----------------


const LETTERS: Grade[] = ['A', 'B', 'C', 'D', 'F'];

export function boxOfficeScore(gross: number, target: number): number {
  const T = TUNING.premiere;
  if (target <= 0) return 100;
  return Math.round(Math.max(0, Math.min(100, T.boxOfficeAtTarget * Math.pow(gross / target, T.boxOfficeExp))));
}

export function awardPoints(results: Pick<FilmResults, 'nominations' | 'wins'>): number {
  const T = TUNING.premiere;
  return results.nominations.length * T.nominationPoints + results.wins.length * T.winPoints;
}

export const reqSeverity = (r: HardRequirement): ReqSeverity => TUNING.requirements.severity[r.kind] ?? 'major';
export const SEVERITY_LABEL: Record<ReqSeverity, string> = { essential: 'Essential', major: 'Major', preferred: 'Preferred' };
export const reqPenalty = (r: HardRequirement) => TUNING.requirements.penalty[reqSeverity(r)];

const level = (x: number, cuts: [number, number, number, number]): AssessmentLevel =>
  x >= cuts[0] ? 'Outstanding' : x >= cuts[1] ? 'Good' : x >= cuts[2] ? 'Satisfactory' : x >= cuts[3] ? 'Weak' : 'Poor';

/**
 * The film on five separate axes, so a commercial hit with mediocre reviews reads as exactly
 * that. The studio's weights say which axes this contract cares about.
 */
export function assess(film: Film, results: FilmResults, r: Pick<GradeReport, 'latePenalty' | 'overBudgetPenalty' | 'weeksLate' | 'overBudgetPct'>, missed: { severity: ReqSeverity }[]): Assessment[] {
  const target = effectiveBoxOfficeTarget(film);
  const ratio = target > 0 ? results.boxOffice / target : 1;
  const w = film.contract.weights;
  const pct = Math.round((ratio - 1) * 100);
  const delivery = r.latePenalty + r.overBudgetPenalty;
  const worst = missed.some((m) => m.severity === 'essential') ? 'essential' : missed.some((m) => m.severity === 'major') ? 'major' : missed.length ? 'preferred' : undefined;
  return [
    { key: 'commercial', label: 'Commercial performance', level: level(ratio, [1.5, 1.1, 0.9, 0.6]), detail: `${pct >= 0 ? '+' : ''}${pct}% vs the target`, weight: w.boxOffice },
    { key: 'audience', label: 'Audience reception', level: level(results.publicRating, [85, 72, 58, 45]), detail: `${(results.publicRating / 10).toFixed(1)}/10`, weight: w.public },
    { key: 'critics', label: 'Critical reception', level: level(results.criticsRating, [85, 72, 58, 45]), detail: `${results.criticsRating}%`, weight: w.critics + w.awards },
    {
      key: 'production', label: 'Production management', level: level(-delivery, [0, -3, -10, -25]),
      detail: delivery === 0 ? 'On time and on budget' : [r.weeksLate > 0 ? `${r.weeksLate} wk late` : '', r.overBudgetPct > 0 ? `${r.overBudgetPct}% over budget` : ''].filter(Boolean).join(' · '),
    },
    {
      key: 'contract', label: 'Contract compliance',
      level: !worst ? 'Outstanding' : worst === 'preferred' ? 'Good' : worst === 'major' ? (missed.length > 1 ? 'Poor' : 'Weak') : 'Poor',
      detail: missed.length ? `${missed.length} requirement${missed.length > 1 ? 's' : ''} missed` : 'Every requirement met',
    },
  ];
}

/**
 * Studio verdict: weighted satisfaction (box office, public, critics, awards) + bonus goals,
 * then late / over-budget effects, then points off for each missed requirement by severity
 * (an essential one also caps the grade). A big commercial hit is never graded below D.
 */
export function gradeFilm(film: Film, results: FilmResults, _history: FilmRecord[] = []): GradeReport {
  const c = film.contract;
  const components: Record<GradeComponent, number> = {
    boxOffice: boxOfficeScore(results.boxOffice, effectiveBoxOfficeTarget(film)),
    public: results.publicRating,
    critics: results.criticsRating,
    awards: Math.round(Math.min(100, (100 * awardPoints(results)) / TUNING.premiere.expectedAwardPoints[c.archetype])),
  };
  const sat = satisfaction(components, c.weights);

  const totalSpent = spent(film);
  const bonusMet: string[] = [];
  let bonusPoints = 0;
  for (const b of c.bonusGoals) {
    const met =
      b.kind === 'topic' ? film.topicId === b.topicId
      : b.kind === 'festivalNomination' ? results.nominations.some((n) => n.startsWith('Festival:'))
      : b.kind === 'underBudget' ? totalSpent <= c.budget * (1 - b.pct / 100)
      : b.kind === 'boxOffice' ? results.boxOffice >= b.min
      : b.kind === 'returningLead' ? film.roles.some((r) => r.actor?.id === b.actorId)
      : results.criticsRating >= b.min;
    if (met) {
      bonusMet.push(describeBonus(b));
      bonusPoints += b.points * TUNING.rewards.bonusGoalPoints;
    }
  }

  const weeksLate = Math.max(0, weeksUsed(film) - c.deadlineWeeks);
  const overBudgetPct = ((totalSpent - c.budget) / c.budget) * 100;
  const fav = film.perks?.includes('studioFavorite') ? TUNING.titles.favoriteDelivery : 1;
  const d = applyDelivery(Math.min(100, sat + bonusPoints), weeksLate, overBudgetPct, { late: c.delivery.late * fav, overBudget: c.delivery.overBudget * fav });
  const score = Math.round(d.final);

  const cutFilm = { ...film, scenes: film.scenes.filter((s) => !s.cut) };
  const missed = checkRequirements(cutFilm).filter((r) => r.status !== 'met');
  const reqPenalties = missed.map((m) => ({ text: describeHardReq(m.req), severity: reqSeverity(m.req), points: reqPenalty(m.req) }));
  const missedReqs = reqPenalties.map((m) => m.text);
  const letterBeforeCaps = letterFor(score);
  const finalScore = Math.max(0, score - reqPenalties.reduce((a, m) => a + m.points, 0));
  let grade = letterFor(finalScore);
  const R = TUNING.requirements, CF = TUNING.confidence;
  if (reqPenalties.some((m) => m.severity === 'essential') && LETTERS.indexOf(grade) < LETTERS.indexOf(R.essentialCap)) grade = R.essentialCap;
  const target = effectiveBoxOfficeTarget(film);
  let commercialFloor = false;
  if (target > 0 && results.boxOffice >= target * CF.commercialFloorRatio && LETTERS.indexOf(grade) > LETTERS.indexOf(CF.commercialFloor)) {
    grade = CF.commercialFloor;
    commercialFloor = true;
  }

  const rewards = filmPay(c, grade, results, target);
  const delivery = {
    weeksLate, overBudgetPct: Math.round(overBudgetPct * 10) / 10,
    latePenalty: Math.round(d.latePenalty * 10) / 10, overBudgetPenalty: Math.round(d.overBudgetPenalty * 10) / 10,
  };

  return {
    components, satisfaction: Math.round(sat), bonusPoints, bonusMet, ...delivery,
    score: finalScore, letterBeforeCaps, missedReqs, reqPenalties, grade, rewards, commercialFloor,
    assessments: assess(film, results, delivery, reqPenalties),
  };
}
