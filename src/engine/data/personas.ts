// Who a character is: a personality, how they change over the film, and what ties them to the hero.
import type { ArcId, BondId, GenreId, Meter, RoleType, Skill, TraitId } from '../types';

export interface TraitDef {
  id: TraitId; name: string;
  /** Actions with these skills show the personality; the first is what the actor needs. */
  skills: Skill[];
  genres: GenreId[];
  roles: RoleType[];
  /** "Meet Jack: <line>." in the full script. */
  line: string;
}
export const TRAITS: TraitDef[] = [
  { id: 'brave', name: 'Brave', skills: ['action'], genres: ['action', 'fantasy', 'scifi'], roles: ['main'], line: 'first through every door, last to admit being hurt' },
  { id: 'ruthless', name: 'Ruthless', skills: ['menace', 'action'], genres: ['thriller', 'horror', 'action'], roles: ['villain', 'coVillain'], line: 'calm voice, cold eyes, no second warnings' },
  { id: 'tormented', name: 'Tormented', skills: ['drama'], genres: ['drama', 'thriller', 'horror'], roles: ['main', 'villain'], line: 'has not slept well in years' },
  { id: 'tender', name: 'Tender', skills: ['romance', 'drama'], genres: ['romance', 'drama'], roles: ['romanticInterest'], line: 'remembers everyone by the small things' },
  { id: 'witty', name: 'Witty', skills: ['comedy'], genres: ['comedy', 'romance'], roles: ['comicRelief'], line: 'jokes first, thinks later' },
  { id: 'cunning', name: 'Cunning', skills: ['drama', 'menace'], genres: ['thriller', 'scifi'], roles: ['villain', 'coVillain', 'supporting'], line: 'already three moves ahead of the room' },
  { id: 'dreamer', name: 'Dreamer', skills: ['romance', 'comedy'], genres: ['fantasy', 'romance', 'comedy'], roles: ['romanticInterest', 'comicRelief'], line: 'half here, half somewhere better' },
  { id: 'proud', name: 'Proud', skills: ['drama', 'action'], genres: ['drama', 'fantasy', 'action'], roles: ['supporting', 'main'], line: 'would rather lose than ask for help' },
];

export interface ArcDef { id: ArcId; name: string; how: string; end: string }
export const ARCS: ArcDef[] = [
  { id: 'grows', name: 'Grows', how: 'Be in Act I, then act in Act III', end: 'not the person we met in the first scene' },
  { id: 'falls', name: 'Falls', how: 'Be in Act I, then in a sad or scary Act III', end: 'everything they built is gone' },
  { id: 'redeemed', name: 'Is redeemed', how: 'Hurt someone in Act I or II, then save, confess or die in Act III', end: 'finally does the right thing' },
  { id: 'revenge', name: 'Gets revenge', how: 'Be hurt in Act I or II, then hit them back in Act III', end: 'the debt is paid' },
  { id: 'steadfast', name: 'Never changes', how: 'Be in all three acts (easy, worth less)', end: 'still standing, still the same' },
];

export interface BondDef { id: BondId; name: string; /** What scenes with both of them gain when shooting. */ meter: Meter }
export const BONDS: BondDef[] = [
  { id: 'lover', name: 'Love', meter: 'chemistry' },
  { id: 'rival', name: 'Rival', meter: 'pace' },
  { id: 'family', name: 'Family', meter: 'dialogue' },
  { id: 'friend', name: 'Old friend', meter: 'chemistry' },
  { id: 'mentor', name: 'Mentor', meter: 'dialogue' },
  { id: 'nemesis', name: 'Nemesis', meter: 'pace' },
];

export const traitById = (id: TraitId) => TRAITS.find((x) => x.id === id)!;
export const arcById = (id: ArcId) => ARCS.find((x) => x.id === id)!;
export const bondById = (id: BondId) => BONDS.find((x) => x.id === id)!;
