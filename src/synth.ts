// Montra Fumbles · the synth. Everything heard in the film is generated here, on the visitor's device: a 140 BPM trap
// beat (808 kick + sub, clap, hats with rolls, a dark minor arp) that follows the film's cues (tension before the sell,
// a stop-down on the freeze, the drop when it pumps, half-time for the verdict), and the meme hits (a deep "boom",
// record scratch, air horn, siren, riser, cash register, glitch). No samples, no files.
type Ctx = BaseAudioContext;

const noiseBuf = (ctx: Ctx, sec = 1) => {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * sec), ctx.sampleRate);
  const d = b.getChannelData(0);
  let s = 1234567;
  for (let i = 0; i < d.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; d[i] = (s / 0x7fffffff) * 2 - 1; }
  return b;
};
let NB: AudioBuffer | null = null;
const noise = (ctx: Ctx) => (NB && NB.sampleRate === ctx.sampleRate ? NB : (NB = noiseBuf(ctx, 2)));

const env = (ctx: Ctx, out: AudioNode, at: number, a: number, peak: number, d: number) => {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.exponentialRampToValueAtTime(0.0008, at + a + d);
  g.connect(out); return g;
};

export const kick = (ctx: Ctx, out: AudioNode, at: number, gain = 0.9) => {
  const o = ctx.createOscillator(); o.type = "sine";
  o.frequency.setValueAtTime(160, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.12);
  o.connect(env(ctx, out, at, 0.002, gain, 0.42)); o.start(at); o.stop(at + 0.5);
};
export const sub = (ctx: Ctx, out: AudioNode, at: number, freq: number, len: number, gain = 0.5) => {
  const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(freq * 1.5, at); o.frequency.exponentialRampToValueAtTime(freq, at + 0.05);
  const sh = ctx.createWaveShaper(); const c = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 128 - 1; c[i] = Math.tanh(x * 2.2); } sh.curve = c;
  o.connect(sh).connect(env(ctx, out, at, 0.004, gain, len)); o.start(at); o.stop(at + len + 0.1);
};
export const clap = (ctx: Ctx, out: AudioNode, at: number, gain = 0.45) => {
  for (const dt of [0, 0.012, 0.024]) {
    const s = ctx.createBufferSource(); s.buffer = noise(ctx);
    const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1400; f.Q.value = 0.9;
    s.connect(f).connect(env(ctx, out, at + dt, 0.001, gain * (dt ? 0.6 : 1), dt === 0.024 ? 0.16 : 0.03)); s.start(at + dt, Math.random() * 1); s.stop(at + dt + 0.25);
  }
};
export const hat = (ctx: Ctx, out: AudioNode, at: number, gain = 0.12, open = false) => {
  const s = ctx.createBufferSource(); s.buffer = noise(ctx);
  const f = ctx.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 7800;
  s.connect(f).connect(env(ctx, out, at, 0.001, gain, open ? 0.18 : 0.035)); s.start(at, (at * 7.3) % 1); s.stop(at + 0.3);
};
const pluck = (ctx: Ctx, out: AudioNode, at: number, freq: number, len = 0.22, gain = 0.09) => {
  const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = freq;
  const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(3200, at); f.frequency.exponentialRampToValueAtTime(500, at + len);
  o.connect(f).connect(env(ctx, out, at, 0.004, gain, len)); o.start(at); o.stop(at + len + 0.05);
};

// ------------------------------------------------------------------ meme hits

