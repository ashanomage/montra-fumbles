// Montra Fumbles · the mog cut. 30 seconds about one coin, no mercy:
//   0–3 s   PAPER HANDS DETECTED: alarm lights, a glitching headline, the stamp lands
//   3–17 s  the replay: BOUGHT → SOLD (freeze-frame, record scratch) → "he sold? pump it." → the run to the ATH, with
//           memes dropped in by what the trade actually did
//   17–21 s the damage: what you left, what you could have bought with it, the trade offer you accepted
//   21–26 s the Paper Hands Award (the Blender trophy) and the verdict
//   26–30 s the WANTED poster (also the share card)
// Memes are famous templates (assets/memes), chosen by fixed rules from the trade, so every wallet gets its own cut.
import { type Assets, CREAM, DIM, FAINT, type G, GOLD, GOLD_HI, ICE, ITALIC, MONO, SERIF, clamp, cubic, easeIn, fade, fitSize, foil, foilText, font, inOut, lerp, mark, quint, rrect, runs, seeded, settle, txt, width } from "./draw";
import type { Chart, Coin, FSnap, Sell } from "./data";
import { FILM_SEC, FX, GREEN, type Hit, type Layout, RED2, type Scene, burst, coinFace, dotGrid, halftone, kicker, mc, odo, punch, replay, replayClock, scramble, shake, stamp, sym, usd, xStr } from "./film";

/** GIF clips, pre-cut into frame strips (assets/clips/<name>.webp): frames, columns, cell size, 12 fps. */
export const CLIPS: Record<string, { frames: number; cols: number; w: number; h: number }> = {
  achievement: { frames: 36, cols: 6, w: 320, h: 88 }, crabrave: { frames: 36, cols: 6, w: 320, h: 180 }, dancinbois: { frames: 36, cols: 6, w: 320, h: 320 },
  happytosad: { frames: 22, cols: 6, w: 320, h: 320 }, kurtstare: { frames: 36, cols: 6, w: 320, h: 400 }, mcmahoncry: { frames: 36, cols: 6, w: 320, h: 266 },
  moneysmell: { frames: 30, cols: 6, w: 320, h: 180 }, nowait: { frames: 36, cols: 6, w: 320, h: 176 }, oprahcar: { frames: 28, cols: 6, w: 320, h: 218 },
  pedrocry: { frames: 36, cols: 6, w: 320, h: 172 }, ragesmash: { frames: 21, cols: 6, w: 320, h: 180 }, travolta: { frames: 36, cols: 6, w: 320, h: 160 },
};
export const CLIP_NAMES = Object.keys(CLIPS);
export const MEMES = ["alwayshasbeen", "bogcall", "buffdoge", "clown", "coffindance", "cryingjordan", "crywojak", "drake", "dumpit", "evilkermit", "gigachad", "harold", "leocheers", "monkey", "notstonks", "pablo", "panik", "pepecry", "pigeon", "pikachu", "pumpit", "sooverback", "stonks", "theydontknow", "thisisfine", "tradeoffer", "twobuttons", "uno"];
const IMPACT = '"Inter", "Arial Black", sans-serif';
type Ev = { name: string; at: number; dur: number; top?: string; bottom?: string; big?: boolean; rot?: number; sfx?: string };

/** One meme, as a sticker: white border, hard offset shadow, punches in, wobbles, snaps out. Classic top/bottom text. */
const sticker = (g: G, L: Layout, A: Assets, e: Ev, t: number, cx: number, cy: number, maxW: number, maxH: number) => {
  const u = L.u, lt = t - e.at;
  if (lt < 0 || lt > e.dur) return 0;
  const clip = CLIPS[e.name];
  const im = A.logos.get((clip ? "clip:" : "meme:") + e.name);
  if (!im) return 0;
  const iw = clip ? clip.w : im.width, ih = clip ? clip.h : im.height;
  const out = clamp((e.dur - lt) / 0.16);
  const [ps] = punch(t, e.at);
  const sc = (lt < 0.33 ? ps : 1) * lerp(0.6, 1, out);
  const r = Math.min(maxW / iw, maxH / ih);
  const w = iw * r, h = ih * r, b = 10 * u;
  const rot = ((e.rot ?? (seeded(e.at * 9.1) - 0.5) * 6) * Math.PI) / 180 + Math.sin(lt * 5) * 0.006;
  g.save(); g.globalAlpha *= out;
  g.translate(cx, cy); g.rotate(rot); g.scale(sc, sc);
  g.fillStyle = "rgba(0,0,0,0.55)"; g.fillRect(-w / 2 - b + 14 * u, -h / 2 - b + 16 * u, w + 2 * b, h + 2 * b);
  g.fillStyle = "#F6F3EC"; g.fillRect(-w / 2 - b, -h / 2 - b, w + 2 * b, h + 2 * b);
  if (clip) { const fr = Math.floor(lt * 12) % clip.frames; g.drawImage(im, (fr % clip.cols) * clip.w, Math.floor(fr / clip.cols) * clip.h, clip.w, clip.h, -w / 2, -h / 2, w, h); }
  else g.drawImage(im, -w / 2, -h / 2, w, h);
  const cap = (s: string, y: number, base: CanvasTextBaseline) => {
    const fs = fitSize(g, s, IMPACT, Math.min(w * 0.12, 72 * u), w * 0.94, 900);
    g.font = font(fs, IMPACT, 900); g.textAlign = "center"; g.textBaseline = base;
    g.lineJoin = "round"; g.lineWidth = fs * 0.16; g.strokeStyle = "#000"; g.strokeText(s, 0, y); g.fillStyle = "#fff"; g.fillText(s, 0, y);
  };
  if (e.top) cap(e.top.toUpperCase(), -h / 2 + 10 * u, "top");
  if (e.bottom) cap(e.bottom.toUpperCase(), h / 2 - 10 * u, "bottom");
  g.restore();
  return out;
};

