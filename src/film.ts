// Montra Fumbles · the film. 20 seconds, one template: the hook, the replay of your biggest fumble on the coin's real
// candles (you sell, it runs, the gap fills with gold and a counter keeps score), a faster second replay, the damage,
// the verdict, and the scoreboard. Every scene lays itself out from the frame, so 9:16, 16:9 and the live view at any
// window size come from the same code. Only the wallet's numbers, dates, candles and logos change.
import {
  type Assets, BG, CREAM, DIM, FAINT, type G, GOLD, GOLD_DEEP, GOLD_HI, ICE, ITALIC, MONO, RED, SERIF,
  clamp, compact, cubic, easeIn, fade, fitSize, foil, foilText, font, inOut, lerp, mark, money, quint, rise, rrect, runs, seeded, settle, txt, width,
} from "./draw";
import { type Layout, background, layout } from "./scenes";
import type { Chart, Coin, FSnap, Sell } from "./data";

export { layout };
export type { Layout };
export const FPS = 30;
export const FILM_SEC = 30;
export const TR = 0.5;

type C = { g: G; L: Layout; A: Assets; f: FSnap; t: number; T: number; d: number };
export type Hit = [at: number, name: string, gain: number];
export type Scene = { id: string; label: string; dur: number; sfx: Hit[]; glow?: number; draw: (c: C) => void };

const UP = GOLD_HI;
const DOWN = "rgba(236,230,218,0.5)";
export const usd = (v: number) => (Math.abs(v) >= 1e5 ? compact(v) : money(v));
export const sym = (f: FSnap, a?: string | null) => (a ? f.tokens[a]?.symbol ?? "?" : "?");
export const xStr = (m: number) => (m >= 100 ? Math.round(m) + "x" : m >= 10 ? m.toFixed(1) + "x" : m.toFixed(2).replace(/0$/, "") + "x");
export const day = (ms: number) => new Date(ms).toLocaleDateString("en-US", { day: "numeric", month: "short", timeZone: "UTC" }).toUpperCase();
export const dur = (ms: number) => (ms < 3600e3 ? `${Math.max(1, Math.round(ms / 60e3))} min` : ms < 48 * 3600e3 ? `${Math.round(ms / 3600e3)} h` : `${Math.round(ms / 864e5)} days`);

/** A coin face: the real logo in a thin gold ring, or a monogram. */
export const coinFace = (g: G, A: Assets, f: FSnap, a: string, cx: number, cy: number, r: number, alpha = 1) => {
  if (alpha <= 0) return;
  g.save(); g.globalAlpha *= clamp(alpha);
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fillStyle = foil(g, cx - r, cy - r, cx + r, cy + r); g.fill();
  g.beginPath(); g.arc(cx, cy, r * 0.9, 0, Math.PI * 2); g.fillStyle = "#0b0a09"; g.fill(); g.clip();
  const im = A.logos.get(a);
  if (im) g.drawImage(im, cx - r * 0.9, cy - r * 0.9, r * 1.8, r * 1.8);
  else {
    const bg = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r); bg.addColorStop(0, "#21443F"); bg.addColorStop(1, "#0E1F1C");
    g.fillStyle = bg; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    const m = sym(f, a).replace(/[^A-Za-z0-9]/g, "").slice(0, 1).toUpperCase() || "?";
    txt(g, m, cx, cy + r * 0.36, font(r * 1.1, ITALIC), foil(g, cx - r, cy - r, cx + r, cy + r), { align: "center" });
  }
  g.restore();
};

/** A rolling-digit counter (the odometer): digits carry like a real meter. */
export const odo = (g: G, v: number, x: number, y: number, size: number, fill: string | CanvasGradient, align: "left" | "center" | "right" = "left") => {
  const total = Math.max(0, v);
  const digits = Math.max(1, String(Math.floor(total)).length);
  const f = font(size, SERIF);
  const cw = width(g, "0", f) * 1.0, comma = width(g, ",", f), pre = width(g, "$", f) + size * 0.02;
  const wsum = pre + digits * cw + Math.floor((digits - 1) / 3) * comma;
  let cx = align === "center" ? x - wsum / 2 : align === "right" ? x - wsum : x;
  txt(g, "$", cx, y, f, fill); cx += pre;
  g.save(); g.beginPath(); g.rect(cx - 4, y - size * 0.9, wsum + 8, size * 1.1); g.clip();
  const whole = Math.floor(total), frac = total - whole;
  for (let k = digits - 1; k >= 0; k--) {
    const d = Math.floor(total / 10 ** k) % 10;
    const fr = k === 0 ? frac : whole % 10 ** k === 10 ** k - 1 ? frac : 0;
    txt(g, String(d), cx + cw / 2, y - fr * size, f, fill, { align: "center" });
    txt(g, String((d + 1) % 10), cx + cw / 2, y + (1 - fr) * size, f, fill, { align: "center" });
    cx += cw;
    if (k > 0 && k % 3 === 0) { txt(g, ",", cx, y, f, fill); cx += comma; }
  }
  g.restore();
  return wsum;
};

/** A gold-ruled tag: "SOLD BEFORE A 12.4x". Presses in (scale settles from 1.4). */
export const stamp = (g: G, s: string, x: number, y: number, size: number, t: number, at: number, T: number, align: "left" | "center" = "left") => {
  if (t < at) return;
  const f = font(size, MONO, 700);
  const w = width(g, s, f, size * 0.12) + size * 1.4, h = size * 2.1;
  const x0 = align === "center" ? x - w / 2 : x;
  const [sc, flash] = punch(t, at);
  if (flash) { g.save(); g.globalAlpha *= flash; g.fillStyle = GOLD_HI; g.fillRect(x0 - w * 0.2, y - h * 1.2, w * 1.4, h * 2.4); g.restore(); }
  g.save();
  const ox = align === "center" ? x0 + w / 2 : x0;
  g.translate(ox, y); g.scale(sc, sc); g.translate(-ox, -y);
  rrect(g, x0, y - h / 2, w, h, h * 0.18); g.fillStyle = foil(g, x0, y - h, x0 + w, y + h, T * 0.06); g.fill();
  txt(g, s, x0 + w / 2, y + size * 0.36, f, "#16130F", { align: "center", track: size * 0.12 });
  g.restore();
};

export const kicker = (g: G, L: Layout, s: string, y: number, k: number, x = L.x) => {
  const u = L.u;
  g.save(); g.globalAlpha *= k; g.fillStyle = GOLD; g.fillRect(x, y - 11 * u, 46 * u * quint(k), 3 * u); g.restore();
  txt(g, s, x + 64 * u, y, font(26 * u, MONO, 600), GOLD, { alpha: k, track: 6 * u });
};


// ------------------------------------------------------------------ moves (from the MotionVideo Moves library, Montra-tuned, no blur)

/** Camera shake: seeded noise at 18 Hz, 5 px / 0.4° at the hit, decaying ×0.55 a frame (about 5 frames). */
export const shake = (L: Layout, t: number, hits: number[]) => {
  let x = 0, y = 0, r = 0;
  for (const h of hits) {
    const dt = t - h; if (dt < 0 || dt > 0.3) continue;
    const a = Math.pow(0.55, dt * 30);
    const k = Math.floor(dt * 18);
    x += (seeded(k * 3.1 + h) * 2 - 1) * 5 * L.u * a * 1.6;
    y += (seeded(k * 7.3 + h) * 2 - 1) * 5 * L.u * a * 1.6;
    r += (seeded(k * 1.7 + h) * 2 - 1) * 0.4 * (Math.PI / 180) * a;
  }
  return { x, y, r };
};

/** Scale punch: 1.35 → 0.96 over 4 frames (ease-in), springs back to 1 over 6. Returns [scale, flash]. */
export const punch = (t: number, at: number): [number, number] => {
  const dt = t - at;
  if (dt < 0) return [1.35, 0];
  const f1 = 4 / 30, f2 = 6 / 30;
  if (dt < f1) return [lerp(1.35, 0.96, easeIn(dt / f1)), 0];
  if (dt < f1 + f2) { const k = (dt - f1) / f2; return [0.96 + 0.04 * (1 - Math.exp(-6 * k) * Math.cos(k * 5)), dt < f1 + 1 / 30 ? 0.2 : 0]; }
  return [1, 0];
};

export const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>$";
/** Text scramble decode: fixed mono slots, glyphs change every 2 frames, slot n locks at frame 6 + 3n. */
export const scramble = (g: G, s: string, x: number, y: number, size: number, color: string, t: number, at: number, o: { align?: "left" | "right" | "center"; track?: number; muted?: string } = {}) => {
  const fr = Math.floor((t - at) * 30);
  if (fr < 0) return;
  const f = font(size, MONO, 600), tr = o.track ?? 0;
  const cw = width(g, "0", f) + tr;
  const w = cw * s.length;
  let x0 = o.align === "right" ? x - w : o.align === "center" ? x - w / 2 : x;
  for (let i = 0; i < s.length; i++, x0 += cw) {
    const ch = s[i];
    if (ch === " ") continue;
    const lock = 4 + i * Math.min(2, 22 / s.length);
    if (fr >= lock) txt(g, ch, x0, y, f, color);
    else txt(g, GLYPHS[Math.floor(seeded(i * 13.7 + Math.floor(fr / 2) * 3.3) * GLYPHS.length)], x0, y, f, o.muted ?? "rgba(214,178,106,0.6)");
  }
};

/** Split-flap: dark tiles with a hinge gap; each tile steps through glyphs and lands after a seeded 6–14 flips. */
const FLAP = " $0123456789.,KMx";
export const splitFlap = (g: G, s: string, xr: number, y: number, size: number, t: number, at: number, seed: number, color: string) => {
  if (t < at) return;
  const f = font(size, MONO, 700);
  const cw = width(g, "0", f) * 1.12, th = size * 1.3;
  let x = xr - cw * s.length;
  for (let i = 0; i < s.length; i++, x += cw) {
    const target = s[i];
    const flips = 5 + Math.floor(seeded(seed * 9.1 + i * 3.7) * 7);
    const n = Math.floor(Math.max(0, t - at) / 0.05);
    const done = n >= flips;
    const ti = FLAP.indexOf(target) < 0 ? 0 : FLAP.indexOf(target);
    const cur = done ? target : FLAP[(ti - (flips - n) + FLAP.length * 4) % FLAP.length];
    g.fillStyle = "#121110"; g.fillRect(x + 1, y - th * 0.8, cw - 2, th);
    txt(g, cur, x + cw / 2, y, f, done ? color : "rgba(236,230,218,0.7)", { align: "center" });
    // the falling half, mid-flip
    const ph = ((t - at) / 0.05) % 1;
    if (!done && t >= at) { g.fillStyle = `rgba(0,0,0,${0.4 * (1 - ph)})`; g.fillRect(x + 1, y - th * 0.8, cw - 2, th * 0.5 * (1 - ph)); }
    g.fillStyle = "#050505"; g.fillRect(x, y - th * 0.8 + th * 0.5 - 1, cw, 2);
  }
};

