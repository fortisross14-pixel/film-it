// Post-production crews: composers for the score and effects houses for the visual effects.
// The studio assigns one of each to every film; you can keep them or hire your own.
import type { FxApproach, MusicStyle } from '../types';

export interface CrewDef<S extends string> {
  id: string;
  name: string;
  /** Overall craft 0–100. */
  quality: number;
  /** What they do best (first = favourite), and what they are bad at. */
  best: S[];
  weak: S;
}
const c = <S extends string>(id: string, name: string, quality: number, best: S[], weak: S): CrewDef<S> => ({ id, name, quality, best, weak });

export const MUSIC_STYLES: { id: MusicStyle; name: string; blurb: string }[] = [
  { id: 'orchestral', name: 'Orchestral', blurb: 'Big strings and brass. Epic, classic, never subtle.' },
  { id: 'electronic', name: 'Electronic', blurb: 'Synths and pulse. Modern and tense.' },
  { id: 'intimate', name: 'Intimate', blurb: 'A piano, a guitar, a lot of silence.' },
  { id: 'jazz', name: 'Jazz & swing', blurb: 'Playful, smoky, light on its feet.' },
  { id: 'ambient', name: 'Dark ambient', blurb: 'Drones and dread under the picture.' },
  { id: 'songs', name: 'Pop songs', blurb: 'A soundtrack people hum on the way home.' },
];

export const FX_APPROACHES: { id: FxApproach; name: string; blurb: string }[] = [
  { id: 'practical', name: 'Practical', blurb: 'Models, make-up and real explosions. Slower, but it never looks overdone.' },
  { id: 'digital', name: 'Digital', blurb: 'Full computer effects. Faster, but critics notice when it is too much.' },
  { id: 'invisible', name: 'Invisible', blurb: 'Clean-up nobody sees. A smaller lift, safe in any film.' },
  { id: 'stylised', name: 'Stylised', blurb: 'A look of its own. Results swing: brilliant or odd.' },
];

export const COMPOSERS: CrewDef<MusicStyle>[] = [
  c('timTinny', 'Tim Tinny', 36, ['songs', 'jazz'], 'orchestral'),
  c('bellaLoop', 'Bella Loop', 42, ['electronic', 'songs'], 'intimate'),
  c('gusGarage', 'Gus Garage', 45, ['intimate', 'songs'], 'orchestral'),
  c('moMetronome', 'Mo Metronome', 48, ['orchestral', 'jazz'], 'electronic'),
  c('daisyDrone', 'Daisy Drone', 52, ['ambient', 'electronic'], 'songs'),
  c('claraNette', 'Clara Nette', 58, ['jazz', 'intimate'], 'ambient'),
  c('victorViola', 'Victor Viola', 62, ['orchestral', 'intimate'], 'songs'),
  c('sidSynth', 'Sid Synth', 65, ['electronic', 'ambient'], 'orchestral'),
  c('hanaHum', 'Hana Hum', 70, ['intimate', 'ambient'], 'electronic'),
  c('percySnare', 'Percy Snare', 73, ['orchestral', 'electronic'], 'jazz'),
  c('lolaChorus', 'Lola Chorus', 76, ['songs', 'jazz'], 'ambient'),
  c('johnFanfare', 'John Fanfare', 94, ['orchestral', 'intimate'], 'electronic'),
  c('zimHammer', 'Zim Hammer', 90, ['electronic', 'orchestral'], 'jazz'),
  c('ennioWhistle', 'Ennio Whistle', 92, ['intimate', 'jazz'], 'songs'),
  c('hildurMurmur', 'Hildur Murmur', 87, ['ambient', 'electronic'], 'songs'),
  c('dannyElfsong', 'Danny Elfsong', 84, ['jazz', 'orchestral'], 'electronic'),
];

export const FX_HOUSES: CrewDef<FxApproach>[] = [
  c('garageFx', 'Garage FX', 38, ['practical', 'stylised'], 'digital'),
  c('pixelShed', 'Pixel Shed', 44, ['digital', 'invisible'], 'practical'),
  c('tapeGlue', 'Tape & Glue', 47, ['practical', 'invisible'], 'digital'),
  c('smallWonders', 'Small Wonders', 52, ['invisible', 'stylised'], 'digital'),
  c('blueCurtain', 'Blue Curtain', 60, ['digital', 'invisible'], 'practical'),
  c('monsterMakers', 'Monster Makers', 66, ['practical', 'stylised'], 'invisible'),
  c('cleanPlate', 'Clean Plate', 70, ['invisible', 'digital'], 'stylised'),
  c('inkAndFire', 'Ink & Fire', 74, ['stylised', 'digital'], 'invisible'),
  c('industrialMagic', 'Industrial Tricks & Magic', 94, ['digital', 'practical'], 'stylised'),
  c('wetaWorkbench', 'Wetter Workbench', 90, ['practical', 'digital'], 'invisible'),
  c('dreamRender', 'Dream Render', 86, ['stylised', 'invisible'], 'practical'),
  c('seamless', 'Seamless', 88, ['invisible', 'digital'], 'practical'),
];
export const composerById = (id?: string) => COMPOSERS.find((x) => x.id === id);
export const houseById = (id?: string) => FX_HOUSES.find((x) => x.id === id);