/** Draw whichever memes are live; returns how much of the frame they own (0..1) so the numbers can step back. */
const memeLayer = (g: G, L: Layout, A: Assets, evs: Ev[], t: number) => {
  let own = 0;
  for (const e of evs) {
    if (t < e.at || t > e.at + e.dur) continue;
    let cx: number, cy: number, mw: number, mh: number;
    if (e.big) { // full-frame moment: dark scrim behind
      const a = clamp((t - e.at) / 0.12) * clamp((e.at + e.dur - t) / 0.16);
      g.save(); g.globalAlpha = 0.62 * a; g.fillStyle = "#000"; g.fillRect(0, 0, L.W, L.H); g.restore();
      cx = L.W / 2; cy = L.H * (L.land ? 0.52 : 0.5); mw = L.land ? L.W * 0.42 : L.W * 0.82; mh = L.land ? L.H * 0.66 : L.H * 0.5;
    } else if (L.land) { cx = L.W * 0.8; cy = L.H * 0.5; mw = L.W * 0.3; mh = L.H * 0.56; }
    else { cx = L.W / 2; cy = L.H * 0.81; mw = L.W * 0.74; mh = L.H * 0.3; }
    own = Math.max(own, sticker(g, L, A, e, t, cx, cy, mw, mh));
  }
  return own;
};

/** Pure, deterministic: the time at which the run (after the sale) has covered `k` of the way to the top. */
const runTime = (ch: Chart, d: number, k: number) => {
  const { iSell, iPeak, tP, tK } = replayClock(ch, d);
  const cs = ch.candles, top = Math.max(cs[iPeak][2], ch.peakPx), span = top - ch.sellPx;
  for (let i = 0; i <= 60; i++) {
    const t = lerp(tP, tK, i / 60), n = iSell + 1 + (iPeak - iSell) * inOut((t - tP) / (tK - tP));
    let hi = ch.sellPx; for (let j = iSell + 1; j < Math.min(cs.length, Math.ceil(n)); j++) hi = Math.max(hi, cs[j][2]);
    if ((hi - ch.sellPx) / Math.max(1e-12, span) >= k) return t;
  }
  return tK - 0.3;
};

// ------------------------------------------------------------------ 0–3 s: PAPER HANDS DETECTED

const glitchText = (g: G, s: string, x: number, y: number, size: number, t: number, at: number, align: CanvasTextAlign = "center") => {
  const f = font(size, IMPACT, 900), lt = t - at;
  if (lt < 0) return;
  const jit = lt < 0.35 ? Math.floor(lt * 30) % 2 : 0;
  const off = (lt < 0.35 ? 10 : 2.5) * (size / 200);
  g.save(); g.textAlign = align; g.font = f;
  g.globalAlpha = 0.85; g.fillStyle = "#FF2A4F"; g.fillText(s, x - off - jit * 6, y);
  g.fillStyle = "#28F0E0"; g.fillText(s, x + off + jit * 6, y);
  g.globalAlpha = 1; g.fillStyle = ICE; g.fillText(s, x, y);
  // slice offsets for a few frames
  if (lt < 0.3) { for (let i = 0; i < 3; i++) { const sy = y - size * (0.2 + 0.25 * i); g.save(); g.beginPath(); g.rect(-1e4, sy - size * 0.06, 2e4, size * 0.09); g.clip(); g.fillStyle = ICE; g.fillText(s, x + (seeded(i + Math.floor(lt * 30)) - 0.5) * size * 0.25, y); g.restore(); } }
  g.restore();
};

const cold = (coin: Coin | null): Scene => ({
  id: "cold", label: "Paper hands detected", dur: 0, glow: 0,
  sfx: [[0.0, "~siren", 0.1], [0.05, "@fbi", 0.9], [0.08, "~glitch", 0.12], [0.95, "@vineboom", 1], [0.95, "~boom", 0.5], [1.75, "@bruh", 0.8]],
  draw: (c) => {
    const { g, L, A, f, t, T } = c; const u = L.u, cx = L.W / 2;
    g.fillStyle = "rgba(4,3,3,0.9)"; g.fillRect(0, 0, L.W, L.H);
    // alarm lights: two red beams sweeping from the top, strobing border
    for (const k of [0, 1]) {
      const a = T * 3.2 + k * Math.PI;
      const gr = g.createRadialGradient(cx, -40 * u, 0, cx, -40 * u, L.H * 1.1);
      gr.addColorStop(0, "rgba(240,72,90,0.34)"); gr.addColorStop(1, "rgba(240,72,90,0)");
      g.save(); g.translate(cx, -40 * u); g.rotate(Math.sin(a) * 0.9);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(-L.W * 0.22, L.H * 1.2); g.lineTo(L.W * 0.22, L.H * 1.2); g.closePath(); g.fillStyle = gr; g.fill(); g.restore();
    }
    const strobe = Math.floor(t * 6) % 2 === 0 && t < 2.4 ? 1 : 0.35;
    g.save(); g.globalAlpha = 0.6 * strobe; g.strokeStyle = RED2; g.lineWidth = 12 * u; g.strokeRect(6 * u, 6 * u, L.W - 12 * u, L.H - 12 * u); g.restore();
    dotGrid(g, L, T, 0.4, cx, L.H * 0.45);
    const sh = shake(L, t, [0.95]);
    g.save(); g.translate(sh.x * 2, sh.y * 2);
    const y = L.H * (L.land ? 0.42 : 0.4);
    txt(g, "⚠  WALLET ALERT  ⚠", cx, y - (L.land ? 230 : 300) * u, font(30 * u, MONO, 800), RED2, { align: "center", alpha: fade(t, 0.05, 0.2) * (0.6 + 0.4 * strobe), track: 8 * u });
    const big = fitSize(g, "PAPER HANDS", IMPACT, (L.land ? 230 : 190) * u, L.W * 0.9, 900);
    glitchText(g, "PAPER HANDS", cx, y, big, t, 0.15);
    // the stamp
    if (t >= 0.95) {
      const [ps, fl] = punch(t, 0.95);
      if (fl) { g.save(); g.globalAlpha = 0.35; g.fillStyle = RED2; g.fillRect(0, 0, L.W, L.H); g.restore(); }
      g.save(); g.translate(cx, y + big * 0.62); g.rotate(-0.07); g.scale(ps * 1.0, ps * 1.0);
      const sf = font(fitSize(g, "DETECTED", IMPACT, big * 0.62, L.W * 0.8, 900), IMPACT, 900), sw = width(g, "DETECTED", sf) + 60 * u, sh2 = big * 0.78;
      g.strokeStyle = RED2; g.lineWidth = 10 * u; g.strokeRect(-sw / 2, -sh2 / 2, sw, sh2);
      g.fillStyle = RED2; g.font = sf; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("DETECTED", 0, 4 * u);
      g.restore();
    }
    // who, and what
    const py = y + big * 1.35;
    scramble(g, f.display, cx, py, 34 * u, "#ECE6DA", t, 1.25, { align: "center", track: 3 * u });
    if (coin) {
      const s = `$${sym(f, coin.token)}  ·  ${usd(coin.left)} LEFT ON THE TABLE`;
      const a = fade(t, 1.5, 0.3);
      coinFace(g, A, f, coin.token, cx, py + 90 * u, 40 * u, a);
      txt(g, s, cx, py + 180 * u, font(fitSize(g, s, MONO, 30 * u, L.W * 0.86, 800), MONO, 800), GOLD_HI, { align: "center", alpha: a, track: 2 * u });
    }
    g.restore();
    memeLayer(g, L, A, [{ name: "bogcall", at: 1.75, dur: 1.25, top: "sir", bottom: "he sold.", rot: -4 }], t);
  },
});

