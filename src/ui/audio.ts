// Sound, synthesized with Web Audio (no files): one-shot effects, a premiere crowd ambience and a
// gentle title theme. audio-design skill: three buses (music, sfx, ambience) under a master
// with headroom; sliders are squared before use; repeated effects vary a little in pitch and
// level; nothing plays until the first tap (browsers keep the AudioContext suspended until then).

export type Sfx = 'clap' | 'shutter' | 'keep' | 'applause' | 'fanfare' | 'sad' | 'event' | 'click';
export interface Volumes { music: number; sfx: number; ambience: number }

let ctx: AudioContext | undefined;
let buses: { master: GainNode; music: GainNode; sfx: GainNode; ambience: GainNode } | undefined;
let vols: Volumes = { music: 0.5, sfx: 0.7, ambience: 0.5 };
let noiseBuf: AudioBuffer | undefined;

function ac(): AudioContext | undefined {
  if (ctx) return ctx;
  const C = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  if (!C) return undefined;
  try { ctx = new C(); } catch { return undefined; }
  const master = ctx.createGain();
  master.gain.value = 0.8; // headroom: summed sounds stay under 0 dBFS
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6; limiter.ratio.value = 12;
  master.connect(limiter).connect(ctx.destination);
  const bus = () => { const g = ctx!.createGain(); g.connect(master); return g; };
  buses = { master, music: bus(), sfx: bus(), ambience: bus() };
  applyVolumes();
  const len = ctx.sampleRate * 2;
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

function applyVolumes() {
  if (!buses || !ctx) return;
  const t = ctx.currentTime;
  for (const k of ['music', 'sfx', 'ambience'] as const) buses[k].gain.setTargetAtTime(vols[k] * vols[k], t, 0.05);
}

export function setVolumes(v: Volumes) {
  vols = v;
  applyVolumes();
  if (v.music <= 0) stopMusic();
}

/** Resume on the first user gesture (autoplay rules). */
export function unlockAudio() {
  const c = ac();
  if (c?.state === 'suspended') void c.resume();
  if (wantMusic && !musicTimer) startMusic();
  if (wantAmbience && !ambienceNode) startAmbience();
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  window.addEventListener('keydown', unlockAudio);
  // Tab hidden: pause everything; back: resume.
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend(); else void ctx.resume();
  });
}

const ready = () => { const c = ac(); return c && c.state === 'running' && buses ? c : undefined; };
const vary = (x: number, amt = 0.04) => x * (1 + (Math.random() * 2 - 1) * amt);

function tone(c: AudioContext, out: AudioNode, freq: number, start: number, dur: number, type: OscillatorType, peak: number, attack = 0.01) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(peak, start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(out);
  o.start(start); o.stop(start + dur + 0.05);
}

