// Montra Fumbles · sound. The 30 s film track: a phonk edit cut to the film's cues, meme sound bites and synthesized
// hits mixed in at their times. One buffer: it plays live through Web Audio and goes into the MP4 as is.
import { FILM_SEC, type Scene, starts as startsOf } from "./film";
import { HITS, type Section, beat } from "./synth";
import type { Cue } from "./mog";

export const asset = (p: string) => new URL(`assets/${p}?v=${(globalThis as any).__BUILD ?? "f1"}`, document.baseURI).href;
const decoded = new Map<string, Promise<AudioBuffer>>();
const load = (ctx: BaseAudioContext, url: string) => {
  let p = decoded.get(url);
  if (!p) { p = fetch(url).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)); decoded.set(url, p); }
  return p;
};

export type Mix = { left: Float32Array; right: Float32Array; rate: number };

export async function filmMix(scenes: Scene[], cues: Cue[] = []): Promise<Mix> {
  const SR = 48000;
  const ctx = new OfflineAudioContext(2, SR * FILM_SEC, SR);
  const master = ctx.createGain(); master.gain.value = 1.15;
  const lim = ctx.createDynamicsCompressor();
  lim.threshold.value = -6; lim.knee.value = 4; lim.ratio.value = 12; lim.attack.value = 0.002; lim.release.value = 0.12;
  master.connect(lim).connect(ctx.destination);
  const play = (b: AudioBuffer, at: number, gain: number, fadeOut = false) => {
    const s = ctx.createBufferSource(); s.buffer = b; const g = ctx.createGain(); g.gain.value = gain;
    if (fadeOut) { g.gain.setValueAtTime(gain, FILM_SEC - 1.6); g.gain.linearRampToValueAtTime(0, FILM_SEC - 0.05); }
    s.connect(g).connect(master); s.start(Math.max(0, at));
  };
  const st = startsOf(scenes);
  // the music: a phonk edit cut to the film's cues. Muffled loop under the build-up, a dead stop on the sell freeze,
  // the drop on "he sold? pump it" riding to the end. The synthesized beat fills in if the loops can't load.
  // 20 % under the old level, with the harsh top end tamed (a high shelf at 5 kHz, -5 dB) so it sits under the memes
  const MUSIC = 0.36;
  const shelf = ctx.createBiquadFilter(); shelf.type = "highshelf"; shelf.frequency.value = 5000; shelf.gain.value = -5;
  const music = ctx.createGain(); music.gain.value = MUSIC; music.connect(shelf).connect(master);
  music.gain.setValueAtTime(MUSIC, FILM_SEC - 1.4); music.gain.linearRampToValueAtTime(0, FILM_SEC - 0.05);
  const jobs: Promise<void>[] = [];
  const cueOf = (m: string) => cues.find((c) => c[2] === m);
  const ten = cueOf("tension"), drop = cueOf("drop"), intro = cueOf("intro");
  const phonk = cues.length && drop ? Promise.all([load(ctx, asset("audio/meme/phonk3.mp3")), load(ctx, asset("audio/meme/phonk2.mp3"))]).catch(() => null) : Promise.resolve(null);
  jobs.push(phonk.then((pk) => {
    if (!pk) { if (cues.length) beat(ctx, music, cues.map(([from, to, mode]) => ({ from, to, mode }) as Section)); else return load(ctx, asset("audio/vault/score30.mp3")).then((b) => play(b, 0, 0.8, true)).catch(() => {}); return; }
    const [loopA, loopB] = pk;
    // intro: the synth pulse under the alarm
    if (intro) beat(ctx, music, [{ from: intro[0], to: intro[1], mode: "intro" }]);
    // build-up: loop A through a closing low-pass, cut dead at the sell
    if (ten) {
      const s1 = ctx.createBufferSource(); s1.buffer = loopA;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(1100, ten[0]); lp.frequency.exponentialRampToValueAtTime(4200, ten[1]);
      const g1 = ctx.createGain(); g1.gain.setValueAtTime(0, ten[0]); g1.gain.linearRampToValueAtTime(1.15, ten[0] + 0.4); g1.gain.setValueAtTime(1.15, ten[1] - 0.01); g1.gain.linearRampToValueAtTime(0, ten[1]);
      s1.connect(lp).connect(g1).connect(music); s1.start(ten[0]); s1.stop(ten[1] + 0.05);
    }
    // the drop: loop B from the top at "pump it", looped if the film runs longer than the loop
    const s2 = ctx.createBufferSource(); s2.buffer = loopB; s2.loop = true;
    const g2 = ctx.createGain(); g2.gain.value = 1;
    s2.connect(g2).connect(music); s2.start(drop![0]); s2.stop(FILM_SEC);
    // duck the music under the award reveal and the poster's sting
    const aw = cueOf("half"), out = cueOf("outro");
    if (aw) { g2.gain.setValueAtTime(1, aw[0] + 1.1); g2.gain.linearRampToValueAtTime(0.45, aw[0] + 1.25); g2.gain.setValueAtTime(0.45, aw[0] + 2.9); g2.gain.linearRampToValueAtTime(1, aw[0] + 3.2); }
    if (out) { g2.gain.setValueAtTime(1, out[0]); g2.gain.linearRampToValueAtTime(0.4, out[0] + 0.3); }
  }));
  const hits = ctx.createGain(); hits.gain.value = 0.9; hits.connect(master);
  scenes.forEach((sc, i) => {
    const end = st[i + 1] ?? FILM_SEC;
    if (i > 0) jobs.push(load(ctx, asset("audio/sfx/pre-whoosh.mp3")).then((b) => play(b, st[i] - 0.05, 0.16)).catch(() => {}));
    for (const [at, name, gain] of sc.sfx) {
      if (st[i] + at >= end) continue;
      if (name.startsWith("~")) { const h = HITS[name.slice(1)]; if (h) h(ctx, hits, Math.max(0, st[i] + at), gain); continue; }
      const file = name.startsWith("@") ? `audio/meme/${name.slice(1)}.mp3` : `audio/sfx/${name}.mp3`;
      jobs.push(load(ctx, asset(file)).then((b) => play(b, st[i] + at, gain)).catch(() => {}));
    }
  });
  await Promise.all(jobs);
  const buf = await ctx.startRendering();
  return { left: buf.getChannelData(0).slice(), right: buf.getChannelData(1).slice(), rate: SR };
}