// ------------------------------------------------------------------ 3–17 s: the replay, with memes by trade

const tradeMemes = (ch: Chart, coin: Coin | null, s: Sell, d: number): Ev[] => {
  const { hasEntry, tB, tS, tP, tK } = replayClock(ch, d);
  const took = hasEntry && ch.entryPx ? ch.sellPx / ch.entryPx : null;
  const mult = s.mult;
  const ev: Ev[] = [];
  if (hasEntry) ev.push(took != null && took < 0.8 ? { name: "leocheers", at: tB + 0.25, dur: 1.5, top: "bought the top", bottom: "genius", sfx: "@kaching" } : { name: "leocheers", at: tB + 0.25, dur: 1.5, top: "bought", bottom: "certified genius", sfx: "@kaching" });
  // the freeze: what kind of sell it was
  const panic = s.panic, loss = took != null && took < 0.9;
  const fr: Ev = panic ? { name: "panik", at: tS + 0.18, dur: tP - tS - 0.25, big: true, sfx: "@ohnono" }
    : loss ? { name: "harold", at: tS + 0.18, dur: tP - tS - 0.25, big: true, top: `sold at ${xStr(took ?? 1)}`, bottom: "it's fine. i'm fine.", sfx: "@sadviolin" }
    : { name: "happytosad", at: tS + 0.18, dur: tP - tS - 0.25, big: true, top: "took profit", bottom: "it kept going", sfx: "@bruh" };
  ev.push(fr);
  ev.push({ name: "pumpit", at: tP + 0.05, dur: 1.45, top: "he sold?", bottom: "pump it.", sfx: "@vineboom" });
  const tHalf = runTime(ch, d, 0.45), tLate = runTime(ch, d, 0.82);
  if (tHalf > tP + 1.55) ev.push(mult >= 3 ? { name: "nowait", at: tHalf, dur: 1.4, bottom: "no no wait wait", sfx: "@dundun" } : { name: "travolta", at: tHalf, dur: 1.4, bottom: "where's my bag", sfx: "@bruh" });
  const late: Ev = mult >= 3 ? { name: "mcmahoncry", at: tLate, dur: 1.3, bottom: `${xStr(mult)} after you sold`, sfx: "@emotionaldamage" } : { name: "pedrocry", at: tLate, dur: 1.3, sfx: "@emotionaldamage" };
  if (late.at > (ev[ev.length - 1].at + ev[ev.length - 1].dur) + 0.05 && late.at + late.dur < tK) ev.push(late);
  ev.push(mult >= 4 ? { name: "ragesmash", at: tK + 0.3, dur: 1.4, top: "it hit the top", bottom: "without you", sfx: "@missionfailed" } : mult >= 2 ? { name: "stonks", at: tK + 0.3, dur: 1.4, sfx: "@missionfailed" } : { name: "notstonks", at: tK + 0.3, dur: 1.4, bottom: "not for you", sfx: "@missionfailed" });
  return ev;
};

const replayMog = (ch: Chart, coin: Coin | null, s: Sell): Scene => {
  const base = replay(ch, coin, s);
  let evs: Ev[] = [];
  return {
    ...base, id: "replay",
    draw: (c) => {
      if (!evs.length || (evs as any).d !== c.d) { evs = tradeMemes(ch, coin, s, c.d); (evs as any).d = c.d; }
      // the numbers step back while a meme owns the frame
      const live = evs.some((e) => c.t >= e.at && c.t <= e.at + e.dur && !e.big);
      FX.statsAlpha = live ? 0.12 : 1;
      base.draw(c);
      FX.statsAlpha = 1;
      memeLayer(c.g, c.L, c.A, evs, c.t);
      const { tS } = replayClock(ch, c.d);
      // YOU SOLD. stamp over the freeze
      if (c.t >= tS + 0.05 && c.t < tS + 1.75) {
        const { g, L } = c, u = L.u, [ps] = punch(c.t, tS + 0.05);
        g.save(); g.translate(L.W / 2, L.H * (L.land ? 0.14 : 0.1)); g.rotate(-0.05); g.scale(ps, ps);
        const f2 = font((L.land ? 96 : 110) * u, IMPACT, 900), w = width(g, "YOU SOLD.", f2) + 50 * u;
        g.fillStyle = RED2; g.fillRect(-w / 2, -70 * u, w, 130 * u);
        g.font = f2; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.fillText("YOU SOLD.", 0, 0);
        g.restore();
      }
    },
  };
};

