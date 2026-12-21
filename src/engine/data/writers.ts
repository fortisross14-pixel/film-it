// Screenwriters. The studio assigns one to every film; you can keep them or hire your own.
// Each has a quality rating and favourite styles and scene tones (what they write best).
import type { Tone, WritingStyle } from '../types';

export interface WriterDef {
  id: string;
  name: string;
  /** Overall craft 0–100. */
  quality: number;
  /** Affinity 0–100 for each writing style. */
  styles: Record<WritingStyle, number>;
  /** Affinity 0–100 for each scene tone. */
  tones: Record<Tone, number>;
  /** Their two favourite styles and tones, for display. */
  favStyles: WritingStyle[];
  favTones: Tone[];
}

const ALL_STYLES: WritingStyle[] = ['classic', 'naturalistic', 'witty', 'dark', 'lyrical', 'pulpy'];
const ALL_TONES: Tone[] = ['happy', 'sad', 'thrill', 'calm', 'romantic', 'scary'];

function w(id: string, name: string, quality: number, favStyles: WritingStyle[], weakStyle: WritingStyle, favTones: Tone[], weakTone: Tone): WriterDef {
  const styles = Object.fromEntries(ALL_STYLES.map((s) => [s, s === favStyles[0] ? 95 : s === favStyles[1] ? 80 : s === weakStyle ? 25 : 55])) as Record<WritingStyle, number>;
  const tones = Object.fromEntries(ALL_TONES.map((t) => [t, t === favTones[0] ? 95 : t === favTones[1] ? 80 : t === weakTone ? 30 : 55])) as Record<Tone, number>;
  return { id, name, quality, styles, tones, favStyles, favTones };
}

export const WRITERS: WriterDef[] = [
  w('pennyDraft', 'Penny Draft', 42, ['classic', 'witty'], 'dark', ['happy', 'calm'], 'scary'),
  w('tedLoglines', 'Ted Loglines', 38, ['pulpy', 'witty'], 'lyrical', ['thrill', 'happy'], 'sad'),
  w('moRewrite', 'Mo Rewrite', 46, ['naturalistic', 'classic'], 'pulpy', ['sad', 'calm'], 'thrill'),
  w('louFadein', 'Lou Fadein', 50, ['dark', 'pulpy'], 'witty', ['scary', 'thrill'], 'happy'),
  w('ivyMargins', 'Ivy Margins', 52, ['lyrical', 'naturalistic'], 'pulpy', ['romantic', 'sad'], 'scary'),
  w('raySpec', 'Ray Spec', 44, ['pulpy', 'classic'], 'naturalistic', ['thrill', 'scary'], 'romantic'),
  w('claraBeats', 'Clara Beats', 62, ['classic', 'naturalistic'], 'pulpy', ['sad', 'romantic'], 'scary'),
  w('hugoTwist', 'Hugo Twist', 66, ['dark', 'classic'], 'witty', ['thrill', 'scary'], 'happy'),
  w('wandaQuip', 'Wanda Quip', 64, ['witty', 'classic'], 'dark', ['happy', 'romantic'], 'scary'),
  w('felixMonologue', 'Felix Monologue', 70, ['naturalistic', 'lyrical'], 'pulpy', ['sad', 'calm'], 'thrill'),
  w('rexExplosion', 'Rex Explosion', 60, ['pulpy', 'witty'], 'lyrical', ['thrill', 'happy'], 'calm'),
  w('noraNightshade', 'Nora Nightshade', 72, ['dark', 'lyrical'], 'witty', ['scary', 'sad'], 'happy'),
  w('augustaPageturner', 'Augusta Pageturner', 82, ['classic', 'lyrical'], 'pulpy', ['romantic', 'sad'], 'scary'),
  w('dexColdopen', 'Dex Coldopen', 86, ['dark', 'naturalistic'], 'lyrical', ['thrill', 'scary'], 'romantic'),
  w('solPunchline', 'Sol Punchline', 80, ['witty', 'naturalistic'], 'dark', ['happy', 'calm'], 'scary'),
  w('margueriteVerse', 'Marguerite Verse', 90, ['lyrical', 'naturalistic'], 'pulpy', ['romantic', 'calm'], 'thrill'),
  w('victorThirdact', 'Victor Thirdact', 88, ['classic', 'pulpy'], 'naturalistic', ['thrill', 'happy'], 'sad'),
  w('elenaSubtext', 'Elena Subtext', 94, ['naturalistic', 'dark'], 'pulpy', ['sad', 'thrill'], 'happy'),
];

const BY_ID = new Map(WRITERS.map((x) => [x.id, x]));
export const writerById = (id?: string) => (id ? BY_ID.get(id) : undefined);
