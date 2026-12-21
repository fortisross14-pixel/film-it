import { music } from '../audio';
// Title screen: three universes (save slots). Each is a permanent studio with its own industry,
// charts and records. Continue one, found a new one in an empty slot, export, import, reset or
// delete. Saves are read without ever crashing: a damaged save offers Import or Delete.

import { useEffect, useState } from 'react';
import { importSave, SLOTS, type LoadResult } from '../../engine/save';
import { newProfile } from '../../engine/profile';
import { runningCareers } from '../../engine/career';
import { money } from '../../engine/format';
import { FEATS } from '../../engine/universe';
import { useGame } from '../store';
import { SettingsButton } from '../prefs';
import { InstallButton } from '../pwa';
import { art } from '../art';
import { downloadSave, pickSaveFile, selectSlot, slotSaves } from '../persist';
import type { Profile } from '../../engine/types';

const slotName = (i: number, p?: Profile) => (p?.name && p.name !== 'Player' ? p.name : `Universe ${i + 1}`);

export function TitleScreen() {
  useEffect(() => { music(true); return () => music(false); }, []);
  const { open } = useGame();
  const [slots, setSlots] = useState<(LoadResult | null)[]>(Array(SLOTS).fill(null));
  const [note, setNote] = useState<string | null>(null);
  const read = (i: number) => slotSaves(i).load().then((r) => r, (): LoadResult => ({ status: 'corrupt', message: 'Browser storage could not be read.' }));
  const reload = () => Promise.all(Array.from({ length: SLOTS }, (_, i) => read(i))).then(setSlots);
  useEffect(() => { void reload(); }, []);

  const play = (i: number, p: Profile) => { selectSlot(i); open(p); };
  const found = (i: number) => {
    const name = prompt('Name your universe:', `Universe ${i + 1}`)?.trim();
    if (name === undefined) return;
    play(i, { ...newProfile('Player'), name: name || `Universe ${i + 1}` });
  };
  const doImport = async (i: number) => {
    const text = await pickSaveFile();
    if (!text) return;
    const r = importSave(text);
    if (!r.profile) return setNote(r.message ?? 'That file is not a Film it! save.');
    const cur = slots[i]?.profile;
    if (cur && !confirm(`Replace ${slotName(i, cur)} (${cur.filmography.length} films) with the imported studio (${r.profile.filmography.length} films)? Export it first if you may want it back.`)) return;
    slotSaves(i).adopt(r.profile);
    play(i, r.profile);
  };
  const erase = async (i: number, again: boolean) => {
    const cur = slots[i]?.profile;
    const what = cur ? `${slotName(i, cur)} (${cur.filmography.length} films)` : 'this universe';
    if (!confirm(again ? `Reset ${what}? Every career, film, record and unlock in it is lost and a fresh universe starts. Export it first if you may want it back.` : `Delete ${what}? Every career, film, record and unlock in it is lost. Export it first if you may want it back.`)) return;
    if (!confirm('This cannot be undone. Are you sure?')) return;
    await slotSaves(i).erase();
    if (again) return found(i);
    void reload();
  };

  return (
    <div className="screen center title-screen" style={{ backgroundImage: `url(${art('home-bg')})` }}>
      <h1 className="title-logo"><img src={art('logo')} alt="Film it!" /></h1>
      <img className="title-hero" src={art('home-hero')} alt="" />
      <div className="row">
        <InstallButton />
        <SettingsButton />
      </div>
      <div className="slots universe-slots">
        {slots.map((save, i) => {
          const p = save?.profile;
          const unreadable = save && !p && save.status !== 'empty';
          return (
            <div key={i} className={`card slot ${!p && !unreadable ? 'bare' : ''}`}>
              <div className="slot-title">{slotName(i, p)}</div>
              {!save ? (
                <p className="muted">Opening…</p>
              ) : p ? (
                <>
                  {save.message && <p className="small muted">{save.message}</p>}
                  <p className="muted small">
                    {money(p.money)} · {p.filmography.length} film{p.filmography.length === 1 ? '' : 's'} · {p.careers.length + runningCareers(p).length} director{p.careers.length + runningCareers(p).length === 1 ? '' : 's'}
                    {' · '}{(p.feats ?? []).length}/{FEATS.length} goals
                  </p>
                  <button className="primary" onClick={() => play(i, p)}>Continue ▶</button>
                  <div className="row slot-links">
                    <button className="link small" onClick={() => downloadSave(p)}>Export</button>
                    <button className="link small" onClick={() => doImport(i)}>Import</button>
                    <button className="link small" onClick={() => erase(i, true)}>Reset</button>
                    <button className="link small" onClick={() => erase(i, false)}>Delete</button>
                  </div>
                </>
              ) : unreadable ? (
                <>
                  <p className="bad small">{save.message ?? 'The save could not be read.'}</p>
                  {save.status === 'newer' && <p className="small">Reload the page to get the latest version of the game.</p>}
                  <div className="row slot-links">
                    <button className="link small" onClick={() => doImport(i)}>Import a save file</button>
                    {save.status !== 'newer' && <button className="link small" onClick={() => erase(i, false)}>Delete</button>}
                  </div>
                </>
              ) : (
                <>
                  <p className="muted small">Empty slot</p>
                  <button className="primary" onClick={() => found(i)}>New universe ▶</button>
                  <button className="link small" onClick={() => doImport(i)}>Import a save file</button>
                </>
              )}
            </div>
          );
        })}
      </div>
      {note && <p className="bad small">{note}</p>}
    </div>
  );
}