// ------------------------------------------------------------------ 17–21 s: the damage

/** Real photos (Wikimedia Commons, credited on the site): what the money could have been. */
const BUYS: [string, string, number][] = [["burger", "McDoubles", 3.5], ["ps5", "PS5s", 500], ["lambo", "of a Lambo", 300000], ["coffee", "lattes", 6]];
export const REAL = ["burger", "ps5", "lambo", "coffee", "tp", "diamond1"];

const math = (coin: Coin): Scene => ({
  id: "math", label: "The damage", dur: 0, glow: 0.3,
  sfx: [[0.1, "~riser", 0.12], [1.0, "@vineboom", 0.9], [1.3, "@kaching", 0.6], [1.9, "@sadtrombone", 0.8]],
  draw: (c) => {
    const { g, L, A, f, t, T } = c; const u = L.u;
    g.fillStyle = "rgba(5,5,5,0.78)"; g.fillRect(0, 0, L.W, L.H);
    dotGrid(g, L, T, 0.6, L.land ? L.W * 0.3 : L.W / 2, L.H * 0.4);
    const x = L.land ? L.W * 0.07 : L.x, w = L.land ? L.W * 0.5 : L.w;
    const y = L.land ? L.H * 0.2 : L.H * 0.13;
    kicker(g, L, `THE DAMAGE · $${sym(f, coin.token)}`, y, fade(t, 0.05), x);
    const big = fitSize(g, "$" + Math.round(coin.left).toLocaleString("en-US"), SERIF, (L.land ? 230 : 250) * u, w);
    const by = y + 40 * u + big;
    const k = inOut((t - 0.1) / 0.85);
    const [ps, fl] = punch(t, 1.0);
    if (fl) { g.save(); g.globalAlpha = fl; g.fillStyle = GOLD_HI; g.fillRect(0, by - big, L.W, big * 1.1); g.restore(); }
    g.save(); g.translate(x, by); g.scale(t < 1 ? 1 : ps, t < 1 ? 1 : ps); g.translate(-x, -by);
    odo(g, k >= 1 ? Math.round(coin.left) : coin.left * k, x, by, big, t >= 1 ? foil(g, x, by - big, x + w, by, T * 0.08) : ICE);
    g.restore();
    txt(g, "LEFT ON THE TABLE.", x, by + 58 * u, font(34 * u, IMPACT, 900), RED2, { alpha: fade(t, 0.9), track: 3 * u });
    // what that money was: four things it would have bought
    const gy = by + (L.land ? 170 : 190) * u;
    BUYS.forEach(([em, lab, price], i) => {
      const n = coin.left / price, a = fade(t, 1.25 + i * 0.16, 0.25), [s2] = punch(t, 1.25 + i * 0.16);
      const v = n >= 10 ? Math.round(n).toLocaleString("en-US") : n >= 1 ? n.toFixed(1) : `${(n * 100).toFixed(n * 100 >= 1 ? 1 : 2)}%`;
      const col = 2, cw = w / col, cx = x + (i % col) * cw, cy = gy + Math.floor(i / col) * 150 * u;
      if (a <= 0) return;
      g.save(); g.globalAlpha *= a; g.translate(cx + 38 * u, cy - 14 * u); g.scale(t < 1.25 + i * 0.16 + 0.33 ? s2 : 1, t < 1.25 + i * 0.16 + 0.33 ? s2 : 1);
      const ph = A.logos.get("real:" + em);
      if (ph) { // the photo, fitted into an 84 px box; the burger is a full photo, so it gets a rounded frame
        const bx = 84 * u, r = Math.min(bx / ph.width, bx / ph.height), pw = ph.width * r, phh = ph.height * r;
        if (em === "burger") { g.save(); rrect(g, -pw / 2, -phh / 2, pw, phh, 10 * u); g.clip(); g.drawImage(ph, -pw / 2, -phh / 2, pw, phh); g.restore(); }
        else g.drawImage(ph, -pw / 2, -phh / 2, pw, phh);
      }
      g.restore();
      txt(g, `= ${v}`, cx + 92 * u, cy + 6 * u, font(fitSize(g, `= ${v}`, SERIF, 72 * u, cw - 100 * u), SERIF), GOLD_HI, { alpha: a });
      txt(g, lab.toUpperCase(), cx + 94 * u, cy + 42 * u, font(20 * u, MONO, 700), DIM, { alpha: a, track: 3 * u });
    });
    // the trade you accepted
    const im = A.logos.get("meme:tradeoffer");
    if (im) {
      const mw = L.land ? L.W * 0.3 : L.W * 0.62, mh = L.land ? L.H * 0.74 : L.H * 0.34;
      const r = Math.min(mw / im.width, mh / im.height), w2 = im.width * r, h2 = im.height * r;
      const cx = L.land ? L.W * 0.78 : L.W / 2, cy = L.land ? L.H * 0.52 : L.H * 0.76;
      const at = 1.9, lt = t - at;
      if (lt >= 0) {
        const [ps2] = punch(t, at);
        g.save(); g.translate(cx, cy); g.rotate(0.03); g.scale(lt < 0.33 ? ps2 : 1, lt < 0.33 ? ps2 : 1);
        g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(-w2 / 2 + 4 * u, -h2 / 2 + 22 * u, w2 + 20 * u, h2 + 20 * u);
        g.fillStyle = "#F6F3EC"; g.fillRect(-w2 / 2 - 10 * u, -h2 / 2 - 10 * u, w2 + 20 * u, h2 + 20 * u);
        g.drawImage(im, -w2 / 2, -h2 / 2, w2, h2);
        const cap = (s: string, x2: number, y2: number, col: string) => { const fs = w2 * 0.075; g.font = font(fs, IMPACT, 900); g.textAlign = "center"; g.lineJoin = "round"; g.lineWidth = fs * 0.18; g.strokeStyle = "#000"; g.strokeText(s, x2, y2); g.fillStyle = col; g.fillText(s, x2, y2); };
        cap(usd(coin.sold), -w2 * 0.26, -h2 * 0.2, "#FF5A6E");
        cap(usd(coin.sold + coin.left), w2 * 0.24, -h2 * 0.2, "#7CF5B8");
        g.restore();
      }
    }
  },
});