function noise(c: AudioContext, out: AudioNode, start: number, dur: number, peak: number, filter: BiquadFilterType, freq: number, q = 1) {
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf!; f.type = filter; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(peak, start + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  s.connect(f).connect(g).connect(out);
  s.start(start, Math.random()); s.stop(start + dur + 0.05);
}

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

/** Play a one-shot effect. */
export function play(name: Sfx) {
  const c = ready();
  if (!c || !buses || vols.sfx <= 0) return;
  const out = buses.sfx, t = c.currentTime + 0.01;
  switch (name) {
    case 'clap':
      noise(c, out, t, 0.09, vary(0.9, 0.1), 'bandpass', vary(1800), 0.8);
      tone(c, out, vary(180), t, 0.08, 'triangle', 0.4, 0.002);
      break;
    case 'shutter':
      noise(c, out, t, 0.03, 0.5, 'highpass', 3000);
      noise(c, out, t + 0.06, 0.04, 0.4, 'highpass', 2500);
      break;
    case 'keep': {
      const base = vary(72, 0.01);
      tone(c, out, NOTE(base), t, 0.35, 'sine', 0.25);
      tone(c, out, NOTE(base + 7), t + 0.09, 0.45, 'sine', 0.22);
      break;
    }
    case 'event':
      tone(c, out, NOTE(76), t, 0.3, 'triangle', 0.18);
      tone(c, out, NOTE(81), t + 0.12, 0.4, 'triangle', 0.16);
      break;
    case 'click':
      tone(c, out, vary(1200, 0.08), t, 0.04, 'square', 0.05, 0.002);
      break;
    case 'applause':
      // Many short claps spread over ~2.5 s, swelling then fading.
      for (let i = 0; i < 90; i++) {
        const at = t + Math.random() * 2.4;
        const swell = Math.sin(Math.PI * Math.min(1, (at - t) / 2.4));
        noise(c, out, at, 0.05, 0.12 + 0.25 * swell, 'bandpass', 1200 + Math.random() * 1800, 1.2);
      }
      break;
    case 'fanfare': {
      const notes = [60, 64, 67, 72];
      notes.forEach((n, i) => {
        tone(c, out, NOTE(n), t + i * 0.13, 0.5, 'sawtooth', 0.07);
        tone(c, out, NOTE(n + 12), t + i * 0.13, 0.4, 'triangle', 0.06);
      });
      [60, 64, 67, 72].forEach((n) => tone(c, out, NOTE(n), t + 0.55, 1.2, 'sawtooth', 0.05, 0.03));
      break;
    }
    case 'sad':
      [67, 63, 60].forEach((n, i) => tone(c, out, NOTE(n - 12), t + i * 0.32, 0.6, 'triangle', 0.16, 0.04));
      break;
  }
}

// ---------------- Music: a slow, warm arpeggio over four chords ----------------

let wantMusic = false;
let musicTimer: ReturnType<typeof setInterval> | undefined;
let stopTimer: ReturnType<typeof setTimeout> | undefined;
const CHORDS = [[48, 55, 64, 71], [45, 52, 60, 67], [41, 48, 57, 64], [43, 50, 59, 65]]; // Cmaj7 Am7 Fmaj7 G7
const BEAT = 60 / 76;

function startMusic() {
  const c = ready();
  if (!c || !buses || musicTimer || vols.music <= 0) return;
  const lp = c.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 1800;
  lp.connect(buses.music);
  let next = c.currentTime + 0.1, step = 0;
  musicTimer = setInterval(() => {
    const cc = ctx!;
    while (next < cc.currentTime + 0.4) {
      const chord = CHORDS[Math.floor(step / 8) % CHORDS.length];
      if (step % 8 === 0) for (const n of chord) tone(cc, lp, NOTE(n), next, BEAT * 8, 'triangle', 0.035, 0.6);
      const arp = [0, 1, 2, 3, 2, 1, 2, 3][step % 8];
      tone(cc, lp, NOTE(chord[arp] + 12), next, BEAT * 1.6, 'sine', 0.05, 0.02);
      next += BEAT / 2; step++;
    }
  }, 150);
}

function stopMusic() {
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = undefined;
}

/** Title theme on or off. Screens hand over without a gap (stop waits a moment). */
export function music(on: boolean) {
  wantMusic = on;
  if (on) {
    if (stopTimer) { clearTimeout(stopTimer); stopTimer = undefined; }
    startMusic();
  } else {
    stopTimer = setTimeout(() => { if (!wantMusic) stopMusic(); }, 300);
  }
}

// ---------------- Ambience: the premiere crowd ----------------

let wantAmbience = false;
let ambienceNode: { src: AudioBufferSourceNode; gain: GainNode } | undefined;

function startAmbience() {
  const c = ready();
  if (!c || !buses || ambienceNode) return;
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = noiseBuf!; src.loop = true;
  f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.6;
  g.gain.setValueAtTime(0, c.currentTime);
  g.gain.linearRampToValueAtTime(0.09, c.currentTime + 1.5);
  src.connect(f).connect(g).connect(buses.ambience);
  src.start();
  ambienceNode = { src, gain: g };
}

/** Crowd murmur at the premiere. */
export function ambience(on: boolean) {
  wantAmbience = on;
  if (on) return startAmbience();
  if (!ambienceNode || !ctx) return;
  const { src, gain } = ambienceNode;
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
  src.stop(ctx.currentTime + 1.5);
  ambienceNode = undefined;
}