/** Live playback of a mix through one AudioContext (created inside the user's tap so phones allow it). */
export class Speaker {
  ctx: AudioContext; bus: GainNode; src: AudioBufferSourceNode | null = null; startAt = 0;
  constructor() {
    try { const as = (navigator as any).audioSession; if (as) as.type = "playback"; } catch { /* */ }
    this.ctx = new AudioContext(); this.bus = this.ctx.createGain(); this.bus.gain.value = 0.9; this.bus.connect(this.ctx.destination);
    this.ctx.resume().catch(() => {});
    try { const b = this.ctx.createBuffer(1, 1, 22050); const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(); } catch { /* */ }
  }
  play(m: Mix) {
    this.stop();
    const buf = this.ctx.createBuffer(2, m.left.length, m.rate);
    buf.copyToChannel(m.left as Float32Array<ArrayBuffer>, 0); buf.copyToChannel(m.right as Float32Array<ArrayBuffer>, 1);
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.connect(this.bus);
    this.ctx.resume().catch(() => {});
    this.startAt = this.ctx.currentTime + 0.08; s.start(this.startAt); this.src = s;
    const p0 = performance.now() / 1000 + 0.08;
    return () => (this.ctx.state === "running" ? this.ctx.currentTime - this.startAt : performance.now() / 1000 - p0);
  }
  stop() { try { this.src?.stop(); } catch { /* */ } this.src = null; }
  mute(m: boolean) { this.bus.gain.value = m ? 0 : 0.9; }
}
