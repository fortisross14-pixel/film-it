import { useState } from 'react';
import type { DirectorDef, Film, WritingFocus, WritingStyle } from '../../engine/types';
import { FOCUSES, STYLES, fullScriptStale, guidanceFit, scriptScore, writeFullScript, writerChoice } from '../../engine/screenplay';
import type { EditResult } from '../../engine/script';
import { Hint } from './ui';

const stars = (fit: number) => (fit >= 85 ? '★★★' : fit >= 65 ? '★★' : fit >= 45 ? '★' : '');

/** Guidance for the screenwriter (focus + style), the full script they write, and its score. */
export function ScreenwriterPanel({ film, director, level, onApply }: {
  film: Film; director?: DirectorDef; level: number; onApply: (r: EditResult) => boolean;
}) {
  const fs = film.fullScript;
  const start = fs ?? writerChoice(film);
  const [focus, setFocus] = useState<WritingFocus>(start.focus);
  const [style, setStyle] = useState<WritingStyle>(start.style);
  const stale = fullScriptStale(film);
  const changed = !!fs && (fs.focus !== focus || fs.style !== style);
  const preview = scriptScore(film, director, level, { focus, style });
  const fitOf = (f: WritingFocus, s: WritingStyle) => guidanceFit(film, f, s);
  return (
    <>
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
              {s.name}<span className="tc-fit">{stars(fitOf(focus, s.id).style)}</span>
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
        {[['Key scenes', preview.keyScenes, '80%'], ['Focus fit', preview.focus, '10%'], ['Style fit', preview.style, '10%']].map(([label, v, w]) => (
          <div key={label as string} className="weight">
            <span>{label} <span className="muted small">{w}</span></span>
            <span className="bar"><span style={{ width: `${v}%` }} /></span>
            <span className="muted">{v}</span>
          </div>
        ))}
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
      <div className="fs-sub">Screenplay · {FOCUSES.find((f) => f.id === fs.focus)!.name} focus · {STYLES.find((s) => s.id === fs.style)!.name} style</div>
      {stale && <p className="fs-stale">Your key scenes changed since this draft. Ask the writer for a rewrite.</p>}
      {fs.scenes.map((sc, i) => (
        <div key={i} className={`fs-scene ${sc.key !== undefined ? 'key' : ''}`}>
          <div className="fs-head">
            <span>{i + 1}. {sc.heading}</span>
            {sc.key !== undefined && film.scenes[sc.key] && (
              <button className="fs-edit" onClick={() => onEditKey(film.scenes[sc.key!].id)}>★ Key scene {sc.key + 1} · ✎ Edit</button>
            )}
          </div>
          {sc.lines.map((l, j) => <p key={j}>{l}</p>)}
        </div>
      ))}
      <div className="fs-title">FADE OUT.</div>
    </div>
  );
}
