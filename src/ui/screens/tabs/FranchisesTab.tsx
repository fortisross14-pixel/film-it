// The studio's lasting franchises: classics made and masterpieces, with every installment.
import { useProfile } from '../../store';
import { Poster } from '../../components/Poster';
import { money } from '../../../engine/format';

export function FranchisesTab() {
  const p = useProfile();
  const list = p.franchises ?? [];
  if (!list.length) return <p className="muted">No franchises yet. A masterpiece, or a classic made as a flagship project, becomes one: its sequels come back in later careers.</p>;
  return (
    <div className="stack">
      {list.map((fr) => (
        <div key={fr.id} className="card franchise-card">
          <Poster title={fr.name} genre={fr.genre} seed={fr.id} artSeed={fr.artSeed} scale={fr.artScale ?? 'high'} width={70} tier={fr.classicId ? 'masterpiece' : 'standard'} classicId={fr.classicId} showTitle={false} />
          <div className="stack">
            <strong>{fr.name}</strong>
            <span className="small muted">{fr.origin === 'classic' ? 'Classic' : 'Born from a masterpiece'} · {fr.studio.name} · {money(fr.films.reduce((s, f) => s + f.boxOffice, 0))} in all</span>
            <ol className="small franchise-films">
              {fr.films.map((f) => <li key={f.filmId}><em>{f.title}</em> · {f.grade ?? '—'} · {f.directorName ?? ''}{f.masterpiece ? ' · ★ masterpiece' : ''}</li>)}
            </ol>
          </div>
        </div>
      ))}
    </div>
  );
}
