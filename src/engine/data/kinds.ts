// Project kinds: why a studio makes a film. Each gives a brief its identity (a pitch line) and
// a small, readable effect on the premiere. All properties are original and fictional.

import type { Archetype, GenreId } from '../types';

export interface ContractKind {
  id: string;
  name: string;
  /** Archetypes it can come with. */
  archetypes: Archetype[];
  genres?: GenreId[];
  minLevel?: number;
  /** Effects: buzz points, opening ×, box office target ×, critics points, festival chance ×, fee ×. */
  fx: { buzz?: number; opening?: number; target?: number; critics?: number; festival?: number; fee?: number };
  /** Short line shown with the effect. */
  effect: string;
  /** Pitch templates: {source} {n} {studio} {genre}. */
  why: string[];
}

const SOURCES: Record<GenreId, string[]> = {
  action: ['the "Iron Meridian" airport thrillers', 'a cult video game, "Overclock"', 'the spy novels of Rhea Castellan'],
  drama: ['the memoir "Salt in the Harbour"', 'a Pulitzer-shortlisted play, "The Long Table"', 'the novel "What the River Kept"'],
  romance: ['the bestselling novel "The Letters We Never Sent"', 'the romance saga "Two Winters in Lisbon"', 'a beloved web serial, "Small Hours"'],
  comedy: ['the sketch show "Fully Booked"', 'a viral cartoon strip, "Desk Plants"', 'the comic novel "My Uncle the Astronaut"'],
  thriller: ['the airport thriller "Quiet Frequency"', 'the true-crime podcast "Cold Lines"', 'the detective novels of M. Okafor'],
  horror: ['the creepypasta "The Ninth Floor"', 'the gothic novel "Hollowmere"', 'an urban legend, "The Glass Hitchhiker"'],
  scifi: ['the hard SF novel "Perihelion"', 'the anthology "Signals from Kepler"', 'a classic radio serial, "Station Nine"'],
  fantasy: ['the fantasy trilogy "The Ashen Crown"', 'the fairy-tale collection "Tales from Underhill"', 'the role-playing game "Dragonmarch"'],
};
export const sourceFor = (genre: GenreId, i: number) => SOURCES[genre][i % SOURCES[genre].length];

export const CONTRACT_KINDS: ContractKind[] = [
  { id: 'original', name: 'Original screenplay', archetypes: ['blockbuster', 'award', 'crowd', 'indie', 'tightship'], fx: {}, effect: 'No strings attached',
    why: ['{studio} wants something nobody has seen before.', 'An original idea {studio} has been sitting on for years.'] },
  { id: 'indie', name: 'Low-budget independent', archetypes: ['indie', 'tightship'], fx: { festival: 1.5, critics: 2 }, effect: 'Festivals and critics pay attention',
    why: ['A small, personal story {studio} believes in.', 'A micro-budget passion project looking for a director with a voice.'] },
  { id: 'adaptation', name: 'Literary adaptation', archetypes: ['award', 'crowd', 'blockbuster'], fx: { buzz: 6 }, effect: 'Built-in readers: more buzz',
    why: ['Based on {source}, with {n} million copies sold.', '{studio} bought the rights to {source} after a bidding war.'] },
  { id: 'revival', name: 'Franchise revival', archetypes: ['blockbuster', 'crowd'], minLevel: 4, fx: { buzz: 8, critics: -3 }, effect: 'Old fans return; critics are wary',
    why: ['{studio} is reviving a series that ran out of steam {n} years ago.', 'A dormant franchise {studio} wants back in cinemas.'] },
  { id: 'reboot', name: 'Reboot', archetypes: ['blockbuster', 'crowd'], minLevel: 3, fx: { buzz: 5, critics: -2 }, effect: 'Name recognition, a sceptical press',
    why: ['A fresh take on a brand {studio} owns.', '{studio} wants a modern version of a film from {n} years ago.'] },
  { id: 'biopic', name: 'Biographical drama', archetypes: ['award', 'indie'], genres: ['drama', 'romance'], fx: { critics: 3 }, effect: 'Voters love a true story',
    why: ['The true story of a forgotten pioneer, based on {source}.', 'A life story {studio} has wanted to tell for a decade.'] },
  { id: 'epic', name: 'Historical epic', archetypes: ['blockbuster', 'award'], genres: ['drama', 'action', 'fantasy', 'romance'], minLevel: 5, fx: { opening: 1.08, critics: 1 }, effect: 'Spectacle and prestige',
    why: ['A sweeping epic set in a turning point of history.', '{studio} sees an epic in {source}.'] },
  { id: 'festival', name: 'Festival commission', archetypes: ['indie', 'award'], fx: { festival: 2.2 }, effect: 'Made for the festival circuit',
    why: ['The {source} festival commissioned a film and asked {studio} to produce it.', 'A festival slot is waiting; {studio} needs the film.'] },
  { id: 'holiday', name: 'Holiday release', archetypes: ['crowd', 'blockbuster'], genres: ['comedy', 'romance', 'fantasy', 'action'], fx: { opening: 1.15, target: 1.1 }, effect: 'Big holiday crowds, bigger target',
    why: ['{studio} has the Christmas weekend booked and needs a film to fill it.', 'The holiday slot: families, couples and a crowded calendar.'] },
  { id: 'remake', name: 'Cult classic remake', archetypes: ['crowd', 'indie', 'tightship'], genres: ['horror', 'thriller', 'scifi', 'comedy'], fx: { buzz: 4, critics: -2 }, effect: 'Cult fans watch; purists complain',
    why: ['A remake of a cult film from {n} years ago.', '{studio} owns a cult classic and thinks it is time.'] },
  { id: 'coprod', name: 'International co-production', archetypes: ['award', 'crowd', 'tightship'], fx: { opening: 1.06, critics: 1 }, effect: 'Opens in more countries',
    why: ['{studio} and a European partner split the bill and the markets.', 'A co-production shot across three countries.'] },
  { id: 'prestige', name: 'Prestige production', archetypes: ['award'], minLevel: 6, fx: { critics: 3, festival: 1.3 }, effect: 'An awards-season release',
    why: ['{studio} wants its awards-season contender.', 'The film {studio} hopes will define its year.'] },
  { id: 'streaming', name: 'Streaming exclusive', archetypes: ['crowd', 'tightship', 'indie'], fx: { opening: 0.8, target: 0.7, fee: 1.2 }, effect: 'Safer pay, smaller box office',
    why: ['A streaming service pays {studio} up front for a premiere on its platform.', '{studio} is making it for a streaming platform, with a short theatrical run.'] },
];

export const kindById = (id?: string) => CONTRACT_KINDS.find((k) => k.id === id);