// ------------------------------------------------------------------ 21–26 s: the award

const PERSONA_MEME: Record<string, Ev> = {
  paper: { name: "clown", at: 0, dur: 0, top: "", bottom: "" },
  panic: { name: "panik", at: 0, dur: 0 },
  early: { name: "pablo", at: 0, dur: 0, bottom: "left too early" },
  sniper: { name: "crabrave", at: 0, dur: 0, bottom: "sniper exits" },
  diamond: { name: "buffdoge", at: 0, dur: 0 },
  bag: { name: "dancinbois", at: 0, dur: 0, bottom: "held to zero" },
};

export const drawTrophy = (g: G, A: Assets, cx: number, cy: number, size: number, T: number, alpha = 1) => {
  const sp = A.logos.get("fx:trophy");
  if (!sp || alpha <= 0) return;
  const fr = Math.floor(((T * 18) % 36 + 36) % 36), cell = sp.width / 6;
  g.save(); g.globalAlpha *= alpha;
  g.drawImage(sp, (fr % 6) * cell, Math.floor(fr / 6) * cell, cell, cell, cx - size / 2, cy - size / 2, size, size);
  g.restore();
};

const award: Scene = {
  id: "award", label: "The award", dur: 0, glow: 0.6,
  sfx: [[0.1, "~riser", 0.16], [0.35, "~cash", 0.2], [1.2, "@wegothim", 0.95], [1.5, "~horn", 0.25]],
  draw: (c) => {
    const { g, L, A, f, t, T } = c; const u = L.u;
    g.fillStyle = "rgba(5,5,5,0.7)"; g.fillRect(0, 0, L.W, L.H);
    const tx = L.land ? L.W * 0.28 : L.W / 2, ty = L.land ? L.H * 0.52 : L.H * 0.3, ts = (L.land ? 620 : 640) * u;
    // a spotlight cone onto the trophy
    const sp = g.createRadialGradient(tx, ty - ts * 0.2, 0, tx, ty, ts * 0.8);
    sp.addColorStop(0, "rgba(244,213,138,0.22)"); sp.addColorStop(1, "rgba(244,213,138,0)");
    g.fillStyle = sp; g.fillRect(0, 0, L.W, L.H);
    // rays turning behind it
    g.save(); g.translate(tx, ty); g.rotate(T * 0.2);
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, ts * 0.9, a - 0.07, a + 0.07); g.closePath(); g.fillStyle = `rgba(244,213,138,${0.07 * fade(t, 0.2, 0.6)})`; g.fill(); }
    g.restore();
    const rise = settle(t, 0.15, 7);
    drawTrophy(g, A, tx, ty + (1 - rise) * 260 * u, ts, T, clamp(rise * 1.4));
    burst(g, L, tx, ty - ts * 0.25, t, 1.5, "244,213,138", 50, 1.4);
    // paper confetti when the name is read
    if (t > 1.5) for (let i = 0; i < 60; i++) {
      const lt = t - 1.5 - seeded(i) * 0.4; if (lt < 0) continue;
      const x = seeded(i * 3.7) * L.W + Math.sin(lt * 3 + i) * 30 * u, y = -40 * u + lt * (260 + seeded(i * 5.3) * 300) * u;
      g.save(); g.translate(x, y); g.rotate(lt * (2 + seeded(i) * 4)); g.fillStyle = i % 4 ? "#F6F3EC" : "#D6B26A"; g.fillRect(-12 * u, -8 * u, 24 * u, 16 * u); g.restore();
    }
    const x = L.land ? L.W * 0.5 : L.x, w = L.land ? L.W * 0.3 : L.w;
    const y0 = L.land ? L.H * 0.2 : L.H * 0.53;
    txt(g, "AND THE PAPER HANDS AWARD", x, y0, font(fitSize(g, "AND THE PAPER HANDS AWARD", MONO, 28 * u, w, 800), MONO, 800), GOLD, { alpha: fade(t, 0.3), track: 5 * u });
    txt(g, "GOES TO...", x, y0 + 44 * u, font(28 * u, MONO, 800), GOLD, { alpha: fade(t, 0.6), track: 5 * u });
    scramble(g, f.display, x, y0 + 130 * u, (L.land ? 64 : 70) * u, "#F2F2F2", t, 1.0, { track: 2 * u });
    const nm = f.persona.name.toUpperCase() + ".", ns = fitSize(g, nm, IMPACT, (L.land ? 120 : 130) * u, w, 900);
    if (t >= 1.5) {
      const [ps] = punch(t, 1.5);
      g.save(); g.translate(x, y0 + 150 * u + ns); g.scale(ps, ps);
      g.font = font(ns, IMPACT, 900); g.textAlign = "left"; g.fillStyle = foil(g, 0, -ns, w, 0, T * 0.06); g.fillText(nm, 0, 0);
      g.restore();
    }
    txt(g, f.persona.line, x, y0 + 200 * u + ns, font(fitSize(g, f.persona.line, SERIF, 44 * u, w), SERIF), CREAM, { alpha: fade(t, 1.8) });
    // score as a fat bar
    const sy = y0 + 280 * u + ns, sw = w * Math.min(1, f.score / 100) * quint((t - 1.9) / 0.8);
    txt(g, `PAPER HANDS SCORE  ${Math.round(f.score * quint((t - 1.9) / 0.8))}/100`, x, sy, font(22 * u, MONO, 800), DIM, { alpha: fade(t, 1.9), track: 3 * u });
    g.save(); g.globalAlpha *= fade(t, 1.9); g.fillStyle = "rgba(236,230,218,0.1)"; g.fillRect(x, sy + 16 * u, w, 18 * u); g.fillStyle = RED2; g.fillRect(x, sy + 16 * u, sw, 18 * u); g.restore();
    const pm = PERSONA_MEME[f.persona.id] ?? PERSONA_MEME.paper;
    // achievement unlocked: the banner slides down from the top
    sticker(g, L, A, { name: "achievement", at: 0.3, dur: 2.4, rot: 0 }, t, L.W / 2, L.H * (L.land ? 0.12 : 0.1), L.W * (L.land ? 0.34 : 0.8), L.H * 0.12);
    // the persona's meme, as a small sticker in the free corner
    sticker(g, L, A, { ...pm, at: 2.4, dur: c.d - 2.4, rot: 6 }, t, L.land ? L.W * 0.86 : L.W * 0.76, L.land ? L.H * 0.76 : L.H * 0.87, L.land ? L.W * 0.17 : L.W * 0.38, L.land ? L.H * 0.36 : L.H * 0.19);
  },
};