/** The deep cinematic "boom" (the meme hit). */
export const boom = (ctx: Ctx, out: AudioNode, at: number, gain = 1) => {
  const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(95, at); o.frequency.exponentialRampToValueAtTime(30, at + 1.1);
  const sh = ctx.createWaveShaper(); const c = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 256 - 1; c[i] = Math.tanh(x * 4); } sh.curve = c;
  o.connect(sh).connect(env(ctx, out, at, 0.004, 0.85 * gain, 1.3)); o.start(at); o.stop(at + 1.4);
  const s = ctx.createBufferSource(); s.buffer = noise(ctx);
  const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 900;
  s.connect(f).connect(env(ctx, out, at, 0.002, 0.5 * gain, 0.12)); s.start(at); s.stop(at + 0.2);
  const r = ctx.createOscillator(); r.type = "triangle"; r.frequency.setValueAtTime(220, at); r.frequency.exponentialRampToValueAtTime(70, at + 0.4);
  r.connect(env(ctx, out, at, 0.003, 0.25 * gain, 0.5)); r.start(at); r.stop(at + 0.6);
};
/** Record scratch: noise through a resonant band that sweeps down and back up. */
export const scratch = (ctx: Ctx, out: AudioNode, at: number, gain = 0.6) => {
  const s = ctx.createBufferSource(); s.buffer = noise(ctx);
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 7;
  f.frequency.setValueAtTime(2600, at); f.frequency.exponentialRampToValueAtTime(380, at + 0.16); f.frequency.exponentialRampToValueAtTime(1900, at + 0.28); f.frequency.exponentialRampToValueAtTime(260, at + 0.5);
  s.connect(f).connect(env(ctx, out, at, 0.005, gain, 0.5)); s.start(at); s.stop(at + 0.6);
  const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(520, at); o.frequency.exponentialRampToValueAtTime(80, at + 0.18); o.frequency.exponentialRampToValueAtTime(420, at + 0.3); o.frequency.exponentialRampToValueAtTime(60, at + 0.5);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400;
  o.connect(lp).connect(env(ctx, out, at, 0.005, gain * 0.35, 0.5)); o.start(at); o.stop(at + 0.6);
};
/** Air horn: three detuned saws in a minor-ish stack, in stabs. */
export const horn = (ctx: Ctx, out: AudioNode, at: number, gain = 0.32, stabs = [0, 0.16, 0.32, 0.62]) => {
  for (const [i, dt] of stabs.entries()) {
    const len = i === stabs.length - 1 ? 0.6 : 0.12;
    for (const fq of [466, 554, 698, 932]) {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = fq * (1 + (Math.sin(fq) * 0.004));
      const vib = ctx.createOscillator(); vib.frequency.value = 6; const vg = ctx.createGain(); vg.gain.value = 6; vib.connect(vg).connect(o.frequency);
      const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 3800;
      const g = ctx.createGain(); g.gain.setValueAtTime(0, at + dt); g.gain.linearRampToValueAtTime(gain / 4, at + dt + 0.01); g.gain.setValueAtTime(gain / 4, at + dt + len - 0.03); g.gain.linearRampToValueAtTime(0, at + dt + len);
      o.connect(f).connect(g).connect(out); o.start(at + dt); o.stop(at + dt + len + 0.02); vib.start(at + dt); vib.stop(at + dt + len + 0.02);
    }
  }
};
/** Alarm siren: a square that wails between two notes. */
export const siren = (ctx: Ctx, out: AudioNode, at: number, len = 1.6, gain = 0.12) => {
  const o = ctx.createOscillator(); o.type = "square";
  for (let k = 0; k < len / 0.4; k++) { o.frequency.setValueAtTime(880, at + k * 0.4); o.frequency.linearRampToValueAtTime(660, at + k * 0.4 + 0.38); }
  const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 2400;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.05); g.gain.setValueAtTime(gain, at + len - 0.15); g.gain.linearRampToValueAtTime(0, at + len);
  o.connect(f).connect(g).connect(out); o.start(at); o.stop(at + len + 0.05);
};
/** Riser: filtered noise + a saw sliding up an octave and a half. */
export const riser = (ctx: Ctx, out: AudioNode, at: number, len = 1.4, gain = 0.18) => {
  const s = ctx.createBufferSource(); s.buffer = noise(ctx); s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 2; f.frequency.setValueAtTime(400, at); f.frequency.exponentialRampToValueAtTime(7000, at + len);
  const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + len); g.gain.linearRampToValueAtTime(0, at + len + 0.03);
  s.connect(f).connect(g).connect(out); s.start(at); s.stop(at + len + 0.05);
  const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(110, at); o.frequency.exponentialRampToValueAtTime(330, at + len);
  const g2 = ctx.createGain(); g2.gain.setValueAtTime(0.0001, at); g2.gain.exponentialRampToValueAtTime(gain * 0.35, at + len); g2.gain.linearRampToValueAtTime(0, at + len + 0.03);
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2000;
  o.connect(lp).connect(g2).connect(out); o.start(at); o.stop(at + len + 0.05);
};
/** Cash register: two bright pings and a drawer clunk. */
export const cash = (ctx: Ctx, out: AudioNode, at: number, gain = 0.25) => {
  for (const [dt, fq] of [[0, 2093], [0.09, 2637]] as const) { const o = ctx.createOscillator(); o.type = "triangle"; o.frequency.value = fq; o.connect(env(ctx, out, at + dt, 0.002, gain, 0.5)); o.start(at + dt); o.stop(at + dt + 0.6); }
  kick(ctx, out, at + 0.2, 0.25);
};
/** Glitch: a burst of chopped square tones. */
export const glitch = (ctx: Ctx, out: AudioNode, at: number, gain = 0.1) => {
  for (let i = 0; i < 6; i++) { const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = 200 + ((i * 7919) % 1800); o.connect(env(ctx, out, at + i * 0.03, 0.001, gain, 0.02)); o.start(at + i * 0.03); o.stop(at + i * 0.03 + 0.04); }
};
export const whoosh = (ctx: Ctx, out: AudioNode, at: number, gain = 0.16) => {
  const s = ctx.createBufferSource(); s.buffer = noise(ctx);
  const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 1.2; f.frequency.setValueAtTime(300, at); f.frequency.exponentialRampToValueAtTime(3800, at + 0.22); f.frequency.exponentialRampToValueAtTime(600, at + 0.4);
  s.connect(f).connect(env(ctx, out, at, 0.12, gain, 0.3)); s.start(at); s.stop(at + 0.5);
};

