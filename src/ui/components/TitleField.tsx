// Rename the film. A franchise film keeps its series name; you write what follows it.
import { useEffect, useState } from 'react';
import type { Film } from '../../engine/types';
import { retitleFilm, titleSuffix, type EditResult } from '../../engine/script';

export function TitleField({ film, onApply }: { film: Film; onApply: (r: EditResult) => boolean | void }) {
  const fr = film.franchise;
  const [text, setText] = useState(titleSuffix(film));
  useEffect(() => setText(titleSuffix(film)), [film.title]);
  const commit = () => {
    if (text.trim() === titleSuffix(film)) return;
    const r = retitleFilm(film, text);
    if (!r.ok || onApply(r) === false) setText(titleSuffix(film));
  };
  return (
    <label className="title-field">
      <span className="small muted">{fr ? `Title · ${fr.name} #${fr.number}` : 'Title'}</span>
      <span className="title-field-row">
        {fr && <strong className="title-prefix">{fr.name}</strong>}
        <input value={text} maxLength={50} aria-label={fr ? 'Title after the series name' : 'Film title'}
          placeholder={fr ? (fr.number > 1 ? `${fr.number}, Revenge, : Part Two…` : 'subtitle (optional)') : 'Film title'}
          onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
      </span>
    </label>
  );
}