// ------------------------------------------------------------------ 26–30 s: WANTED (also the share card)

export const drawWanted = (g: G, L: Layout, A: Assets, f: FSnap, token: string | null, t: number, T: number) => {
  const u = L.u, land = L.land;
  const coin = (token ? f.coins.find((c) => c.token === token) : f.coins[0]) ?? null;
  // the poster: warm dark paper with a gold rule, studs at the corners
  const bg = g.createLinearGradient(0, 0, 0, L.H); bg.addColorStop(0, "#17110a"); bg.addColorStop(1, "#0a0705");
  g.fillStyle = bg; g.fillRect(0, 0, L.W, L.H);
  dotGrid(g, L, T, 0.25, L.W / 2, L.H * 0.45);
  const inset = 26 * u;
  g.save(); g.globalAlpha *= fade(t, 0.05, 0.4); rrect(g, inset, inset, L.W - inset * 2, L.H - inset * 2, 10 * u); g.strokeStyle = foil(g, 0, 0, L.W, L.H, T * 0.04); g.lineWidth = 4 * u; g.stroke();
  rrect(g, inset + 14 * u, inset + 14 * u, L.W - inset * 2 - 28 * u, L.H - inset * 2 - 28 * u, 6 * u); g.strokeStyle = "rgba(214,178,106,0.35)"; g.lineWidth = 1.5 * u; g.stroke();
  for (const [sx, sy] of [[inset + 30 * u, inset + 30 * u], [L.W - inset - 30 * u, inset + 30 * u], [inset + 30 * u, L.H - inset - 30 * u], [L.W - inset - 30 * u, L.H - inset - 30 * u]]) { g.beginPath(); g.arc(sx, sy, 7 * u, 0, Math.PI * 2); g.fillStyle = foil(g, sx - 7 * u, sy - 7 * u, sx + 7 * u, sy + 7 * u); g.fill(); }
  g.restore();
  // WANTED
  const cx = L.W / 2;
  const tw = land ? L.W * 0.46 : L.W * 0.86, tX = land ? L.W * 0.69 : cx, tY = land ? L.H * 0.27 : L.H * 0.135;
  const ws = fitSize(g, "WANTED", SERIF, (land ? 250 : 270) * u, tw);
  const [p0] = punch(t, 0.1);
  g.save(); g.translate(tX, tY); g.scale(t < 0.43 ? p0 : 1, t < 0.43 ? p0 : 1);
  g.font = font(ws, SERIF); g.textAlign = "center"; g.fillStyle = foil(g, -tw / 2, -ws, tw / 2, 0, T * 0.05); (g as any).letterSpacing = `${ws * 0.04}px`; g.fillText("WANTED", 0, 0); (g as any).letterSpacing = "0px";
  g.restore();
  const bandY = tY + 30 * u, bw = Math.min(tw, width(g, "FOR PAPER HANDS", font(40 * u, MONO, 800), 10 * u) + 60 * u);
  g.save(); g.globalAlpha *= fade(t, 0.35, 0.2); g.fillStyle = RED2; g.fillRect(tX - bw / 2, bandY, bw, 62 * u); g.restore();
  txt(g, "FOR PAPER HANDS", tX, bandY + 45 * u, font(40 * u, MONO, 800), "#fff", { align: "center", alpha: fade(t, 0.35, 0.2), track: 10 * u });
  // the mugshot: the coin's logo as a halftone print in front of a height chart
  const ms = land ? L.H * 0.6 : L.W * 0.62, mx = land ? L.W * 0.27 : cx, my = land ? L.H * 0.47 : L.H * 0.39;
  g.save(); g.globalAlpha *= fade(t, 0.2, 0.4);
  rrect(g, mx - ms / 2, my - ms / 2, ms, ms, 8 * u); g.fillStyle = "#0b0907"; g.fill(); g.clip();
  for (let i = 0; i <= 10; i++) { const yy = my + ms / 2 - (i / 10) * ms; g.fillStyle = "rgba(236,230,218,0.16)"; g.fillRect(mx - ms / 2, yy, ms, 1.5 * u); if (i % 2 === 0 && i) txt(g, `${i * 10}x`, mx - ms / 2 + 12 * u, yy - 8 * u, font(18 * u, MONO, 700), "rgba(236,230,218,0.4)"); }
  if (coin) halftone(g, A, f, coin.token, mx, my - ms * 0.04, ms * 0.82, t, 0.25, T, 1);
  g.restore();
  g.save(); g.globalAlpha *= fade(t, 0.2, 0.4); rrect(g, mx - ms / 2, my - ms / 2, ms, ms, 8 * u); g.strokeStyle = foil(g, mx - ms / 2, my - ms / 2, mx + ms / 2, my + ms / 2, T * 0.05); g.lineWidth = 3 * u; g.stroke(); g.restore();
  // the booking placard under the mugshot
  const pw = ms * 0.86, ph = 92 * u, py = my + ms / 2 - ph - 18 * u;
  g.save(); g.globalAlpha *= fade(t, 0.5, 0.3); g.fillStyle = "#0b0907"; g.fillRect(mx - pw / 2, py, pw, ph); g.strokeStyle = "#ECE6DA"; g.lineWidth = 2 * u; g.strokeRect(mx - pw / 2, py, pw, ph); g.restore();
  txt(g, "MONTRA PD  ·  2026", mx, py + 28 * u, font(18 * u, MONO, 700), DIM, { align: "center", alpha: fade(t, 0.5), track: 4 * u });
  txt(g, coin ? `$${sym(f, coin.token)}  ·  ${f.display}` : f.display, mx, py + 70 * u, font(fitSize(g, coin ? `$${sym(f, coin.token)}  ·  ${f.display}` : f.display, MONO, 30 * u, pw - 30 * u, 800), MONO, 800), "#F2F2F2", { align: "center", alpha: fade(t, 0.5), track: 1 * u });
  // the charges
  const cxL = land ? L.W * 0.51 : L.x + 10 * u, cw = land ? L.W * 0.42 : L.w - 20 * u;
  let cy = land ? L.H * 0.45 : L.H * 0.66;
  txt(g, "CHARGES", cxL, cy, font(20 * u, MONO, 800), GOLD, { alpha: fade(t, 0.7), track: 6 * u });
  const ch: [string, string][] = [];
  if (coin) {
    if (coin.mcapEntry) ch.push(["01", `Bought $${sym(f, coin.token)} at ${mc(coin.mcapEntry)} MC`]);
    ch.push([String(ch.length + 1).padStart(2, "0"), `Sold at ${coin.key.mcapSell ? mc(coin.key.mcapSell) : usd(coin.sold)}${coin.tookX != null ? ` (${xStr(coin.tookX)})` : ""}`]);
    ch.push([String(ch.length + 1).padStart(2, "0"), `It ran to ${coin.key.mcapPeak ? mc(coin.key.mcapPeak) : "its ATH"}${coin.xFromEntry && coin.xFromEntry >= 1.25 ? `: ${xStr(coin.xFromEntry)} from entry` : `: ${xStr(coin.xAfterSell)} after`}`]);
  } else ch.push(["01", f.persona.line]);
  ch.forEach(([n, s], i) => {
    const yy = cy + 54 * u + i * 58 * u, a = fade(t, 0.8 + i * 0.15, 0.25);
    txt(g, n, cxL, yy, font(26 * u, MONO, 800), RED2, { alpha: a });
    txt(g, s, cxL + 56 * u, yy, font(fitSize(g, s, SERIF, 40 * u, cw - 60 * u), SERIF), "#F2F2F2", { alpha: a });
  });
  cy += 54 * u + ch.length * 58 * u + 30 * u;
  // the bounty
  if (coin) {
    txt(g, "BOUNTY · LEFT ON THE TABLE", cxL, cy + 10 * u, font(20 * u, MONO, 800), GOLD, { alpha: fade(t, 1.3), track: 5 * u });
    const bs = fitSize(g, usd(coin.left), SERIF, (land ? 150 : 160) * u, cw * 0.7);
    if (t >= 1.4) { const [ps] = punch(t, 1.4); g.save(); g.translate(cxL, cy + 20 * u + bs * 0.9); g.scale(ps, ps); foilText(g, usd(coin.left), 0, 0, bs, SERIF, T); g.restore(); }
  }
  // the rubber stamp, across the poster
  if (t >= 1.75) {
    const [ps, fl] = punch(t, 1.75);
    if (fl) { g.save(); g.globalAlpha = 0.18; g.fillStyle = RED2; g.fillRect(0, 0, L.W, L.H); g.restore(); }
    const sx = land ? L.W * 0.82 : L.W * 0.7, sy = land ? L.H * 0.8 : L.H * 0.86;
    g.save(); g.translate(sx, sy); g.rotate(-0.22); g.scale(ps, ps); g.globalAlpha *= 0.92;
    const sf = font(64 * u, IMPACT, 900), sw = width(g, "NGMI", sf) + 48 * u;
    g.strokeStyle = RED2; g.lineWidth = 8 * u; g.strokeRect(-sw / 2, -50 * u, sw, 100 * u);
    g.fillStyle = RED2; g.font = sf; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("NGMI", 0, 4 * u);
    g.restore();
  }
  // footer: verdict + where to get yours
  const fy = L.H - inset - 44 * u;
  const chip = `${f.persona.name.toUpperCase()} · SCORE ${f.score}/100`, cf = font(20 * u, MONO, 800), cw3 = width(g, chip, cf, 3 * u) + 34 * u;
  const fa = fade(t, 1.6, 0.4), fx = inset + 40 * u;
  g.save(); g.globalAlpha *= fa; rrect(g, fx, fy - 30 * u, cw3, 46 * u, 23 * u); g.fillStyle = foil(g, fx, fy - 30 * u, fx + cw3, fy + 16 * u, T * 0.05); g.fill(); g.restore();
  txt(g, chip, fx + cw3 / 2, fy + 1 * u, cf, "#16130F", { align: "center", alpha: fa, track: 3 * u });
  const uw = width(g, "montrafumbles.pages.dev", font(24 * u, MONO, 700), 1 * u);
  mark(g, L.W - inset - 40 * u - uw - 30 * u, fy - 8 * u, 34 * u, ICE, fa);
  txt(g, "montrafumbles.pages.dev", L.W - inset - 40 * u, fy, font(24 * u, MONO, 700), CREAM, { align: "right", alpha: fa, track: 1 * u });
};