// ------------------------------------------------------------------ background layers (fill the frame, quietly)

/** Instanced dot grid (motionvideo.xyz Moves): a field of gold dots that swell as a slow ripple passes. */
export const dotGrid = (g: G, L: Layout, T: number, alpha = 1, cx = L.W / 2, cy = L.H * 0.45) => {
  const u = L.u, step = 38 * u;
  g.save(); g.fillStyle = "#D6B26A";
  for (let y = step / 2; y < L.H; y += step) for (let x = step / 2; x < L.W; x += step) {
    const d = Math.hypot(x - cx, y - cy) / (step * 6);
    const w = Math.max(0, Math.sin(d * 2.2 - T * 2.4)) ** 3;
    const fall = Math.max(0, 1 - Math.hypot((x - cx) / L.W, (y - cy) / L.H) * 1.35);
    const a = (0.06 + 0.26 * w) * fall * alpha;
    if (a < 0.015) continue;
    g.globalAlpha = a;
    g.beginPath(); g.arc(x, y, (1.2 + 1.8 * w) * u, 0, Math.PI * 2); g.fill();
  }
  g.restore();
};

/** A stock-ticker tape of your fumbled coins, scrolling: "$TESTICLES ▲12.4x  $1,794". */
export const ticker = (g: G, L: Layout, A: Assets, f: FSnap, T: number, y: number, alpha = 1) => {
  const u = L.u, h = 64 * u;
  if (alpha <= 0 || !f.coins.length) return;
  g.save(); g.globalAlpha *= alpha;
  g.fillStyle = "rgba(10,10,9,0.86)"; g.fillRect(0, y, L.W, h);
  g.fillStyle = "rgba(214,178,106,0.45)"; g.fillRect(0, y, L.W, 1.5 * u); g.fillRect(0, y + h - 1.5 * u, L.W, 1.5 * u);
  const items = f.coins.slice(0, 12);
  const fs = font(24 * u, MONO, 700), fv = font(24 * u, MONO, 500);
  const ws = items.map((c) => 46 * u + width(g, `$${sym(f, c.token)}`, fs) + 14 * u + width(g, `▲${xStr(c.xAfterSell)}`, fs) + 14 * u + width(g, usd(c.left), fv) + 60 * u);
  const total = ws.reduce((a, b) => a + b, 0);
  let x = -((T * 120 * u) % total);
  while (x < L.W) {
    items.forEach((c, i) => {
      if (x + ws[i] > 0 && x < L.W) {
        coinFace(g, A, f, c.token, x + 18 * u, y + h / 2, 16 * u);
        let xx = x + 46 * u;
        txt(g, `$${sym(f, c.token)}`, xx, y + h / 2 + 9 * u, fs, ICE); xx += width(g, `$${sym(f, c.token)}`, fs) + 14 * u;
        txt(g, `▲${xStr(c.xAfterSell)}`, xx, y + h / 2 + 9 * u, fs, GREEN); xx += width(g, `▲${xStr(c.xAfterSell)}`, fs) + 14 * u;
        txt(g, usd(c.left), xx, y + h / 2 + 9 * u, fv, GOLD_HI);
      }
      x += ws[i];
    });
  }
  g.restore();
};

/** A burst of short gold (or any) sparks from a point, with a triple shockwave. */
export const burst = (g: G, L: Layout, x: number, y: number, t: number, at: number, rgb = "244,213,138", n = 40, reach = 1) => {
  const bt = t - at, u = L.u;
  if (bt < 0 || bt > 0.85) return;
  const e = cubic(bt / 0.85);
  [[2.6, 0.14, 12], [1.9, 0.3, 5], [1.4, 0.85, 2]].forEach(([sc, a, lw]) => {
    g.beginPath(); g.arc(x, y, 16 * u + e * 200 * u * reach * sc / 2, 0, Math.PI * 2);
    g.strokeStyle = `rgba(${rgb},${(a * (1 - e)).toFixed(3)})`; g.lineWidth = lw * u; g.stroke();
  });
  for (let i = 0; i < n; i++) {
    const a = seeded(i * 3.3 + at) * Math.PI * 2, sp = (200 + seeded(i * 7.1 + at) * 420) * u * reach;
    const px = x + Math.cos(a) * sp * e, py = y + Math.sin(a) * sp * e + 160 * u * e * e;
    const len = 16 * u * (1 - e);
    g.strokeStyle = `rgba(${rgb},${(0.95 * (1 - e)).toFixed(3)})`; g.lineWidth = 2.4 * u;
    g.beginPath(); g.moveTo(px, py); g.lineTo(px - Math.cos(a) * len, py - Math.sin(a) * len); g.stroke();
  }
};

// ------------------------------------------------------------------ the chart replay (the hero shot)
// From the moment you bought to the top it made after you sold, on the coin's real candles, in a trading-terminal
// panel (after the "Sahi trading terminal reveal" film): BOUGHT drops in green, the candles run to your exit, SOLD
// hits in red, then the price keeps going to its ATH while the gap fills gold. The multiple is counted from your
// entry: what you took, against what it did.

export const GREEN = "#2EBD85", RED2 = "#F0485A";
/** The film can ask the replay to step its numbers back while a meme is on screen. */
export const FX = { statsAlpha: 1, freezeZoom: true };
type Geo = { x0: number; x1: number; y0: number; y1: number; px0: number; py0: number; px1: number; py1: number; vy0: number };
export const chartGeo = (L: Layout): Geo => {
  const u = L.u;
  const p = L.land ? { px0: L.x - 20 * u, px1: L.W * 0.61, py0: L.H * 0.13, py1: L.H * 0.9 } : { px0: 40 * u, px1: L.W - 40 * u, py0: L.top + 10 * u, py1: L.H * 0.62 };
  const head = 118 * u, axisW = 150 * u, timeH = 46 * u;
  const x0 = p.px0 + 28 * u, x1 = p.px1 - axisW, y0 = p.py0 + head + 20 * u, yb = p.py1 - timeH;
  const volH = (yb - y0) * 0.16;
  return { ...p, x0, x1, y0, y1: yb - volH - 14 * u, vy0: yb - volH };
};

/** The replay's clock: entry, exit, peak indices and when each beat lands. */
export const replayClock = (ch: Chart, d: number) => {
  const cs = ch.candles;
  const idx = (ms: number) => Math.max(0, Math.min(cs.length - 1, cs.findIndex((c) => c[0] + ch.step > ms) < 0 ? cs.length - 1 : cs.findIndex((c) => c[0] + ch.step > ms)));
  const iSell = idx(ch.sellAt);
  const hasEntry = ch.entryAt != null && ch.entryPx != null && ch.entryAt >= cs[0][0] && ch.entryAt < ch.sellAt;
  const iBuy = hasEntry ? Math.min(iSell, idx(ch.entryAt as number)) : -1;
  let iPeak = iSell;
  for (let i = iSell; i < cs.length; i++) if (cs[i][2] > cs[iPeak][2]) iPeak = i;
  const tA = 0.3;
  const tB = hasEntry ? 1.0 : tA;
  const tS = hasEntry ? Math.min(4.2, d * 0.3) : 2.2;
  const tP = tS + (d >= 12 ? 1.7 : 0.55);
  const tK = Math.max(tP + 2.4, d - (d >= 12 ? 3.4 : 1.6));
  return { iBuy, iSell, iPeak, hasEntry, tA, tB, tS, tP, tK };
};