export const HITS: Record<string, (ctx: Ctx, out: AudioNode, at: number, gain?: number) => void> = {
  boom, scratch, horn, cash, glitch, whoosh, kick, clap,
  siren: (c, o, a, g = 0.12) => siren(c, o, a, 1.8, g),
  riser: (c, o, a, g = 0.18) => riser(c, o, a, 1.2, g),
};

// ------------------------------------------------------------------ the beat

export type Section = { from: number; to: number; mode: "tension" | "drop" | "stop" | "half" | "outro" | "intro" };
const BPM = 140, B = 60 / BPM;
// A minor-ish: root notes for the 808 per bar, and the arp
const ROOTS = [55, 55, 43.65, 49];
const ARP = [440, 523.25, 659.25, 523.25, 440, 392, 329.63, 392];

export function beat(ctx: Ctx, out: AudioNode, sections: Section[]) {
  for (const sc of sections) {
    for (let t = sc.from; t < sc.to - 0.01; t += B / 4) {
      const step = Math.round((t - sc.from) / (B / 4)), bar = Math.floor(step / 16), s16 = step % 16;
      const root = ROOTS[bar % 4];
      if (sc.mode === "stop") continue;
      if (sc.mode === "intro") { if (s16 % 4 === 0) hat(ctx, out, t, 0.05); if (s16 === 0) sub(ctx, out, t, root, 1.6, 0.28); continue; }
      if (sc.mode === "tension") {
        if (s16 % 2 === 0) hat(ctx, out, t, 0.07);
        if (s16 === 0 || s16 === 8) kick(ctx, out, t, 0.6);
        if (s16 % 2 === 0) pluck(ctx, out, t, ARP[(step / 2) % 8] / 2, 0.16, 0.05);
        continue;
      }
      if (sc.mode === "half") {
        if (s16 === 0) { kick(ctx, out, t, 0.8); sub(ctx, out, t, root, 1.4, 0.45); }
        if (s16 === 8) clap(ctx, out, t, 0.4);
        if (s16 % 4 === 2) hat(ctx, out, t, 0.08);
        continue;
      }
      // drop + outro: full trap pattern
      if (s16 === 0 || s16 === 10 || (s16 === 7 && bar % 2)) { kick(ctx, out, t, 0.9); sub(ctx, out, t, root, s16 === 0 ? 0.9 : 0.4, 0.5); }
      if (s16 === 4 || s16 === 12) clap(ctx, out, t, 0.42);
      const roll = s16 >= 12 && bar % 2 === 1;
      hat(ctx, out, t, s16 % 2 ? 0.07 : 0.11);
      if (roll) { hat(ctx, out, t + B / 12, 0.06); hat(ctx, out, t + B / 6, 0.06); }
      if (s16 % 2 === 0 && sc.mode === "drop") pluck(ctx, out, t, ARP[(step / 2) % 8], 0.18, 0.06);
    }
  }
}