const wanted = (token: string | null): Scene => ({
  id: "card", label: "Wanted", dur: 0, glow: 0,
  sfx: [[0.1, "@vineboom", 0.9], [0.4, "~whoosh", 0.15], [1.4, "@kaching", 0.5], [1.75, "@metalpipe", 0.7], [0.0, "@tbc", 0.9]],
  draw: (c) => {
    const { g, L, t } = c;
    const sh = shake(L, t, [0.1, 1.75]);
    const k = lerp(1.06, 1, settle(t, 0, 8)) + 0.015 * clamp(t / Math.max(1, c.d));
    g.save(); g.translate(L.W / 2 + sh.x, L.H / 2 + sh.y); g.scale(k, k); g.translate(-L.W / 2, -L.H / 2);
    drawWanted(g, L, c.A, c.f, token, t, c.T);
    g.restore();
    // the freeze-frame ending: sepia wash and the arrow
    const tb = c.d - 1.15;
    if (t >= tb) {
      const k2 = clamp((t - tb) / 0.12), u = L.u;
      g.save(); g.globalAlpha = 0.32 * k2; g.fillStyle = "#7a5a2a"; g.fillRect(0, 0, L.W, L.H); g.restore();
      const aw = (L.land ? 560 : 640) * u, ah = 110 * u, ax = L.W - aw - 60 * u + (1 - quint((t - tb) / 0.3)) * 400 * u, ay = L.land ? L.H * 0.8 - ah : L.H * 0.565;
      g.save(); g.globalAlpha *= k2;
      g.beginPath(); g.moveTo(ax, ay + ah / 2); g.lineTo(ax + ah * 0.6, ay); g.lineTo(ax + aw, ay); g.lineTo(ax + aw, ay + ah); g.lineTo(ax + ah * 0.6, ay + ah); g.closePath();
      g.fillStyle = "#E9D9A6"; g.fill(); g.lineWidth = 6 * u; g.strokeStyle = "#2a2014"; g.stroke();
      g.font = font(52 * u, IMPACT, 900); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#2a2014"; g.fillText("TO BE CONTINUED", ax + aw * 0.56, ay + ah / 2 + 2 * u);
      g.restore();
    }
    // light sweep
    const e = inOut((t - 2.2) / 1.0);
    if (e > 0 && e < 1) { const cx = lerp(-0.3, 1.3, e) * L.W; g.save(); g.globalAlpha = 0.08; g.fillStyle = "#F8E2A6"; g.beginPath(); g.moveTo(cx - 0.12 * L.W, 0); g.lineTo(cx, 0); g.lineTo(cx - 0.35 * L.H, L.H); g.lineTo(cx - 0.12 * L.W - 0.35 * L.H, L.H); g.closePath(); g.fill(); g.restore(); }
  },
});

