// Classic properties: legendary (parody) films a flagship project can make or continue. Each has
// its own masterpiece poster at src/assets/posters/<genre>/masterpiece/<id>.webp. Once made, a
// classic becomes a franchise of the studio and can return in later careers.
import type { GenreId } from '../types';

export interface Classic {
  id: string;
  genre: GenreId;
  name: string;
  /** The studio's pitch for the first film. */
  pitch: string;
}

export const CLASSICS: Classic[] = [
  { id: 'lieHard', genre: 'action', name: 'Lie Hard', pitch: 'One cop, one skyscraper, one very bad Christmas party.' },
  { id: 'goldfingers', genre: 'action', name: 'Goldfingers', pitch: 'A spy in a tuxedo, a villain with a golden touch, and a martini shaken very hard.' },
  { id: 'madMaxine', genre: 'action', name: 'Mad Maxine: Fury Toad', pitch: 'A war rig, a desert, and nobody stopping for directions.' },
  { id: 'rambro', genre: 'action', name: 'Rambro', pitch: 'A one-man army comes home and the jungle comes with him.' },
  { id: 'godfeather', genre: 'drama', name: 'The Godfeather', pitch: 'A family business, an offer nobody refuses, and a very lucky cat.' },
  { id: 'shawshank', genre: 'drama', name: 'The Shawshank Reduction', pitch: 'Twenty years, one rock hammer, and hope in the rain.' },
  { id: 'starIsBored', genre: 'drama', name: 'A Star Is Bored', pitch: 'A spotlight, an empty theatre, and the price of being adored.' },
  { id: 'forrestLump', genre: 'drama', name: 'Forrest Lump', pitch: 'A simple man runs through half a century of history.' },
  { id: 'tightanic', genre: 'romance', name: 'Tightanic', pitch: 'The biggest ship in the world and the biggest love story on it.' },
  { id: 'drain', genre: 'romance', name: "Singin' in the Drain", pitch: 'Two strangers, one umbrella, and a city that never stops raining.' },
  { id: 'moulinRogue', genre: 'romance', name: 'Moulin Rogue', pitch: 'A dancer, a poet, and one last waltz above Paris.' },
  { id: 'nosebook', genre: 'romance', name: 'The Nosebook', pitch: 'A summer love, a lake of swans, and a notebook read sixty years later.' },
  { id: 'budapestHostel', genre: 'comedy', name: 'The Grand Budapest Hostel', pitch: 'The finest hotel in Europe, run by its most nervous bellboy.' },
  { id: 'homeAClone', genre: 'comedy', name: 'Home A-Clone', pitch: 'One kid, one house, two burglars, a lot of paint cans.' },
  { id: 'hangunder', genre: 'comedy', name: 'The Hangunder', pitch: 'A bachelor party nobody remembers, and a tiger in the bathroom.' },
  { id: 'safetyLunch', genre: 'comedy', name: 'Safety Lunch', pitch: 'A clerk, a clock, and twelve storeys of bad decisions.' },
  { id: 'pseudo', genre: 'thriller', name: 'Pseudo', pitch: 'A lonely motel, a polite manager, and a shower nobody forgets.' },
  { id: 'northwurst', genre: 'thriller', name: 'North by Northwurst', pitch: 'The wrong man, a crop-duster, and a chase across a continent.' },
  { id: 'silenceRamps', genre: 'thriller', name: 'The Silence of the Ramps', pitch: 'A young agent, a brilliant prisoner, and a very quiet conversation.' },
  { id: 'taxiDiver', genre: 'thriller', name: 'Taxi Diver', pitch: 'A night-shift driver, a city that never sleeps, and a mirror talking back.' },
  { id: 'exorcyst', genre: 'horror', name: 'The Exorcyst', pitch: 'A priest, a staircase, and a little girl who is not herself.' },
  { id: 'jowls', genre: 'horror', name: 'Jowls', pitch: "A summer beach town, and something under the water that's always hungry." },
  { id: 'shinning', genre: 'horror', name: 'The Shinning', pitch: 'A winter caretaker, an empty hotel, and twins in the corridor.' },
  { id: 'rang', genre: 'horror', name: 'The Rang', pitch: 'A cursed tape, a ringing phone, and seven days to live.' },
  { id: 'alienated', genre: 'scifi', name: 'Alienated', pitch: 'In space, no one can hear you complain.' },
  { id: 'bladeRummer', genre: 'scifi', name: 'Blade Rummer', pitch: 'A rain-soaked future city, and a hunter who may not be human.' },
  { id: 'spaceOddSea', genre: 'scifi', name: '2001: A Space Odd Sea', pitch: 'A black monolith, a ship to Jupiter, and a computer that says no.' },
  { id: 'starWorse', genre: 'scifi', name: 'Star Worse', pitch: 'A farm boy, two suns, and a galaxy far, far away.' },
  { id: 'lordRinks', genre: 'fantasy', name: 'The Lord of the Rinks', pitch: 'One ring to skate them all, and a long walk to a volcano.' },
  { id: 'barryPlotter', genre: 'fantasy', name: 'Barry Plotter', pitch: 'A boy wizard, a castle school, and a scar with a story.' },
  { id: 'barnia', genre: 'fantasy', name: 'The Chronicles of Barnia', pitch: 'A wardrobe, a lamppost in the snow, and a lion waiting for spring.' },
  { id: 'dragonheartburn', genre: 'fantasy', name: 'Dragonheartburn', pitch: 'The last dragon, the last knight, and a very old grudge.' },
];

export const classicById = (id?: string) => CLASSICS.find((c) => c.id === id);
export const classicsFor = (genre: GenreId) => CLASSICS.filter((c) => c.genre === genre);