export const niceStep = (span: number, n: number) => { const raw = span / n; const p = 10 ** Math.floor(Math.log10(raw)); const k = raw / p; return (k < 1.5 ? 1 : k < 3 ? 2 : k < 7 ? 5 : 10) * p; };
export const mc = (v: number) => (v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${(v / 1e3).toFixed(1)}K` : `$${Math.round(v)}`);
export const hhmm = (ms: number, step: number) => { const d = new Date(ms); return step >= 4 * 3600e3 ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : d.toISOString().slice(11, 16); };

/** A marker pill on the chart: a coloured pill with a pointer onto a dot (BOUGHT / SOLD). */
export const pin = (g: G, L: Layout, x: number, y: number, lab: string, col: string, k: number, x0: number, x1: number, below = false) => {
  const u = L.u, sk = clamp(k);
  if (sk <= 0) return;
  const lf = font(21 * u, MONO, 800), lw = width(g, lab, lf, 3 * u) + 28 * u, lh = 38 * u;
  const my = below ? y + 56 * u + (1 - sk) * 100 * u : y - 56 * u - (1 - sk) * 100 * u;
  const lx = clamp(x - lw / 2, x0, x1 - lw);
  g.save(); g.globalAlpha *= clamp(sk * 1.6);
  rrect(g, lx, my - lh / 2, lw, lh, lh / 2); g.fillStyle = col; g.fill();
  g.beginPath();
  if (below) { g.moveTo(x - 8 * u, my - lh / 2 + 1); g.lineTo(x + 8 * u, my - lh / 2 + 1); g.lineTo(x, my - lh / 2 - 11 * u); }
  else { g.moveTo(x - 8 * u, my + lh / 2 - 1); g.lineTo(x + 8 * u, my + lh / 2 - 1); g.lineTo(x, my + lh / 2 + 11 * u); }
  g.closePath(); g.fill();
  txt(g, lab, lx + lw / 2, my + 8 * u, lf, col === GREEN ? "#06140E" : ICE, { align: "center", track: 3 * u });
  g.beginPath(); g.arc(x, y, 8 * u, 0, Math.PI * 2); g.fillStyle = ICE; g.fill(); g.lineWidth = 3 * u; g.strokeStyle = col; g.stroke();
  g.restore();
};

export const axisTag = (g: G, L: Layout, x1: number, y: number, s: string, col: string, dark = false) => {
  const u = L.u, f = font(19 * u, MONO, 700), w = width(g, s, f) + 18 * u;
  rrect(g, x1 + 6 * u, y - 15 * u, w, 30 * u, 5 * u); g.fillStyle = col; g.fill();
  txt(g, s, x1 + 15 * u, y + 7 * u, f, dark ? "#0b0a09" : ICE);
};

export const replay = (ch: Chart, coin: Coin | null, s: Sell): Scene => ({
  id: "replay", label: "Your fumble", dur: 0, glow: 0.2,
  sfx: [],
  draw: (c) => {
    const { g, L, A, f, t, T, d } = c; const u = L.u;
    const cs = ch.candles.map((x) => [...x]) as typeof ch.candles;
    const k0 = replayClock(ch, d);
    const { iBuy, iSell, iPeak, hasEntry, tA, tB, tS, tP, tK } = k0;
    if (cs[iPeak][2] < ch.peakPx) cs[iPeak][2] = ch.peakPx; // the true high after the sale is the peak
    const circ = ch.circ || f.tokens[ch.token]?.circ || 0;
    const M = (p: number) => (circ ? p * circ : p);
    const entry = hasEntry ? (ch.entryPx as number) : s.px;
    // terminal mode over a live dot field
    g.fillStyle = "rgba(5,5,5,0.7)"; g.fillRect(0, 0, L.W, L.H);
    dotGrid(g, L, T, 0.55, L.land ? L.W * 0.8 : L.W / 2, L.land ? L.H * 0.5 : L.H * 0.85);
    const sh = shake(L, t, [hasEntry ? tB + 0.05 : -9, tS + 0.05, tK]);
    const push = t < tK ? 1 + 0.018 * clamp(t / tK) : 1.018 + 0.03 * (1 - Math.exp(-(t - tK) * 40)) + 0.01 * (t - tK) / Math.max(0.5, d - tK);
    // freeze on the sell: the camera dives at your exit while everything holds still
    const fz = FX.freezeZoom && tP - tS > 1 ? Math.sin(Math.PI * clamp((t - tS) / (tP - tS))) : 0;
    const geo0 = chartGeo(L), fx = lerp(geo0.x0, geo0.x1, (iSell + 0.5) / Math.max(1, iPeak + 1)), fy = (geo0.y0 + geo0.y1) / 2 + (geo0.y1 - geo0.y0) * 0.25;
    const zf = 1 + 0.32 * inOut(fz);
    g.save();
    g.translate(L.W / 2 + sh.x, L.H / 2 + sh.y); g.rotate(sh.r); g.scale(push, push); g.translate(-L.W / 2, -L.H / 2);
    g.translate(fx, fy); g.scale(zf, zf); g.translate(-fx, -fy);
    const tail = iPeak; // the story ends at the top: no candles after the ATH
    const b0 = hasEntry ? iBuy + 1 : iSell + 1;
    let n: number;
    if (t < tB) n = b0 * inOut((t - tA) / Math.max(0.2, tB - tA));
    else if (t < tS) n = b0 + (iSell + 1 - b0) * inOut((t - tB - 0.15) / Math.max(0.3, tS - tB - 0.15));
    else if (t < tP) n = iSell + 1;
    else if (t < tK) n = iSell + 1 + (iPeak - iSell) * inOut((t - tP) / (tK - tP));
    else n = iPeak + 1;
    n = Math.max(1, n);
    const full = Math.floor(n), part = n - full;
    const vis = cs.slice(0, Math.min(cs.length, full + (part > 0 ? 1 : 0))).map((x, i) => (i < full ? x : [x[0], x[1], lerp(x[1], x[2], part), lerp(x[1], x[3], part), lerp(x[1], x[4], part), x[5] * part] as typeof x));
    const { x0, x1, y0, y1, px0, py0, px1, py1, vy0 } = chartGeo(L);
    const pk = settle(t, 0, 10);
    g.save(); g.globalAlpha *= clamp(pk * 1.4);
    rrect(g, px0, py0, px1 - px0, py1 - py0, 18 * u); g.fillStyle = "rgba(10,10,9,0.94)"; g.fill();
    g.strokeStyle = "rgba(214,178,106,0.3)"; g.lineWidth = 1.5 * u; g.stroke();
    g.fillStyle = "rgba(236,230,218,0.06)"; g.fillRect(px0 + 1, py0 + 100 * u, px1 - px0 - 2, 1.5 * u);
    g.restore();
    // header
    const cur = vis[vis.length - 1] ?? cs[0];
    const r = 34 * u, hx = px0 + 28 * u, hy = py0 + 52 * u;
    coinFace(g, A, f, ch.token, hx + r, hy, r, fade(t, 0.1));
    const pair = sym(f, ch.token), pf = font(fitSize(g, pair, SERIF, 50 * u, (px1 - px0) * 0.4), SERIF);
    txt(g, pair, hx + r * 2 + 18 * u, hy - 2 * u, pf, ICE, { alpha: fade(t, 0.12) });
    const chip = ch.interval.toUpperCase(), cx0 = hx + r * 2 + 30 * u + width(g, pair, pf), cf = font(18 * u, MONO, 700), cw0 = width(g, chip, cf, 2 * u) + 20 * u;
    g.save(); g.globalAlpha *= fade(t, 0.18); rrect(g, cx0, hy - 26 * u, cw0, 32 * u, 6 * u); g.fillStyle = "rgba(236,230,218,0.08)"; g.fill(); g.restore();
    txt(g, chip, cx0 + 10 * u, hy - 4 * u, cf, CREAM, { alpha: fade(t, 0.18), track: 2 * u });
    txt(g, "/HYPE · MONTRA · MCAP", hx + r * 2 + 18 * u, hy + 30 * u, font(17 * u, MONO, 500), FAINT, { alpha: fade(t, 0.2), track: 2 * u });
    txt(g, `MC ${mc(M(cur[4]))}`, px1 - 28 * u, hy - 2 * u, font(30 * u, MONO, 700), cur[4] >= cur[1] ? GREEN : RED2, { align: "right", alpha: fade(t, 0.25) });
    txt(g, "YOUR TRADE · REPLAY", px1 - 28 * u, hy + 30 * u, font(17 * u, MONO, 700), GOLD, { align: "right", alpha: fade(t, 0.25), track: 3 * u });
    // the frame: holds on the history to your exit, widens with the run, then re-frames on it
    let lo = Infinity, hi = 0;
    for (let i = 0; i <= iSell; i++) { lo = Math.min(lo, cs[i][3]); hi = Math.max(hi, cs[i][2]); }
    for (const x of vis) { lo = Math.min(lo, x[3]); hi = Math.max(hi, x[2]); }
    lo = Math.min(lo, ch.sellPx, entry); hi = Math.max(hi, ch.sellPx * 1.02, entry);
    if (t > tP) {
      let hiP = Math.max(ch.sellPx, entry) * 1.02, loP = Math.min(ch.sellPx, entry);
      for (let i = Math.max(0, Math.min(iSell, iBuy < 0 ? iSell : iBuy) - 2); i < vis.length; i++) { hiP = Math.max(hiP, vis[i][2]); loP = Math.min(loP, vis[i][3]); }
      const k = inOut((t - tP) / 0.7);
      hi = lerp(hi, Math.max(hiP, cs[iPeak][2] * 0.35), k); lo = lerp(lo, loP, k);
    }
    const pad = (hi - lo) * 0.1 || hi * 0.1;
    const top = hi + pad * 1.7, bot = Math.max(0, lo - pad);
    const Y = (p: number) => y1 - ((p - bot) / (top - bot)) * (y1 - y0);
    const N = tail + 1, cw = (x1 - x0) / N;
    const X = (i: number) => x0 + (i + 0.5) * cw;
    // grid, market-cap axis, time axis
    const gk = fade(t, 0.15, 0.5), st = niceStep(M(top) - M(bot), 5);
    g.save(); g.globalAlpha *= gk;
    for (let v = Math.ceil(M(bot) / st) * st; v <= M(top); v += st) {
      const yy = Y(circ ? v / circ : v);
      if (yy < y0 - 2 || yy > y1 + 2) continue;
      g.fillStyle = "rgba(236,230,218,0.07)"; g.fillRect(x0, yy, x1 - x0, 1 * u);
      txt(g, mc(v), x1 + 16 * u, yy + 7 * u, font(19 * u, MONO, 500), "rgba(236,230,218,0.5)");
    }
    g.fillStyle = "rgba(236,230,218,0.1)"; g.fillRect(x1, y0 - 10 * u, 1 * u, py1 - 46 * u - y0 + 10 * u);
    for (let k = 0; k < 4; k++) { const i = Math.round((k + 0.5) * (N / 4)); if (i < cs.length) txt(g, hhmm(cs[i][0], ch.step), X(i), py1 - 16 * u, font(17 * u, MONO, 500), "rgba(236,230,218,0.42)", { align: "center" }); }
    g.restore();
    // volume
    let vmax = 0; for (const x of cs.slice(0, tail + 1)) vmax = Math.max(vmax, x[5] ?? 0);
    const vh = py1 - 46 * u - vy0;
    g.save(); g.beginPath(); g.rect(x0, vy0, x1 - x0, vh); g.clip();
    vis.forEach((x, i) => { const hg = vmax > 0 ? ((x[5] ?? 0) / vmax) * vh * 0.95 : 0; g.fillStyle = x[4] >= x[1] ? "rgba(46,189,133,0.35)" : "rgba(240,72,90,0.35)"; g.fillRect(X(i) - cw * 0.3, vy0 + vh - hg, cw * 0.6, hg); });
    g.restore();
    const sx = X(iSell), sy = Y(ch.sellPx), bx = hasEntry ? X(iBuy) : sx, by = Y(entry);
    g.save(); g.beginPath(); g.rect(x0, y0 - 40 * u, x1 - x0, y1 - y0 + 40 * u); g.clip();
    // the stretch you held: a faint green band from entry to exit
    if (hasEntry && t >= tB) {
      const hk = fade(t, tB + 0.1, 0.4);
      g.save(); g.globalAlpha *= hk * 0.5;
      g.fillStyle = "rgba(46,189,133,0.08)"; g.fillRect(bx, y0, Math.max(0, X(Math.min(vis.length - 1, iSell)) - bx), y1 - y0);
      g.restore();
    }
    // the money left: gold between your exit and the price path
    if (t >= tP && vis.length > iSell + 1) {
      g.save(); g.beginPath(); g.rect(sx, y0 - 40 * u, x1 - sx, sy - y0 + 40 * u); g.clip();
      g.beginPath(); g.moveTo(sx, sy);
      for (let i = iSell; i < vis.length; i++) g.lineTo(X(i), Y(Math.max(vis[i][2] * 0.5 + Math.max(vis[i][1], vis[i][4]) * 0.5, ch.sellPx)));
      g.lineTo(X(vis.length - 1), sy); g.closePath();
      const gr = g.createLinearGradient(0, Y(hi), 0, sy);
      gr.addColorStop(0, "rgba(244,213,138,0.36)"); gr.addColorStop(1, "rgba(214,178,106,0.04)");
      g.fillStyle = gr; g.fill(); g.restore();
    }
    vis.forEach((x, i) => {
      const [, o, h, l, cl] = x;
      const col = cl >= o ? GREEN : RED2;
      g.save(); g.globalAlpha *= i > iPeak ? 0.4 : 1;
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = Math.max(1, Math.min(2.2 * u, cw * 0.14));
      g.beginPath(); g.moveTo(X(i), Y(h)); g.lineTo(X(i), Y(l)); g.stroke();
      const bw = Math.max(1.5, cw * 0.66);
      g.fillRect(X(i) - bw / 2, Math.min(Y(o), Y(cl)), bw, Math.max(1.5 * u, Math.abs(Y(o) - Y(cl))));
      g.restore();
    });
    // your other trades in the window: small B / S dots as the candles reach them
    for (const m of ch.marks) {
      const i = cs.findIndex((c2) => c2[0] + ch.step > m.at);
      if (i < 0 || i >= vis.length || Math.abs(m.at - ch.sellAt) < 1 || (hasEntry && Math.abs(m.at - (ch.entryAt as number)) < 1)) continue;
      const yy = Y(m.px), col = m.side === "buy" ? GREEN : RED2;
      g.beginPath(); g.arc(X(i), yy, 9 * u, 0, Math.PI * 2); g.fillStyle = col; g.fill();
      txt(g, m.side === "buy" ? "B" : "S", X(i), yy + 5 * u, font(13 * u, MONO, 800), m.side === "buy" ? "#06140E" : ICE, { align: "center" });
    }
    g.restore();
    // last price line + tag
    if (vis.length) {
      const lx = vis[vis.length - 1], ly = clamp(Y(lx[4]), y0, y1), lc = lx[4] >= lx[1] ? GREEN : RED2;
      g.save(); g.setLineDash([3 * u, 5 * u]); g.strokeStyle = lc; g.globalAlpha *= 0.5; g.lineWidth = 1.2 * u;
      g.beginPath(); g.moveTo(X(vis.length - 1), ly); g.lineTo(x1, ly); g.stroke(); g.restore();
      axisTag(g, L, x1, ly, mc(M(lx[4])), lc, true);
    }
    // BOUGHT: green, with a green ring and your entry line
    if (hasEntry && t >= tB) {
      const ek = settle(t, tB, 12);
      g.save(); g.globalAlpha *= clamp(ek * 1.5);
      g.strokeStyle = GREEN; g.lineWidth = 2 * u; g.setLineDash([10 * u, 7 * u]);
      g.beginPath(); g.moveTo(bx, by); g.lineTo(lerp(bx, x1, quint((t - tB - 0.05) / 0.45)), by); g.stroke(); g.setLineDash([]);
      axisTag(g, L, x1, by, mc(M(entry)), GREEN, true);
      g.restore();
      burst(g, L, bx, by, t, tB, "46,189,133", 0, 0.6);
      pin(g, L, bx, by, "BOUGHT", GREEN, ek, x0, x1, true);
    }
    // SOLD: red rings, red edge flash, red exit line
    if (t >= tS) {
      const sk = settle(t, tS, 12), rt = t - tS;
      burst(g, L, sx, sy, t, tS, "240,72,90", 0, 0.8);
      if (rt < 0.6) {
        const e = cubic(rt / 0.6), fl = (1 - e) * 0.35;
        const vg = g.createRadialGradient(L.W / 2, L.H / 2, Math.min(L.W, L.H) * 0.45, L.W / 2, L.H / 2, Math.hypot(L.W, L.H) * 0.6);
        vg.addColorStop(0, "rgba(240,72,90,0)"); vg.addColorStop(1, `rgba(240,72,90,${fl.toFixed(3)})`);
        g.fillStyle = vg; g.fillRect(-50 * u, -50 * u, L.W + 100 * u, L.H + 100 * u);
      }
      g.save(); g.globalAlpha *= clamp(sk * 1.5);
      g.strokeStyle = RED2; g.lineWidth = 2 * u; g.setLineDash([10 * u, 7 * u]);
      g.beginPath(); g.moveTo(sx, sy); g.lineTo(lerp(sx, x1, quint((rt - 0.05) / 0.45)), sy); g.stroke(); g.setLineDash([]);
      axisTag(g, L, x1, sy, mc(M(ch.sellPx)), RED2);
      g.restore();
      pin(g, L, sx, sy, "SOLD", RED2, sk, x0, x1, false);
    }
    if (t > tP && t < tK + 0.3 && vis.length) {
      const i = vis.length - 1;
      coinFace(g, A, f, ch.token, X(i), Y(vis[i][2]) - 34 * u, 22 * u, 1 - fade(t, tK + 0.05, 0.25));
    }
    // ATH: flag + market cap + sparks
    if (t >= tK) {
      const pk2 = settle(t, tK, 10), px = X(iPeak), py = Y(cs[iPeak][2]);
      burst(g, L, px, py, t, tK, "244,213,138", 34, 0.9);
      g.save(); g.globalAlpha *= clamp(pk2 * 1.5);
      const pole = 60 * u * pk2;
      g.strokeStyle = GOLD_HI; g.lineWidth = 2.5 * u; g.beginPath(); g.moveTo(px, py); g.lineTo(px, py - pole); g.stroke();
      const lab = `ATH ${mc(M(cs[iPeak][2]))}`, lf = font(22 * u, MONO, 800);
      const lw = width(g, lab, lf, 2 * u) + 30 * u, lh = 44 * u;
      const lx = clamp(px - lw / 2, x0, x1 - lw), ly = Math.max(y0 - 50 * u, py - pole - lh);
      rrect(g, lx, ly, lw, lh, 8 * u); g.fillStyle = foil(g, lx, ly, lx + lw, ly + lh, T * 0.06); g.fill();
      txt(g, lab, lx + lw / 2, ly + 30 * u, lf, "#16130F", { align: "center", track: 2 * u });
      g.beginPath(); g.arc(px, py, 7 * u, 0, Math.PI * 2); g.fillStyle = GOLD_HI; g.fill();
      g.restore();
    }
    // the scoreboard of this trade: what you took from your entry against what the coin did
    g.restore();
    if (fz > 0.01) { // the freeze: red wash + scanlines over the frame
      g.save(); g.globalAlpha = 0.28 * fz; g.fillStyle = RED2; g.fillRect(0, 0, L.W, L.H); g.restore();
      g.save(); g.globalAlpha = 0.18 * fz; g.fillStyle = "#000"; for (let y = 0; y < L.H; y += 6 * u) g.fillRect(0, y, L.W, 2 * u); g.restore();
    }
    g.save(); g.translate(sh.x, sh.y); g.globalAlpha *= FX.statsAlpha;
    const curHi = Math.max(ch.sellPx, ...vis.slice(iSell + 1).map((x) => x[2]));
    const prog = t < tP ? 0 : clamp((curHi - ch.sellPx) / Math.max(1e-12, cs[iPeak][2] - ch.sellPx));
    const landed = t >= tK + 0.05;
    const liveX = t < tS ? (hasEntry && t > tB ? cur[4] / entry : 1) : ch.sellPx / entry;
    const tookX = ch.sellPx / entry, didX = (t < tP ? ch.sellPx : curHi) / entry, fullX = cs[iPeak][2] / entry;
    const colX = L.land ? L.W * 0.655 : L.x, maxW = L.land ? L.W * 0.3 : L.w;
    const topY = L.land ? L.H * 0.2 : py1 + 80 * u;
    const big = (L.land ? 118 : 150) * u;
    // row 1: YOU
    const r1 = topY + big + 26 * u;
    const ka = fade(t, hasEntry ? tB + 0.1 : tS, 0.35);
    txt(g, hasEntry ? "YOU TOOK" : "YOU SOLD", colX, topY - 14 * u, font(20 * u, MONO, 700), DIM, { alpha: ka, track: 4 * u });
    if (hasEntry) txt(g, "entry → exit", colX, topY + 12 * u, font(16 * u, MONO, 500), FAINT, { alpha: ka, track: 2 * u });
    const youCol = (t < tS ? liveX : tookX) >= 1 ? GREEN : RED2;
    txt(g, hasEntry ? xStr(t < tS ? liveX : tookX) : money(s.usd), colX, r1, font(fitSize(g, "00.00x", SERIF, big, maxW * 0.48), SERIF), youCol, { alpha: ka });
    // row 1 right: IT (counts up through the run)
    const kb = fade(t, tP, 0.3);
    const cx2 = colX + (L.land ? maxW * 0.52 : maxW * 0.5);
    const fromEntry = hasEntry && fullX >= 1.25;
    txt(g, "IT RAN", cx2, topY - 14 * u, font(20 * u, MONO, 700), GOLD, { alpha: kb, track: 4 * u });
    txt(g, fromEntry ? "entry → ATH" : "after you sold", cx2, topY + 12 * u, font(16 * u, MONO, 500), FAINT, { alpha: kb, track: 2 * u });
    const itS = xStr(fromEntry ? (landed ? fullX : Math.max(1, didX)) : lerp(1, s.mult, landed ? 1 : prog));
    if (kb > 0) { g.save(); g.globalAlpha *= kb; foilText(g, itS, cx2, r1, fitSize(g, "000.0x", SERIF, big, maxW * 0.48), SERIF, T); g.restore(); }
    // row 2: $ left on the table
    const r2y = r1 + (L.land ? 175 : 205) * u;
    kicker(g, L, "LEFT ON THE TABLE", r2y - (L.land ? 100 : 130) * u - 22 * u, fade(t, tP, 0.4), colX);
    const lv = landed ? Math.round(coin?.left ?? s.left) : s.left * prog;
    const lsz = fitSize(g, "$" + Math.round(coin?.left ?? s.left).toLocaleString("en-US") + "0", SERIF, (L.land ? 100 : 130) * u, maxW);
    if (t >= tP) odo(g, lv, colX, r2y, lsz, landed ? foil(g, colX, r2y - lsz, colX + maxW, r2y, T * 0.08) : ICE, "left");
    stamp(g, `SOLD BEFORE A ${xStr(s.mult)}`, colX, r2y + 62 * u, (L.land ? 24 : 26) * u, t, tK + 0.2, T);
    // receipts: three market caps with their colour dots
    const ry = r2y + (L.land ? 150 : 140) * u;
    const rows: [string, number | null, string, number][] = [["ENTRY", hasEntry ? M(entry) : null, GREEN, tB + 0.2], ["SOLD", M(ch.sellPx), RED2, tS + 0.2], ["ATH", M(cs[iPeak][2]), GOLD_HI, tK + 0.15]];
    rows.forEach(([lab, v, col, at], i) => {
      if (v == null) return;
      const xx = colX + i * (maxW / 3), a = fade(t, at, 0.3);
      g.save(); g.globalAlpha *= a; g.beginPath(); g.arc(xx + 7 * u, ry - 7 * u, 6 * u, 0, Math.PI * 2); g.fillStyle = col; g.fill(); g.restore();
      txt(g, lab, xx + 22 * u, ry, font(17 * u, MONO, 700), DIM, { alpha: a, track: 3 * u });
      scramble(g, mc(v), xx, ry + 40 * u, (L.land ? 26 : 28) * u, col, t, at, { track: 1 * u, muted: "rgba(214,178,106,0.45)" });
    });
    g.restore();
  },
});

// ------------------------------------------------------------------ hook

const hook: Scene = {
  id: "hook", label: "The ones that got away", dur: 0, glow: 0.7,
  sfx: [[0.05, "leak-whoosh", 0.3], [0.5, "glass-ting", 0.22]],
  draw: (c) => {
    const { g, L, A, f, t, T } = c; const u = L.u; const cx = L.W / 2;
    dotGrid(g, L, T, fade(t, 0, 0.6), cx, L.H * 0.42);
    const ch = f.charts[0];
    if (ch) {
      const cs = ch.candles; const n = cs.length;
      let lo = Infinity, hi = 0; for (const x of cs) { lo = Math.min(lo, x[4]); hi = Math.max(hi, x[4]); }
      const y0 = L.H * 0.3, y1 = L.H * 0.78, k = inOut((t - 0.1) / 1.8);
      g.save(); g.globalAlpha *= 0.3; g.strokeStyle = GOLD; g.lineWidth = 3 * u; g.beginPath();
      for (let i = 0; i < n * k; i++) { const x = (i / (n - 1)) * L.W, y = y1 - ((cs[i][4] - lo) / (hi - lo || 1)) * (y1 - y0); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke(); g.restore();
    }
    const y = L.H * (L.land ? 0.38 : 0.36);
    txt(g, `MONTRA FUMBLES · ${f.year}`, cx, y - (L.land ? 150 : 210) * u, font(28 * u, MONO, 600), GOLD, { align: "center", alpha: fade(t, 0.05, 0.4), track: (6 + 8 * cubic(t / 2.3)) * u });
    const s1 = "Let's talk about", s2 = "the ones that got away.";
    const z1 = fitSize(g, s1, SERIF, (L.land ? 110 : 116) * u, L.W * 0.86), z2 = fitSize(g, s2, ITALIC, (L.land ? 130 : 132) * u, L.W * 0.88);
    rise(g, s1, cx, y, z1, SERIF, ICE, settle(t, 0.15, 8), { align: "center" });
    g.save(); g.beginPath(); g.rect(0, y + 20 * u, L.W, z2 * 1.35); g.clip(); g.translate(0, (1 - settle(t, 0.4, 8)) * z2 * 1.2);
    foilText(g, s2, cx, y + 20 * u + z2 * 0.98, z2, ITALIC, T, { align: "center" });
    g.restore();
    const pk = fade(t, 0.8, 0.5);
    const ws = f.display, pw = width(g, ws, font(28 * u, MONO, 500), 2 * u) + 60 * u, ph = 62 * u, py = y + z2 + (L.land ? 80 : 110) * u;
    g.save(); g.globalAlpha *= pk; rrect(g, cx - pw / 2, py, pw, ph, ph / 2); g.strokeStyle = "rgba(214,178,106,0.55)"; g.lineWidth = 2 * u; g.stroke(); g.restore();
    scramble(g, ws, cx, py + ph / 2 + 10 * u, 28 * u, "#ECE6DA", t, 0.8, { align: "center", track: 2 * u });
    // the tape of everything that got away runs along the bottom
    ticker(g, L, A, f, T, L.H - (L.land ? 150 : 240) * u, fade(t, 0.6, 0.4));
  },
};

// ------------------------------------------------------------------ the damage: the total and the wall of coins

const damage: Scene = {
  id: "damage", label: "The damage", dur: 0, glow: 0.5,
  sfx: [[0.15, "odometer", 0.3], [1.15, "number-hit", 0.35], [0.5, "coin-trickle", 0.25]],
  draw: (c) => {
    const { g, L, A, f, t, T } = c; const u = L.u;
    const tot = f.totals;
    dotGrid(g, L, T, 0.7, L.land ? L.W * 0.75 : L.W / 2, L.land ? L.H * 0.5 : L.H * 0.72);
    const x = L.land ? L.W * 0.07 : L.x, w = L.land ? L.W * 0.46 : L.w;
    const y = L.land ? L.H * 0.24 : L.H * 0.17;
    kicker(g, L, `THE DAMAGE · ${f.year}`, y, fade(t, 0.05), x);
    rise(g, "You left", x, y + 100 * u, 76 * u, SERIF, DIM, settle(t, 0.1, 8));
    const s = "$" + Math.round(tot.left).toLocaleString("en-US");
    const big = fitSize(g, s, SERIF, (L.land ? 190 : 220) * u, w);
    const k = inOut((t - 0.2) / 0.95), by = y + 100 * u + big;
    const [ps, pf] = punch(t, 1.15);
    if (pf) { g.save(); g.globalAlpha *= pf; g.fillStyle = GOLD_HI; g.fillRect(0, by - big, L.W, big * 1.2); g.restore(); }
    g.save(); g.translate(x, by); const sc2 = t < 1.15 ? 1 : ps; g.scale(sc2, sc2); g.translate(-x, -by);
    odo(g, k >= 1 ? Math.round(tot.left) : tot.left * k, x, by, big, t > 1.15 ? foil(g, x, by - big, x + w, by, T * 0.08) : ICE);
    g.restore();
    rise(g, "on the table.", x, by + 92 * u, 76 * u, ITALIC, GOLD_HI, settle(t, 0.45, 8));
    const line = `${tot.ran2x} of your ${tot.sells} sells ran 2x+ after you got out.`;
    txt(g, line, x, by + 170 * u, font(fitSize(g, line, SERIF, 42 * u, w), SERIF), CREAM, { alpha: fade(t, 1.3, 0.4) });
    // the wall: every coin that got away drops in as a tile, biggest first, with its run after you sold
    const coins = f.coins.slice(0, L.land ? 9 : 6);
    const cols = 3, gx0 = L.land ? L.W * 0.56 : L.x, gw = L.land ? L.W * 0.38 : L.w;
    const gy0 = L.land ? L.H * 0.2 : by + 250 * u;
    const tw = (gw - (cols - 1) * 18 * u) / cols, th = L.land ? 196 * u : 210 * u;
    coins.forEach((cn, i) => {
      const at = 0.35 + i * 0.09, e = settle(t, at, 11);
      if (e <= 0) return;
      const cx = gx0 + (i % cols) * (tw + 18 * u), cy = gy0 + Math.floor(i / cols) * (th + 18 * u) - (1 - e) * 120 * u;
      g.save(); g.globalAlpha *= clamp(e * 1.6);
      rrect(g, cx, cy, tw, th, 16 * u); g.fillStyle = "rgba(14,13,11,0.92)"; g.fill();
      g.strokeStyle = i === 0 ? foil(g, cx, cy, cx + tw, cy + th, T * 0.05) : "rgba(214,178,106,0.28)"; g.lineWidth = (i === 0 ? 2.5 : 1.5) * u; g.stroke();
      coinFace(g, A, f, cn.token, cx + 44 * u, cy + 48 * u, 26 * u);
      txt(g, "$" + sym(f, cn.token), cx + 82 * u, cy + 58 * u, font(fitSize(g, "$" + sym(f, cn.token), SERIF, 34 * u, tw - 96 * u), SERIF), ICE);
      txt(g, `▲${xStr(cn.xAfterSell)}`, cx + 22 * u, cy + th - 66 * u, font(fitSize(g, `▲${xStr(cn.xAfterSell)}`, MONO, 40 * u, tw - 40 * u, 700), MONO, 700), GREEN);
      txt(g, usd(cn.left) + " left", cx + 22 * u, cy + th - 24 * u, font(22 * u, MONO, 600), GOLD_HI);
      g.restore();
    });
    ticker(g, L, A, f, T + 3, L.H - (L.land ? 120 : 230) * u, fade(t, 0.9, 0.4));
  },
};

/** Wallets that sold but nothing ran after: the clean-exit version of the damage. */
const clean: Scene = {
  id: "clean", label: "Clean exits", dur: 0, glow: 0.8,
  sfx: [[0.2, "brass-chime-1", 0.3]],
  draw: (c) => {
    const { g, L, f, t, T } = c; const u = L.u;
    dotGrid(g, L, T, 0.8);
    const x = L.land ? L.W * 0.09 : L.x, w = L.land ? L.W * 0.82 : L.w;
    const y = L.H * (L.land ? 0.3 : 0.27);
    kicker(g, L, `THE DAMAGE · ${f.year}`, y, fade(t, 0.05), x);
    const nos = f.totals.sells === 0;
    rise(g, nos ? "You didn't sell" : "Nothing you sold", x, y + 130 * u, fitSize(g, "Nothing you sold", SERIF, 120 * u, w), SERIF, ICE, settle(t, 0.15, 8));
    g.save(); g.beginPath(); g.rect(0, y + 150 * u, L.W, 170 * u); g.clip(); g.translate(0, (1 - settle(t, 0.35, 8)) * 150 * u);
    foilText(g, nos ? "a single coin." : "got away.", x, y + 280 * u, fitSize(g, "a single coin.", ITALIC, 130 * u, w), ITALIC, T);
    g.restore();
    const line = nos ? "Not one sale in 2026. Nothing to fumble." : `${f.totals.sells} sells, and none of them ran 25 % after you left.`;
    txt(g, line, x, y + 400 * u, font(fitSize(g, line, SERIF, 50 * u, w), SERIF), CREAM, { alpha: fade(t, 0.8, 0.4) });
  },
};

// ------------------------------------------------------------------ verdict: the gauge and the persona

const chips = (f: FSnap): [string, string][] => {
  const out: [string, string][] = [];
  if (f.sniper) out.push(["SNIPER EXIT", `$${sym(f, f.sniper.token)} · then −${Math.round((1 - f.sniper.lowAfterPx / f.sniper.px) * 100)}%`]);
  if (f.saved) out.push(["SAVED YOURSELF", `$${sym(f, f.saved.token)} · dodged −${Math.round((1 - Math.min(f.saved.lowAfterPx, f.saved.nowPx) / f.saved.px) * 100)}%`]);
  if (f.panic.count) out.push(["PANIC SELLS", `${f.panic.count} · bounced within 24 h`]);
  if (f.fastest) out.push(["FASTEST FLIP", `$${sym(f, f.fastest.token)} · ${dur(f.fastest.ms)}`]);
  if (f.buyback) out.push(["BUYBACK TAX", `$${sym(f, f.buyback.token)} · back in ${xStr(f.buyback.mult)} higher`]);
  if (f.rode) out.push(["TOOK PROFIT, LET IT RIDE", `${f.rode} time${f.rode > 1 ? "s" : ""}`]);
  return out.slice(0, 3);
};

const verdict: Scene = {
  id: "verdict", label: "The verdict", dur: 0, glow: 0.85,
  sfx: [[0.1, "spin-up", 0.25], [0.95, "seal", 0.4]],
  draw: (c) => {
    ticker(c.g, c.L, c.A, c.f, c.T + 6, c.L.H - (c.L.land ? 120 : 230) * c.L.u, fade(c.t, 0.4, 0.4));
    const { g, L, f, t, T } = c; const u = L.u;
    const gx = L.land ? L.W * 0.27 : L.W / 2, gy = L.land ? L.H * 0.62 : L.H * 0.36, R = (L.land ? 280 : 300) * u;
    const sk = inOut((t - 0.1) / 0.9);
    const sc = f.score * sk;
    // the dial: 0 → 100 across a half circle, gold where it's filled
    const a0 = Math.PI, a1 = 2 * Math.PI;
    g.save(); g.lineCap = "butt";
    g.strokeStyle = "rgba(236,230,218,0.12)"; g.lineWidth = 26 * u; g.beginPath(); g.arc(gx, gy, R, a0, a1); g.stroke();
    g.strokeStyle = foil(g, gx - R, gy - R, gx + R, gy, T * 0.05); g.beginPath(); g.arc(gx, gy, R, a0, a0 + (a1 - a0) * (sc / 100)); g.stroke();
    for (let i = 0; i <= 10; i++) {
      const a = a0 + (a1 - a0) * (i / 10);
      g.strokeStyle = `rgba(236,230,218,${i % 5 ? 0.25 : 0.6})`; g.lineWidth = 2 * u;
      g.beginPath(); g.moveTo(gx + Math.cos(a) * (R + 26 * u), gy + Math.sin(a) * (R + 26 * u)); g.lineTo(gx + Math.cos(a) * (R + (i % 5 ? 40 : 52) * u), gy + Math.sin(a) * (R + (i % 5 ? 40 : 52) * u)); g.stroke();
    }
    const na = a0 + (a1 - a0) * (sc / 100);
    g.beginPath(); g.arc(gx + Math.cos(na) * R, gy + Math.sin(na) * R, 20 * u, 0, Math.PI * 2); g.fillStyle = ICE; g.fill();
    g.strokeStyle = BG; g.lineWidth = 4 * u; g.stroke();
    g.strokeStyle = "rgba(242,242,242,0.6)"; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(gx + Math.cos(na) * (R - 60 * u), gy + Math.sin(na) * (R - 60 * u)); g.lineTo(gx + Math.cos(na) * (R - 34 * u), gy + Math.sin(na) * (R - 34 * u)); g.stroke();
    g.restore();
    txt(g, String(Math.round(sc)), gx, gy - R * 0.12, font(R * 0.7, SERIF), ICE, { align: "center", alpha: fade(t, 0.1) });
    txt(g, "PAPER HANDS SCORE", gx, gy + 60 * u, font(24 * u, MONO, 600), GOLD, { align: "center", alpha: fade(t, 0.2), track: 6 * u });
    txt(g, "0", gx - R, gy + 60 * u, font(20 * u, MONO, 500), FAINT, { align: "center", alpha: fade(t, 0.2) });
    txt(g, "100", gx + R, gy + 60 * u, font(20 * u, MONO, 500), FAINT, { align: "center", alpha: fade(t, 0.2) });
    // the persona lands when the needle stops
    const px = L.land ? L.W * 0.53 : L.x, pw = L.land ? L.W * 0.4 : L.w;
    const py = L.land ? L.H * 0.36 : gy + 210 * u;
    txt(g, "Verdict:", px, py, font(54 * u, SERIF), DIM, { alpha: fade(t, 0.85) });
    const nm = f.persona.name + ".";
    const ns = fitSize(g, nm, ITALIC, (L.land ? 150 : 160) * u, pw);
    // the reveal (after the "Legendary chest reward" film): slow rays turn behind the name, three shockwave rings and a
    // burst of gold sparks go out the moment it lands. Sharp shapes, no blur.
    const ncx = px + Math.min(pw, width(g, nm, font(ns, ITALIC))) / 2, ncy = py + 10 * u + ns * 0.6;
    const rk = fade(t, 0.9, 0.5);
    if (rk > 0) {
      g.save(); g.translate(ncx, ncy); g.rotate(T * 0.15);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2, w2 = 0.09;
        const gr = g.createRadialGradient(0, 0, 0, 0, 0, 520 * u);
        gr.addColorStop(0, `rgba(244,213,138,${(0.16 * rk).toFixed(3)})`); gr.addColorStop(1, "rgba(244,213,138,0)");
        g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 520 * u, a - w2, a + w2); g.closePath(); g.fillStyle = gr; g.fill();
      }
      g.restore();
    }
    const bt = t - 0.95;
    if (bt > 0 && bt < 0.8) {
      const e = cubic(bt / 0.8);
      [[2.6, 0.14, 12], [1.9, 0.3, 5], [1.4, 0.8, 2]].forEach(([sc, a, lw]) => {
        g.beginPath(); g.arc(ncx, ncy, 30 * u + e * 260 * u * sc / 2, 0, Math.PI * 2);
        g.strokeStyle = `rgba(244,213,138,${(a * (1 - e)).toFixed(3)})`; g.lineWidth = lw * u; g.stroke();
      });
      for (let i = 0; i < 46; i++) {
        const a = seeded(i * 3.3) * Math.PI * 2, sp = (380 + seeded(i * 7.1) * 620) * u;
        const x = ncx + Math.cos(a) * sp * e, y = ncy + Math.sin(a) * sp * e + 260 * u * e * e;
        const len = 18 * u * (1 - e);
        g.strokeStyle = `rgba(248,226,166,${(0.9 * (1 - e)).toFixed(3)})`; g.lineWidth = 2.5 * u;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(a) * len, y - Math.sin(a) * len); g.stroke();
      }
    }
    g.save(); g.beginPath(); g.rect(0, py + 10 * u, L.W, ns * 1.3); g.clip(); g.translate(0, (1 - settle(t, 0.95, 9)) * ns * 1.2);
    foilText(g, nm, px, py + 10 * u + ns * 0.95, ns, ITALIC, T);
    g.restore();
    const line = f.persona.line;
    txt(g, line, px, py + ns + 70 * u, font(fitSize(g, line, SERIF, 46 * u, pw), SERIF), CREAM, { alpha: fade(t, 1.2, 0.4) });
    // the redemption: up to three stats that aren't all roast
    chips(f).forEach(([k, v], i) => {
      const yy = py + ns + (L.land ? 150 : 160) * u + i * 92 * u;
      const a = fade(t, 1.35 + i * 0.12, 0.35);
      g.save(); g.globalAlpha *= a; g.fillStyle = "rgba(214,178,106,0.3)"; g.fillRect(px, yy - 46 * u, pw, 1.5 * u); g.restore();
      txt(g, k, px, yy - 6 * u, font(20 * u, MONO, 600), GOLD, { alpha: a, track: 4 * u });
      txt(g, v, px, yy + 32 * u, font(fitSize(g, v, SERIF, 38 * u, pw), SERIF), ICE, { alpha: a });
    });
  },
};

// ------------------------------------------------------------------ the Fumble Card (end of the film, and the share card)
// A graded-card / PnL-card hybrid: the coin's real logo as a giant gold halftone print (motionvideo.xyz "Halftone"
// move), red FUMBLED caution tape across the corner, the multiple you missed in foil, the trade on a mini chart with
// BUY / SOLD / ATH pins, four receipts, your verdict, a foil frame and a light sweep (the "Holographic trading card" and
// "Glowing chart card reveal" films).

const HT = new Map<string, Float32Array>();
const mk = (w: number, h: number): OffscreenCanvas | HTMLCanvasElement => {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas"); c.width = w; c.height = h; return c;
};
/** The logo sampled to an n×n grid of brightness (0..1), for the halftone. Monogram if there is no logo. */
export const halftoneCells = (A: Assets, f: FSnap, token: string, n: number) => {
  const key = `${token}:${n}`;
  let v = HT.get(key);
  if (v) return v;
  const S = n * 4, c = mk(S, S), g = c.getContext("2d", { willReadFrequently: true } as any) as G;
  g.fillStyle = "#000"; g.fillRect(0, 0, S, S);
  const im = A.logos.get(token);
  g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.clip();
  if (im) g.drawImage(im, 0, 0, S, S);
  else { g.fillStyle = "#333"; g.fillRect(0, 0, S, S); txt(g, (sym(f, token)[0] ?? "?").toUpperCase(), S / 2, S * 0.7, font(S * 0.7, SERIF), "#fff", { align: "center" }); }
  g.restore();
  v = new Float32Array(n * n);
  try {
    const d = (g as any).getImageData(0, 0, S, S).data as Uint8ClampedArray;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      let s = 0;
      for (let yy = 0; yy < 4; yy++) for (let xx = 0; xx < 4; xx++) { const i = ((y * 4 + yy) * S + x * 4 + xx) * 4; s += (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255; }
      const dx = x - n / 2 + 0.5, dy = y - n / 2 + 0.5;
      v[y * n + x] = Math.hypot(dx, dy) > n / 2 ? 0 : s / 16;
    }
  } catch { for (let i = 0; i < n * n; i++) { const x = i % n, y = Math.floor(i / n); v[i] = Math.hypot(x - n / 2, y - n / 2) < n / 2 ? 0.5 : 0; } }
  HT.set(key, v);
  return v;
};

export const halftone = (g: G, A: Assets, f: FSnap, token: string, cx: number, cy: number, S: number, t: number, at: number, T: number, alpha = 1) => {
  const n = 46, cells = halftoneCells(A, f, token, n), step = S / n;
  g.save(); g.globalAlpha *= alpha;
  g.fillStyle = foil(g, cx - S / 2, cy - S / 2, cx + S / 2, cy + S / 2, T * 0.03);
  g.beginPath();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const b = cells[y * n + x]; if (b < 0.04) continue;
    const dx = x - n / 2 + 0.5, dy = y - n / 2 + 0.5, dist = Math.hypot(dx, dy) / (n / 2);
    const e = settle(t, at + dist * 0.55, 12); // ripples out from the centre
    if (e <= 0) continue;
    const r = step * 0.5 * Math.sqrt(b) * e * (0.92 + 0.08 * Math.sin(T * 2 + dist * 6));
    const px = cx + dx * step, py = cy + dy * step;
    g.moveTo(px + r, py); g.arc(px, py, r, 0, Math.PI * 2);
  }
  g.fill();
  g.restore();
};

/** Red caution tape across a corner: FUMBLED · FUMBLED · … */
const tape = (g: G, L: Layout, x: number, y: number, len: number, ang: number, k: number, T: number) => {
  const u = L.u, h = 62 * u;
  if (k <= 0) return;
  g.save(); g.translate(x, y); g.rotate(ang);
  const w = len * k;
  g.fillStyle = RED2; g.fillRect(-len / 2, -h / 2, w, h);
  g.fillStyle = "#0b0a09"; g.fillRect(-len / 2, -h / 2, w, 5 * u); g.fillRect(-len / 2, h / 2 - 5 * u, w, 5 * u);
  g.beginPath(); g.rect(-len / 2, -h / 2, w, h); g.clip();
  const f = font(28 * u, MONO, 800), unit = "FUMBLED  ✕  ", uw = width(g, unit, f, 4 * u);
  for (let xx = -len / 2 - ((T * 60 * u) % uw); xx < len / 2; xx += uw) txt(g, unit, xx, 10 * u, f, "#0b0a09", { track: 4 * u });
  g.restore();
};

/** The trade on a mini chart: closes as a line + area, BUY / SOLD / ATH pins. */
const miniChart = (g: G, L: Layout, ch: Chart | undefined, x: number, y: number, w: number, h: number, t: number, at: number) => {
  const u = L.u;
  if (!ch) return;
  const cs = ch.candles, n = cs.length;
  let lo = Infinity, hi = 0; for (const c of cs) { lo = Math.min(lo, c[3]); hi = Math.max(hi, c[2]); }
  hi = Math.max(hi, ch.peakPx);
  const X = (i: number) => x + (i / (n - 1)) * w, Y = (p: number) => y + h - ((p - lo) / (hi - lo || 1)) * h;
  const k = inOut((t - at) / 0.9), m = Math.max(2, Math.floor(n * k));
  g.save();
  g.beginPath(); g.moveTo(X(0), y + h);
  for (let i = 0; i < m; i++) g.lineTo(X(i), Y(cs[i][4]));
  g.lineTo(X(m - 1), y + h); g.closePath();
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, "rgba(244,213,138,0.28)"); gr.addColorStop(1, "rgba(244,213,138,0)");
  g.fillStyle = gr; g.fill();
  g.beginPath(); for (let i = 0; i < m; i++) { if (i) g.lineTo(X(i), Y(cs[i][4])); else g.moveTo(X(i), Y(cs[i][4])); }
  g.strokeStyle = GOLD_HI; g.lineWidth = 3 * u; g.lineJoin = "round"; g.stroke();
  const idx = (ms: number) => { const i = cs.findIndex((c) => c[0] + ch.step > ms); return i < 0 ? n - 1 : i; };
  let ip = idx(ch.sellAt); for (let i = ip; i < n; i++) if (cs[i][2] > cs[ip][2]) ip = i;
  const pins: [number, number, string, string][] = [];
  if (ch.entryAt != null && ch.entryPx != null && ch.entryAt >= cs[0][0]) pins.push([idx(ch.entryAt), ch.entryPx, "BUY", GREEN]);
  pins.push([idx(ch.sellAt), ch.sellPx, "SOLD", RED2], [ip, cs[ip][2], "ATH", GOLD_HI]);
  pins.forEach(([i, p, lab, col], j) => {
    if (i >= m) return;
    const a = fade(t, at + 0.2 + j * 0.15, 0.25), px = X(i), py = clamp(Y(p), y, y + h);
    g.globalAlpha = a;
    g.beginPath(); g.arc(px, py, 9 * u, 0, Math.PI * 2); g.fillStyle = col; g.fill(); g.lineWidth = 3 * u; g.strokeStyle = "#0b0a09"; g.stroke();
    const f2 = font(17 * u, MONO, 800), lw = width(g, lab, f2, 2 * u) + 16 * u;
    const ly = lab === "ATH" ? py - 40 * u : py + 22 * u;
    rrect(g, clamp(px - lw / 2, x, x + w - lw), ly, lw, 26 * u, 5 * u); g.fill();
    txt(g, lab, clamp(px - lw / 2, x, x + w - lw) + lw / 2, ly + 19 * u, f2, col === GREEN || col === GOLD_HI ? "#0b0a09" : ICE, { align: "center", track: 2 * u });
  });
  g.restore();
};

/** The headline numbers for a coin: the multiple to show and what it means. */
export const headline = (coin: Coin | null, f: FSnap): { x: number; cap: string } => {
  if (!coin) return { x: 0, cap: f.persona.line };
  if (coin.xFromEntry && coin.xFromEntry >= 1.25) return { x: coin.xFromEntry, cap: `from your entry · you took ${xStr(coin.tookX ?? 0)}` };
  return { x: coin.xAfterSell, cap: "after you sold" };
};

export const drawCard = (g: G, L: Layout, A: Assets, f: FSnap, token: string | null, t: number, T: number) => {
  const u = L.u, land = L.land;
  const coin = (token ? f.coins.find((c) => c.token === token) : f.coins[0]) ?? null;
  const ch = coin ? f.charts.find((c2) => c2.token === coin.token) : undefined;
  // ground: near black with a warm light behind the print
  g.fillStyle = "rgba(5,5,5,0.82)"; g.fillRect(0, 0, L.W, L.H);
  const hx = land ? L.W * 0.76 : L.W * 0.5, hy = land ? L.H * 0.45 : L.H * 0.24, S = land ? L.H * 0.78 : L.W * 0.9;
  const glow = g.createRadialGradient(hx, hy, 0, hx, hy, S * 0.75);
  glow.addColorStop(0, "rgba(214,178,106,0.16)"); glow.addColorStop(1, "rgba(214,178,106,0)");
  g.fillStyle = glow; g.fillRect(0, 0, L.W, L.H);
  dotGrid(g, L, T, 0.35, hx, hy);
  if (coin) halftone(g, A, f, coin.token, hx, hy, S, t, 0.05, T, land ? 0.95 : 0.55);
  // portrait: the print fades into the content below it
  if (!land) { const fd = g.createLinearGradient(0, L.H * 0.26, 0, L.H * 0.44); fd.addColorStop(0, "rgba(5,5,5,0)"); fd.addColorStop(1, "rgba(5,5,5,0.92)"); g.fillStyle = fd; g.fillRect(0, L.H * 0.26, L.W, L.H * 0.74); }
  if (coin) tape(g, L, land ? L.W * 0.86 : L.W * 0.72, land ? L.H * 0.12 : L.H * 0.075, (land ? 900 : 1000) * u, land ? 0.32 : 0.36, quint((t - 0.5) / 0.45), T);
  const x = land ? L.W * 0.065 : L.x, w = land ? L.W * 0.5 : L.w;
  // header
  const hy0 = land ? L.H * 0.11 : L.H * 0.055;
  mark(g, x + 19 * u, hy0 - 10 * u, 38 * u, ICE, fade(t, 0.05));
  runs(g, [["montra ", SERIF, ICE], ["fumbles", ITALIC, GOLD_HI]], x + 50 * u, hy0, 34 * u, "left", fade(t, 0.05));
  txt(g, `${f.display} · ${f.year}`, x, hy0 + 40 * u, font(19 * u, MONO, 500), DIM, { alpha: fade(t, 0.1), track: 2 * u });
  if (!coin) {
    const y = land ? L.H * 0.45 : L.H * 0.55;
    foilText(g, f.persona.name + ".", x, y, fitSize(g, f.persona.name + ".", ITALIC, 170 * u, w), ITALIC, T);
    txt(g, f.persona.line, x, y + 80 * u, font(fitSize(g, f.persona.line, SERIF, 50 * u, w), SERIF), CREAM, { alpha: fade(t, 0.4) });
  } else {
    const { x: hx2, cap } = headline(coin, f);
    // coin line
    const cy = land ? L.H * 0.27 : L.H * 0.42;
    coinFace(g, A, f, coin.token, x + 40 * u, cy - 18 * u, 40 * u, fade(t, 0.2));
    const nm = "$" + sym(f, coin.token);
    txt(g, nm, x + 98 * u, cy, font(fitSize(g, nm, SERIF, 64 * u, w - 110 * u), SERIF), ICE, { alpha: fade(t, 0.25) });
    txt(g, "SOLD BEFORE IT RAN", x + 100 * u, cy + 32 * u, font(17 * u, MONO, 700), RED2, { alpha: fade(t, 0.3), track: 4 * u });
    // the multiple: gold dust gathers into it, then it punches in
    const ms = xStr(hx2), bigY = cy + (land ? 250 : 270) * u, bs = fitSize(g, ms, SERIF, (land ? 270 : 300) * u, w);
    const at = 0.7, mw = width(g, ms, font(bs, SERIF));
    if (t < at + 0.05) for (let i = 0; i < 70; i++) {
      const e = inOut((t - 0.2 - seeded(i) * 0.25) / 0.45);
      if (e <= 0) continue;
      const tx = x + seeded(i * 2.3) * mw, ty = bigY - seeded(i * 4.1) * bs * 0.7;
      const a = seeded(i * 7.7) * Math.PI * 2, rr = (300 + seeded(i * 9.9) * 500) * u;
      g.beginPath(); g.arc(lerp(tx + Math.cos(a) * rr, tx, e), lerp(ty + Math.sin(a) * rr, ty, e), 3.2 * u, 0, Math.PI * 2);
      g.fillStyle = `rgba(244,213,138,${(0.3 + 0.7 * e).toFixed(3)})`; g.fill();
    }
    if (t >= at) {
      const [sc, fl] = punch(t, at);
      if (fl) { g.save(); g.globalAlpha *= fl; g.fillStyle = GOLD_HI; g.fillRect(0, bigY - bs, L.W, bs * 1.1); g.restore(); }
      g.save(); g.translate(x, bigY); g.scale(sc, sc); g.translate(-x, -bigY);
      foilText(g, ms, x, bigY, bs, SERIF, T);
      g.restore();
    }
    txt(g, cap.toUpperCase(), x, bigY + 46 * u, font(fitSize(g, cap.toUpperCase(), MONO, 22 * u, w, 700), MONO, 700), CREAM, { alpha: fade(t, 0.9), track: 3 * u });
    // the trade, small
    const my = bigY + (land ? 90 : 100) * u, mh = (land ? 150 : 200) * u;
    miniChart(g, L, ch, x, my, w, mh, t, 0.9);
    // receipts
    const ry = my + mh + (land ? 78 : 96) * u;
    const cells: [string, string, string][] = [
      ["ENTRY", coin.mcapEntry ? mc(coin.mcapEntry) : "—", GREEN],
      ["SOLD", coin.key.mcapSell ? mc(coin.key.mcapSell) : money(coin.sold), RED2],
      ["ATH", coin.key.mcapPeak ? mc(coin.key.mcapPeak) : xStr(coin.xAfterSell), GOLD_HI],
      ["LEFT ON THE TABLE", usd(coin.left), GOLD_HI],
    ];
    const per = land ? 4 : 2, cw2 = w / per;
    cells.forEach(([lab, v, col], i) => {
      const cxx = x + (i % per) * cw2, cyy = ry + Math.floor(i / per) * 112 * u, a = fade(t, 1.2 + i * 0.1, 0.3);
      g.save(); g.globalAlpha *= a; g.fillStyle = col; g.fillRect(cxx, cyy - 44 * u, 34 * u, 3 * u); g.restore();
      txt(g, lab, cxx, cyy - 14 * u, font(16 * u, MONO, 700), DIM, { alpha: a, track: 3 * u });
      if (i === 3) splitFlap(g, v, cxx + Math.min(cw2 - 10 * u, width(g, "0", font(34 * u, MONO, 700)) * 1.12 * v.length), cyy + 34 * u, 34 * u, t, 1.5, 7, "#F4D58A");
      else scramble(g, v, cxx, cyy + 34 * u, 34 * u, col, t, 1.2 + i * 0.1, { muted: "rgba(214,178,106,0.45)" });
    });
  }
  // footer: the verdict chip and the address
  const fy = L.H - (land ? 70 : 120) * u;
  const chip = `${f.persona.name.toUpperCase()} · PAPER HANDS ${f.score}/100`, cf = font(20 * u, MONO, 800), cw3 = width(g, chip, cf, 3 * u) + 34 * u;
  const fa = fade(t, 1.6, 0.4);
  g.save(); g.globalAlpha *= fa; rrect(g, x, fy - 30 * u, cw3, 46 * u, 23 * u); g.fillStyle = foil(g, x, fy - 30 * u, x + cw3, fy + 16 * u, T * 0.05); g.fill(); g.restore();
  txt(g, chip, x + cw3 / 2, fy + 1 * u, cf, "#16130F", { align: "center", alpha: fa, track: 3 * u });
  txt(g, "montrafumbles.pages.dev", L.W - (land ? L.W * 0.065 : L.x), fy, font(24 * u, MONO, 600), CREAM, { align: "right", alpha: fa, track: 1 * u });
  if (f.totals.left > 0 && f.coins.length > 1) txt(g, `+${f.coins.length - 1} more · ${usd(f.totals.left)} fumbled in ${f.year}`, L.W - (land ? L.W * 0.065 : L.x), fy - 40 * u, font(18 * u, MONO, 600), DIM, { align: "right", alpha: fa, track: 2 * u });
  // the foil frame, like a graded card
  const inset = 20 * u;
  g.save(); g.globalAlpha *= fade(t, 0.15, 0.6); rrect(g, inset, inset, L.W - inset * 2, L.H - inset * 2, 26 * u);
  g.strokeStyle = foil(g, 0, 0, L.W, L.H, T * 0.04); g.lineWidth = 3 * u; g.stroke(); g.restore();
};

const card = (token: string | null): Scene => ({
  id: "card", label: "Your fumble card", dur: 0, glow: 0.4,
  sfx: [[0.05, "stone-clunk", 0.32], [0.7, "number-hit", 0.4], [0.75, "sting-final", 0.3], [1.5, "type-short", 0.2]],
  draw: (c) => {
    const { g, L, t } = c;
    const k = lerp(0.92, 1, settle(t, 0, 7)) + 0.02 * clamp(t / Math.max(1, c.d));
    g.save(); g.translate(L.W / 2, L.H / 2); g.scale(k, k); g.translate(-L.W / 2, -L.H / 2);
    drawCard(g, L, c.A, c.f, token, t, c.T);
    g.restore();
    for (const [at, w, a] of [[1.8, 0.14, 0.08], [2.0, 0.05, 0.12]] as [number, number, number][]) {
      const e = inOut((t - at) / 1.0);
      if (e <= 0 || e >= 1) continue;
      const cx = lerp(-0.3, 1.3, e) * L.W;
      g.save(); g.globalAlpha = a; g.fillStyle = "#F8E2A6";
      g.beginPath(); g.moveTo(cx - w * L.W, 0); g.lineTo(cx, 0); g.lineTo(cx - 0.35 * L.H, L.H); g.lineTo(cx - w * L.W - 0.35 * L.H, L.H); g.closePath(); g.fill();
      g.restore();
    }
  },
});

// ------------------------------------------------------------------ running order + timing

/** The film for one coin (the one you picked, or your biggest fumble). */
export function buildFilm(f: FSnap, token?: string | null): Scene[] {
  const coin = (token ? f.coins.find((c) => c.token === token) : f.coins[0]) ?? null;
  const ch = coin ? f.charts.find((c) => c.token === coin.token) : f.charts[0];
  const list: [Scene, number][] = [[hook, 2.1]];
  if (coin && ch) list.push([replay(ch, coin, coin.key), 8.4], [damage, 2.7], [verdict, 2.5]);
  else if (f.fumbles.length) list.push([damage, 5.5], [verdict, 5.0]);
  else if (ch) { const s = f.sells.find((x) => x.token === ch.token && Math.abs(x.at - ch.sellAt) < 1)!; list.push([replay(ch, null, s), 7.6], [clean, 3.0], [verdict, 3.0]); }
  else list.push([clean, 5.4], [verdict, 5.4]);
  const used = list.reduce((s, [, d]) => s + d, 0);
  list.push([card(coin?.token ?? null), FILM_SEC - used]);
  return list.map(([s, d]) => ({ ...s, dur: d, sfx: s.id === "replay" && ch ? replaySfx(ch, d) : s.sfx }));
}

const replaySfx = (ch: Chart, d: number): Hit[] => {
  const { tA, tB, tS, tP, tK, hasEntry } = replayClock(ch, d);
  return [[tA, "scan-sweep", 0.22], ...(hasEntry ? [[tB, "coin-1", 0.35] as Hit] : []), [tS, "paper-thud", 0.42], [tP, "odometer", 0.28], [tK, "number-hit", 0.4], [tK + 0.25, "seal", 0.35]];
};

export const starts = (scenes: Scene[]) => { const out: number[] = []; let at = 0; for (const s of scenes) { out.push(at); at += s.dur; } return out; };

export type View = { i: number; t: number; j?: number; tj?: number; p?: number; kind?: number };
export const filmView = (st: number[], T: number): View => {
  let i = 0;
  while (i + 1 < st.length && T >= st[i + 1]) i++;
  if (i > 0 && T < st[i] + TR) return { i: i - 1, t: T - st[i - 1], j: i, tj: T - st[i], p: (T - st[i]) / TR, kind: (i - 1) % 2 };
  return { i, t: T - st[i] };
};

const chrome = (g: G, L: Layout, f: FSnap, alpha: number, live: boolean) => {
  const u = L.u;
  const y = (L.land ? 64 : 92) * u;
  const x = L.land ? L.W * 0.035 : 60 * u;
  mark(g, x + 19 * u, y - 10 * u, 38 * u, ICE, alpha);
  runs(g, [["montra ", SERIF, ICE], ["fumbles", ITALIC, GOLD_HI]], x + 50 * u, y, 34 * u, "left", alpha);
  if (!live) txt(g, f.display, L.W - x, y - 2 * u, font(22 * u, MONO, 500), DIM, { align: "right", alpha, track: 2 * u });
};

export function renderFrame(g: G, L: Layout, A: Assets, f: FSnap, scenes: Scene[], v: View, T: number, live = false) {
  const draw = (idx: number, t: number) => scenes[idx].draw({ g, L, A, f, t, T, d: scenes[idx].dur });
  const glowOf = (idx: number) => scenes[idx].glow ?? 0;
  const panOf = (idx: number) => idx / Math.max(1, scenes.length - 1);
  if (v.j == null || v.p == null) {
    background(g, L, A, T, panOf(v.i), glowOf(v.i));
    draw(v.i, v.t);
    if (scenes[v.i].id !== "card") chrome(g, L, f, 1, live);
    return;
  }
  const p = clamp(v.p), e = inOut(p);
  const pan = lerp(panOf(v.i), panOf(v.j), e), glow = lerp(glowOf(v.i), glowOf(v.j), e);
  if (scenes[v.j].id === "award") {
    // colour flood (after the "One-word brand launch clip"): a gold disc grows over the damage, then opens as a ring
    // onto the verdict
    const D = Math.hypot(L.W, L.H) * 0.62, cx = L.W / 2, cy = L.H / 2;
    background(g, L, A, T, pan, glow);
    if (p < 0.5) { draw(v.i, v.t); g.beginPath(); g.arc(cx, cy, D * inOut(p / 0.5), 0, Math.PI * 2); g.fillStyle = foil(g, 0, 0, L.W, L.H, T * 0.05); g.fill(); }
    else { draw(v.j, v.tj ?? 0); g.beginPath(); g.rect(0, 0, L.W, L.H); g.arc(cx, cy, D * inOut((p - 0.5) / 0.5), 0, Math.PI * 2, true); g.fillStyle = foil(g, 0, 0, L.W, L.H, T * 0.05); g.fill("evenodd"); }
    chrome(g, L, f, 1, live);
    return;
  }
  if (scenes[v.j].id === "replay") {
    // zoom-through: push into the frame's centre in log space (1x → 24x), cut, the chart settles from 1.15x
    background(g, L, A, T, pan, glow);
    if (p < 0.6) {
      const k = inOut(p / 0.6), sc = Math.exp(lerp(0, Math.log(24), k));
      g.save(); g.globalAlpha = 1 - clamp((k - 0.7) / 0.3);
      g.translate(L.W / 2, L.H * 0.5); g.scale(sc, sc); g.translate(-L.W / 2, -L.H * 0.5);
      draw(v.i, v.t); g.restore();
    } else {
      const k = 1 - (1 - clamp((p - 0.6) / 0.4)) ** 3, sc = lerp(1.15, 1, k);
      g.save(); g.translate(L.W / 2, L.H / 2); g.scale(sc, sc); g.translate(-L.W / 2, -L.H / 2); draw(v.j, v.tj ?? 0); g.restore();
    }
    chrome(g, L, f, 1, live);
    return;
  }
  background(g, L, A, T, pan, glow);
  g.save();
  g.globalAlpha = 1 - easeIn(clamp(p * 1.3));
  const sc = 1 + 0.05 * e;
  g.translate(L.W / 2, L.H / 2); g.scale(sc, sc); g.translate(-L.W / 2, -L.H / 2 - (v.kind ? 60 * L.u * e : 0));
  draw(v.i, v.t);
  g.restore();
  g.save();
  g.beginPath();
  let edges: [number, number, number, number][] = [];
  if (v.kind === 0) { const hw = (L.W / 2) * e; g.rect(L.W / 2 - hw, 0, hw * 2, L.H); edges = [[L.W / 2 - hw, 0, 0, L.H], [L.W / 2 + hw, 0, 0, L.H]]; }
  else { const y = L.H * (1 - e); g.rect(0, y, L.W, L.H - y); edges = [[0, y, L.W, 0]]; }
  g.clip();
  background(g, L, A, T, pan, glow);
  g.globalAlpha = clamp(p * 2.2);
  const s2 = 1.06 - 0.06 * e;
  g.translate(L.W / 2, L.H / 2); g.scale(s2, s2); g.translate(-L.W / 2, -L.H / 2 + (v.kind ? (1 - e) * 120 * L.u : 0));
  draw(v.j, v.tj ?? 0);
  g.restore();
  const la = Math.sin(p * Math.PI);
  edges.forEach(([x, y, w]) => {
    const th = 4 * L.u;
    g.fillStyle = `rgba(248,226,166,${(0.95 * la).toFixed(3)})`;
    if (w) g.fillRect(0, y - th / 2, L.W, th); else g.fillRect(x - th / 2, 0, th, L.H);
    g.fillStyle = `rgba(214,178,106,${(0.18 * la).toFixed(3)})`;
    if (w) g.fillRect(0, y - th * 6, L.W, th * 12); else g.fillRect(x - th * 6, 0, th * 12, L.H);
  });
  if (scenes[v.j].id !== "card") chrome(g, L, f, e, live);
}

void RED; void GOLD_DEEP; void seeded; void inOut;
