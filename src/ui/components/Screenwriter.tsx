import { useState } from 'react';
import type { DirectorDef, Film, WritingFocus, WritingStyle } from '../../engine/types';
import {
  FOCUSES, STYLES, currentWriter, fullScriptStale, guidanceFit, hireWriter, hireableWriters, sceneWriting, scriptScore, studioWriter,
  writeFullScript, writerChoice, writerFee,
} from '../../engine/screenplay';
import type { WriterDef } from '../../engine/data/writers';
import { toneById } from '../../engine/data/tones';
import { money } from '../../engine/format';
import type { EditResult } from '../../engine/script';
import { Hint, Sheet } from './ui';

const styleName = (id: WritingStyle) => STYLES.find((s) => s.id === id)!.name;
const favLine = (w: WriterDef) => `${w.favStyles.map(styleName).join(', ')} · ${w.favTones.map((t) => toneById(t).name.toLowerCase()).join(', ')} scenes`;

/** Who writes the script: the studio's pick, or a writer you hire. */
function WriterCard({ film, workedWith, onApply }: { film: Film; workedWith: string[]; onApply: (r: EditResult) => boolean }) {
  const [open, setOpen] = useState(false);
  const w = currentWriter(film);
  const studio = studioWriter(film);
  const pick = (x: WriterDef, fee: number) => {
    if (film.fullScript && !confirm(`Switch to ${x.name}? The full script will need a rewrite.`)) return;
    if (onApply(hireWriter(film, x.id, fee))) setOpen(false);
  };
  return (
    <div className="card writer-card">
      <div className="row between">
        <div>
          <span className="kicker">{film.writerId ? `Hired · ${money(film.writerFee ?? 0)}` : `Assigned by ${film.contract.studio.name}`}</span>
          <h3>✎ {w.name}</h3>
        </div>
        <span className="writer-q" title="Writing quality">{w.quality}</span>
      </div>
      <p className="small muted">Best at: {favLine(w)}</p>
      <button onClick={() => setOpen(true)}>Change writer</button>
      {open && (
        <Sheet title="Choose your screenwriter" kicker="The studio's pick is free; hiring your own costs a fee" onClose={() => setOpen(false)}>
          <div className="list">
            {[studio, ...hireableWriters(film, workedWith)].map((x) => {
              const known = workedWith.includes(x.id);
              const fee = x.id === studio.id ? 0 : writerFee(film, x, known);
              return (
                <button key={x.id} className={`list-row pick ${x.id === w.id ? 'on' : ''}`} onClick={() => pick(x, fee)}>
                  <span className="writer-q small-q">{x.quality}</span>
                  <span className="list-main">
                    <strong>{x.name}{x.id === studio.id && <span className="tag">Studio's pick</span>}{known && <span className="tag good">Worked together</span>}</strong>
                    <span className="small muted">{favLine(x)}</span>
                  </span>
                  <span className={fee ? '' : 'good'}>{fee ? money(fee) : 'Free'}</span>
                </button>
              );
            })}
          </div>
        </Sheet>
      )}
    </div>
  );
}

const stars = (fit: number) => (fit >= 85 ? '★★★' : fit >= 65 ? '★★' : fit >= 45 ? '★' : '');

/** Guidance for the screenwriter (focus + style), the full script they write, and its score. */
export function ScreenwriterPanel({ film, director, level, workedWith, onApply }: {
  film: Film; director?: DirectorDef; level: number; workedWith: string[]; onApply: (r: EditResult) => boolean;
}) {
  const fs = film.fullScript;
  const start = fs ?? writerChoice(film);
  const [focus, setFocus] = useState<WritingFocus>(start.focus);
  const [style, setStyle] = useState<WritingStyle>(start.style);
  const stale = fullScriptStale(film);
  const changed = !!fs && (fs.focus !== focus || fs.style !== style);
  const preview = scriptScore(film, director, level, { focus, style });
  const fitOf = (f: WritingFocus, s: WritingStyle) => guidanceFit(film, f, s);
  const writer = currentWriter(film);
  return (
    <>
      <WriterCard film={film} workedWith={workedWith} onApply={onApply} />
      <div className="card stack">
        <h3>Brief the screenwriter<Hint>You write the key scenes; the screenwriter turns them into the full script, following your focus and style. ★ shows how well each suits the genre and the studio.</Hint></h3>
        <span className="field-label">Focus</span>
        <div className="topic-chips">
          {FOCUSES.map((f) => (
            <button key={f.id} className={`topic-chip ${focus === f.id ? 'on' : ''}`} title={f.blurb} onClick={() => setFocus(f.id)}>
              {f.name}<span className="tc-fit">{stars(fitOf(f.id, style).focus)}</span>
            </button>
          ))}
        </div>
        <p className="small muted">{FOCUSES.find((f) => f.id === focus)!.blurb}</p>
        <span className="field-label">Style</span>
        <div className="topic-chips">
          {STYLES.map((s) => (
            <button key={s.id} className={`topic-chip ${style === s.id ? 'on' : ''}`} title={s.blurb} onClick={() => setStyle(s.id)}>
              {writer.favStyles.includes(s.id) && <span title={`${writer.name}'s favourite`}>✎ </span>}{s.name}<span className="tc-fit">{stars(fitOf(focus, s.id).style)}</span>
            </button>
          ))}
        </div>
        <p className="small muted">{STYLES.find((s) => s.id === style)!.blurb}</p>
        <button className="primary" disabled={!film.scenes.length || (!!fs && !stale && !changed)} onClick={() => onApply(writeFullScript(film, focus, style))}>
          {!fs ? 'Write the full script' : stale || changed ? 'Rewrite the full script' : 'Script is up to date'}
        </button>
        {!fs && <p className="small muted">If you don't ask, the writer picks their own focus and style when you lock the script.</p>}
        {stale && <p className="small bad">Your key scenes changed since this draft. Ask for a rewrite.</p>}
      </div>
      <div className="card">
        <div className="row between"><h3>Script score</h3><span className="big">{preview.total}</span></div>
        {[['Key scenes', preview.keyScenes, '40%'], ['Writing', preview.writing, '40%'], ['Focus fit', preview.focus, '10%'], ['Style fit', preview.style, '10%']].map(([label, v, w]) => (
          <div key={label as string} className="weight">
            <span>{label} <span className="muted small">{w}</span></span>
            <span className="bar"><span style={{ width: `${v}%` }} /></span>
            <span className="muted">{v}</span>
          </div>
        ))}
      </div>
      <div className="card">
        <h3>Writing per key scene<Hint>Like a take: the writer's quality, their feel for the scene's tone and for the style. Better-written scenes also give better dialogue when you shoot.</Hint></h3>
        <div className="kw-list">
          {film.scenes.map((s, i) => (
            <span key={s.id} className={`kw t-border-${s.tone}`}>{i + 1} · {toneById(s.tone).name} <strong>{preview.scenes[s.id]}</strong></span>
          ))}
        </div>
      </div>
      {fs && <p className="small muted">The full script is on the big screen. ★ marks your key scenes: tap ✎ to edit one.</p>}
    </>
  );
}

/** The screenplay as the writer delivered it; key scenes are highlighted and editable. */
export function FullScriptView({ film, onEditKey }: { film: Film; onEditKey: (sceneId: string) => void }) {
  const fs = film.fullScript!;
  const stale = fullScriptStale(film);
  return (
    <div className={`full-script ${stale ? 'stale' : ''}`}>
      <div className="fs-title">{film.title.toUpperCase()}</div>
      <div className="fs-sub">Written by {currentWriter(film).name} · {FOCUSES.find((f) => f.id === fs.focus)!.name} focus · {STYLES.find((s) => s.id === fs.style)!.name} style</div>
      {stale && <p className="fs-stale">Your key scenes changed since this draft. Ask the writer for a rewrite.</p>}
      {fs.scenes.map((sc, i) => (
        <div key={i} className={`fs-scene ${sc.key !== undefined ? 'key' : ''}`}>
          <div className="fs-head">
            <span>{i + 1}. {sc.heading}</span>
            {sc.key !== undefined && film.scenes[sc.key] && (
              <button className="fs-edit" onClick={() => onEditKey(film.scenes[sc.key!].id)}>★ Key scene {sc.key + 1} · {sceneWriting(film, film.scenes[sc.key])} · ✎ Edit</button>
            )}
          </div>
          {sc.lines.map((l, j) => <p key={j}>{l}</p>)}
        </div>
      ))}
      <div className="fs-title">FADE OUT.</div>
    </div>
  );
}
