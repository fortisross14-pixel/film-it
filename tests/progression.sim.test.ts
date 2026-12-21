// Long-run balance: many careers in a row on one studio (shopping in between), like a real player.
// Run with  SIM=1 npx vitest run tests/progression.sim.test.ts   (report: SIM_OUT or ./sim-progression.txt)
import { industryFilms } from '../src/engine/universe';
import { playStudio, type Bot, type FilmLog } from './sim/bots';

const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
const sim = env.SIM ? describe : describe.skip;
const SEEDS = Number(env.SIM_SEEDS ?? 6);
const CAREERS = Number(env.SIM_CAREERS ?? 12);

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '-');
const q = (xs: number[], f: number) => { const v = [...xs].sort((a, b) => a - b); return v[Math.floor(f * (v.length - 1))] ?? 0; };
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
function corr(xs: number[], ys: number[]) {
  const mx = avg(xs), my = avg(ys);
  const num = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0);
  const den = Math.sqrt(xs.reduce((s, x) => s + (x - mx) ** 2, 0) * ys.reduce((s, y) => s + (y - my) ** 2, 0));
  return den ? num / den : 0;
}

sim('progression over many careers', () => {
  it('report', async () => {
    const out: string[] = [];
    for (const bot of ['careful', 'average'] as Bot[]) {
      const byK: FilmLog[][] = Array.from({ length: CAREERS }, () => []);
      const owned: number[][] = Array.from({ length: CAREERS }, () => []);
      const firstMp: number[] = [];
      for (let s = 1; s <= SEEDS; s++) {
        const r = playStudio(s * 104729, bot, CAREERS, 10);
        r.byCareer.forEach((logs, k) => byK[k].push(...logs));
        r.history.forEach((h, k) => owned[k].push(h.owned));
        const k = r.byCareer.findIndex((logs) => logs.some((l) => l.masterpiece));
        firstMp.push(k < 0 ? -1 : k + 1);
      }
      out.push(`\n=== ${bot}: ${SEEDS} studios × ${CAREERS} careers ===`);
      out.push('career films  avgScore  A    B    C    D/F  critics audience  bigHit flagship classic masterpiece  owned');
      byK.forEach((L, k) => {
        const g = (x: string) => L.filter((l) => l.grade === x).length;
        out.push([
          String(k + 1).padStart(6), String(L.length).padStart(5), avg(L.map((l) => l.score)).toFixed(1).padStart(9),
          pct(g('A'), L.length).padStart(4), pct(g('B'), L.length).padStart(4), pct(g('C'), L.length).padStart(4), pct(g('D') + g('F'), L.length).padStart(4),
          avg(L.map((l) => l.critics)).toFixed(0).padStart(7), avg(L.map((l) => l.audience)).toFixed(0).padStart(8),
          pct(L.filter((l) => l.boRatio >= 2).length, L.length).padStart(7), String(L.filter((l) => l.flagship).length).padStart(8),
          String(L.filter((l) => l.classic).length).padStart(7), String(L.filter((l) => l.masterpiece).length).padStart(11),
          `${Math.round(avg(owned[k]) * 100)}%`.padStart(6),
        ].join(' '));
      });
      out.push('awards by career: % films nominated / avg noms / avg wins / max wins in one film');
      out.push('  ' + byK.map((L, k) => `${k + 1}: ${pct(L.filter((l) => l.noms > 0).length, L.length)}/${avg(L.map((l) => l.noms)).toFixed(1)}/${avg(L.map((l) => l.wins)).toFixed(2)}/${Math.max(...L.map((l) => l.wins))}`).join('  '));
      const mpl = byK.flat().filter((l) => l.masterpiece);
      out.push(`masterpieces: avg noms ${avg(mpl.map((l) => l.noms)).toFixed(1)}, avg wins ${avg(mpl.map((l) => l.wins)).toFixed(1)}; films with 5+ wins: ${byK.flat().filter((l) => l.wins >= 5).length}`);
      const cats: Record<string, [number, number]> = {};
      for (const l of byK.flat()) {
        for (const n of l.awards) { const k = n.replace(/:.*/, '').replace('Festival', 'Festival'); (cats[k] ??= [0, 0])[0]++; }
        for (const n of l.winList) { const k = n.replace(/:.*/, ''); (cats[k] ??= [0, 0])[1]++; }
      }
      out.push('  noms/wins by category: ' + Object.entries(cats).map(([k, [n, w]]) => `${k} ${n}/${w}`).join(', '));
      for (const [lo, hi] of [[0, 2], [5, CAREERS]]) {
        const L = byK.slice(lo, hi).flat();
        const ids = Object.keys(L[0].drivers);
        out.push(`  drivers (with campaign) careers ${lo + 1}-${hi} p50/p90: ` + ids.map((id) => { const v = L.map((l) => l.drivers[id]).filter((x) => x !== undefined); return `${id} ${q(v, 0.5)}/${q(v, 0.9)}`; }).join(', '));
      }
      out.push(`word-of-mouth surprises: ${byK.flat().filter((l) => l.surprise).length}, of which masterpieces ${byK.flat().filter((l) => l.surprise && l.masterpiece).length}; masterpieces per career: ${byK.map((L) => L.filter((l) => l.masterpiece).length).join(' ')}`);
      out.push(`first flagship in career #: ${byK.findIndex((L) => L.some((l) => l.flagship)) + 1}; flagships per career: ${byK.map((L) => L.filter((l) => l.flagship).length).join(' ')}`);
      out.push(`first masterpiece in career #: ${firstMp.join(', ')}  (-1 = none)`);
      const mp = byK.flat().filter((l) => l.masterpiece);
      out.push(`masterpieces by rule: reviews ${mp.filter((l) => l.critics >= 85 && l.audience >= 80).length}, 2+ wins ${mp.filter((l) => l.wins >= 2).length}, runaway hit ${mp.filter((l) => l.boRatio >= 4 && l.critics >= 72).length}  (of ${mp.length}; flagship ${mp.filter((l) => l.flagship).length}, classic/sequel ${mp.filter((l) => l.classic || l.sequel).length})`);
      const bo = byK.flat().map((l) => l.boRatio).sort((a, b) => a - b);
      for (const [lo, hi] of [[0, 2], [2, 5], [5, CAREERS]]) {
        const L = byK.slice(lo, hi).flat().filter((l) => !l.sequel);
        out.push(`originals careers ${lo + 1}-${hi}: critics p50/p90/p99 ${q(L.map((l) => l.critics), 0.5)}/${q(L.map((l) => l.critics), 0.9)}/${q(L.map((l) => l.critics), 0.99)}  audience ${q(L.map((l) => l.audience), 0.5)}/${q(L.map((l) => l.audience), 0.9)}/${q(L.map((l) => l.audience), 0.99)}  bo ${q(L.map((l) => l.boRatio), 0.5).toFixed(2)}/${q(L.map((l) => l.boRatio), 0.9).toFixed(2)}`);
      }
      {
        const ind = industryFilms({ createdAt: 1 });
        const rank = (l: { genre: string; boRatio: number; budget: number }) => ind.filter((f) => f.genre === l.genre && f.boxOffice > l.boRatio * l.budget).length + 1;
        out.push('career-1 charting: ' + byK[0].filter((l) => rank(l) <= 20).map((l) => `${l.genre} ${Math.round(l.boRatio * l.budget / 1000)}M b${Math.round(l.budget / 1000)} #${rank(l)} ${l.sequel ? 'seq' : ''}${l.flagship ? 'flag' : ''}`).join(', '));
        out.push('genre chart (of 20): career: top20/top10/top3/#1 counts  ' + byK.map((L, k) => `${k + 1}: ${L.filter((l) => rank(l) <= 20).length}/${L.filter((l) => rank(l) <= 10).length}/${L.filter((l) => rank(l) <= 3).length}/${L.filter((l) => rank(l) === 1).length}`).join('  '));
      }
      out.push(`box office / target p10 ${bo[Math.floor(bo.length * 0.1)].toFixed(2)} p50 ${bo[Math.floor(bo.length * 0.5)].toFixed(2)} p90 ${bo[Math.floor(bo.length * 0.9)].toFixed(2)}`);
      for (const [lo, hi] of [[0, 2], [2, 5], [5, CAREERS]]) { const v = byK.slice(lo, hi).flat().map((l) => l.boRatio * l.budget); out.push(`box office $K careers ${lo + 1}-${hi}: p50 ${Math.round(q(v, 0.5))} p90 ${Math.round(q(v, 0.9))} p99 ${Math.round(q(v, 0.99))} max ${Math.round(Math.max(...v))}`); }
      const all = byK.flat();
      const fk = Object.keys(all[0].factors);
      out.push('factor → avg, correlation with studio score / critics / audience');
      for (const k of fk) {
        const v = all.map((l) => l.factors[k]);
        out.push(`  ${k.padEnd(12)} ${avg(v).toFixed(0).padStart(4)}  ${corr(v, all.map((l) => l.score)).toFixed(2).padStart(5)} ${corr(v, all.map((l) => l.critics)).toFixed(2).padStart(5)} ${corr(v, all.map((l) => l.audience)).toFixed(2).padStart(5)}`);
      }
      for (const k of ['script', 'casting', 'cut', 'poster'] as const) {
        const v = all.map((l) => l[k]);
        out.push(`  ${('phase:' + k).padEnd(12)} ${avg(v).toFixed(0).padStart(4)}  ${corr(v, all.map((l) => l.score)).toFixed(2).padStart(5)} ${corr(v, all.map((l) => l.critics)).toFixed(2).padStart(5)} ${corr(v, all.map((l) => l.audience)).toFixed(2).padStart(5)}`);
      }
    }
    const text = out.join('\n');
    const fs = await import('node:' + 'fs');
    (fs as { writeFileSync: (p: string, s: string) => void }).writeFileSync(env.SIM_OUT ?? 'sim-progression.txt', text);
  }, 3_600_000);
});