// ------------------------------------------------------------------ running order + music cues

export type Cue = [from: number, to: number, mode: "tension" | "drop" | "stop" | "half" | "outro" | "intro"];

export function buildMog(f: FSnap, token?: string | null): Scene[] {
  const coin = (token ? f.coins.find((c) => c.token === token) : f.coins[0]) ?? null;
  const ch = coin ? f.charts.find((c) => c.token === coin.token) : f.charts[0];
  const s = coin ? coin.key : ch ? f.sells.find((x) => x.token === ch.token && Math.abs(x.at - ch.sellAt) < 1) ?? null : null;
  const list: [Scene, number][] = [[cold(coin), 3.0]];
  if (ch && s) list.push([replayMog(ch, coin, s), 14.0]);
  if (coin) list.push([math(coin), 4.4]);
  const used = list.reduce((a, [, d]) => a + d, 0);
  const rest = FILM_SEC - used;
  list.push([award, rest - 4.3], [wanted(coin?.token ?? null), 4.3]);
  return list.map(([sc, d]) => {
    let sfx: Hit[] = sc.sfx;
    if (sc.id === "replay" && ch && s) {
      const { hasEntry, tA, tB, tS, tP, tK } = replayClock(ch, d);
      sfx = [[tA, "~whoosh", 0.14], [tS, "~scratch", 0.7], [tS + 0.04, "@vineboom", 1], [tS + 0.04, "~boom", 0.6], [tP - 1.0, "~riser", 0.16], [tK, "~horn", 0.3], [tK, "~boom", 0.7]];
      for (const e of tradeMemes(ch, coin, s, d)) if (e.sfx) sfx.push([e.at, e.sfx, e.sfx.startsWith("@") ? 0.85 : 0.25]);
    }
    return { ...sc, dur: d, sfx };
  });
}

/** Where the beat sits in the film: tension to the sell, a dead stop on the freeze, the drop for the run, half-time
 * for the award, the outro on the poster. */
export function musicCues(scenes: Scene[], f: FSnap, token?: string | null): Cue[] {
  const st: number[] = []; let at = 0; for (const s of scenes) { st.push(at); at += s.dur; }
  const idx = (id: string) => scenes.findIndex((s) => s.id === id);
  const out: Cue[] = [[0, scenes[0].dur, "intro"]];
  const r = idx("replay");
  const coin = (token ? f.coins.find((c) => c.token === token) : f.coins[0]) ?? null;
  const ch = coin ? f.charts.find((c) => c.token === coin.token) : f.charts[0];
  if (r >= 0 && ch) {
    const { tS, tP } = replayClock(ch, scenes[r].dur);
    out.push([st[r], st[r] + tS, "tension"], [st[r] + tS, st[r] + tP, "stop"], [st[r] + tP, st[r] + scenes[r].dur, "drop"]);
  }
  const m = idx("math"); if (m >= 0) out.push([st[m], st[m] + scenes[m].dur, "drop"]);
  const a = idx("award"); if (a >= 0) out.push([st[a], st[a] + scenes[a].dur, "half"]);
  const c = idx("card"); if (c >= 0) out.push([st[c], FILM_SEC, "outro"]);
  return out;
}

export const buildFilm = buildMog;
void cubic; void easeIn; void FAINT; void ITALIC; void runs; void GREEN; void GOLD; void kicker; void stamp;
