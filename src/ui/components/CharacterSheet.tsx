import { ARCS, BONDS, TRAITS, characterReport, setPersona, suggestPersona } from '../../engine/characters';
import { arcById } from '../../engine/data/personas';
import { ROLE_TYPE_NAMES } from '../../engine/format';
import { renameRole, type EditResult } from '../../engine/script';
import type { Film, Persona, Role } from '../../engine/types';
import { Hint, Sheet } from './ui';

/** Who a character is: personality, arc and tie to the hero, and whether the key scenes pay it off. */
export function CharacterSheet({ film, role, onApply, onClose, onRemove }: {
  film: Film; role: Role; onApply: (r: EditResult) => boolean; onClose: () => void; onRemove: () => void;
}) {
  const rep = characterReport(film, role);
  const p = role.persona ?? {};
  const main = film.roles.find((r) => r.type === 'main');
  const set = (patch: Partial<Persona>) => onApply(setPersona(film, role.id, patch));
  const taken = new Set(film.roles.filter((r) => r.id !== role.id).map((r) => r.persona?.trait));
  const arcDone = rep.checks.find((c) => c.key === 'arc')?.done;
  return (
    <Sheet
      title={role.name}
      kicker={`${ROLE_TYPE_NAMES[role.type]} · character ${rep.score}/100`}
      onClose={onClose}
      footer={<>
        <button className="danger icon" aria-label={`Remove ${role.name}`} onClick={onRemove}>🗑</button>
        <button onClick={() => set(suggestPersona(film, role))}>Let the writer decide</button>
        <button className="primary grow" onClick={onClose}>Done</button>
      </>}
    >
      <label className="char-name">Name <input defaultValue={role.name} onBlur={(e) => e.target.value !== role.name && onApply(renameRole(film, role.id, e.target.value))} /></label>

      {rep.checks.length > 0 && (
        <>
          <div className="section-label">On screen</div>
          <ul className="checklist">
            {rep.checks.map((c) => <li key={c.key} className={c.done ? 'met' : 'pending'}><span className="mark">{c.done ? '✓' : '…'}</span>{c.label}</li>)}
          </ul>
        </>
      )}

      <div className="section-label">Personality<Hint>★ suits this genre or this part. It also changes what you need from the actor. Two characters with the same personality blur together.</Hint></div>
      <div className="chip-grid">
        {TRAITS.map((t) => (
          <button key={t.id} className={`chip-btn ${p.trait === t.id ? 'on' : ''}`} aria-pressed={p.trait === t.id} onClick={() => set({ trait: t.id })}>
            {t.name}{taken.has(t.id) ? <small> · taken</small> : t.genres.includes(film.contract.genre) || t.roles.includes(role.type) ? ' ★' : ''}
          </button>
        ))}
      </div>

      <div className="section-label">How they change</div>
      <div className="chip-grid">
        {ARCS.map((a) => (
          <button key={a.id} className={`chip-btn ${p.arc === a.id ? 'on' : ''}`} aria-pressed={p.arc === a.id} onClick={() => set({ arc: a.id })}>{a.name}</button>
        ))}
      </div>
      {p.arc && <p className={`small ${arcDone ? 'good' : 'muted'}`}>{arcDone ? '✓ ' : ''}{arcById(p.arc).how}</p>}

      {role.type !== 'main' && main && (
        <>
          <div className="section-label">To {main.name}, they are<Hint>When both are on set, this tie lifts one part of the take.</Hint></div>
          <div className="chip-grid">
            {BONDS.map((b) => (
              <button key={b.id} className={`chip-btn ${p.bond === b.id ? 'on' : ''}`} aria-pressed={p.bond === b.id} onClick={() => set({ bond: b.id })}>{b.name}<small> +{b.meter}</small></button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
