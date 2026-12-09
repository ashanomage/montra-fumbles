// Montra Fumbles · the data. For every 2026 sell of a Montra coin: how high the coin went after you sold (its true
// all-time high from that moment on, wicks included), what that sale would have been worth there, and what kind of
// exit it was. Same rules for every wallet; reads only Montra's public, key-less API. Runs in the browser and in the
// leaderboard function (with a request budget there).
/* eslint-disable @typescript-eslint/no-explicit-any */

export const API = "https://api.montramarkets.xyz";
export const VERSION = "fumbles-1.0.0";
const QUOTE_SYMBOLS = new Set(["WHYPE", "HYPE", "USDC", "USDT", "USDE", "USDT0", "KNTQ"]);
const H = 3600e3;
const IV: [string, number][] = [["5m", 300e3], ["15m", 900e3], ["1h", H], ["4h", 4 * H], ["1d", 24 * H]];

/** ipfs:// links become a public gateway URL; anything else non-http is dropped. */
export const logoUrl = (u?: string | null): string | null => {
  if (!u) return null;
  if (u.startsWith("ipfs://")) return `https://ipfs.filebase.io/ipfs/${u.slice(7).replace(/^ipfs\//, "")}`;
  return /^https?:\/\//.test(u) ? u : null;
};

export const isAddress = (w: string) => /^0x[0-9a-fA-F]{40}$/.test(w.trim());
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const r2 = (x: number) => Math.round(x * 100) / 100;

export type Candle = [t: number, o: number, h: number, l: number, c: number, v: number]; // USD prices, USD volume
export type Sell = {
  token: string; at: number; qty: number; usd: number; px: number; frac: number;
  peakPx: number; peakAt: number; mult: number; left: number; nowPx: number; lowAfterPx: number;
  mcapSell: number | null; mcapPeak: number | null; holdMs: number | null;
  panic: boolean; sniper: boolean; saved: boolean; rode: boolean; fumble: boolean;
  /** your average cost per coin when you sold (USD), and when this position was opened */
  entryPx: number | null; entryAt: number | null; mcapEntry: number | null;
};
/** One coin you fumbled, all its sells together. `key` is the sell that left the most on the table. */
export type Coin = {
  token: string; left: number; sold: number; sells: number; key: Sell;
  entryPx: number | null; entryAt: number | null; mcapEntry: number | null;
  xFromEntry: number | null; tookX: number | null; xAfterSell: number;
};
export type Mark = { at: number; side: "buy" | "sell"; usd: number; px: number };
export type Chart = {
  token: string; interval: string; step: number; candles: Candle[]; sellAt: number; sellPx: number; peakAt: number; peakPx: number; qty: number; circ: number;
  entryAt: number | null; entryPx: number | null; marks: Mark[];
};
export type Persona = { id: string; name: string; line: string };
export type FSnap = {
  schema: "montra-fumbles/1"; version: string; wallet: string; display: string; year: number; at: number;
  tokens: Record<string, { symbol: string; name: string; logo: string | null; circ: number; nowPx: number }>;
  sells: Sell[]; fumbles: Sell[]; coins: Coin[]; marks: Record<string, Mark[]>;
  totals: { left: number; got: number; atPeak: number; now: number; sells: number; ran2x: number; coins: number };
  biggest: Sell | null; biggestX: Sell | null;
  fastest: { token: string; ms: number } | null;
  panic: { count: number; token: string | null };
  buyback: { usd: number; token: string; mult: number } | null;
  sniper: Sell | null; saved: Sell | null; rode: number;
  score: number; persona: Persona;
  charts: Chart[];
  partial: boolean; skipped: number;
  error?: string; message?: string; empty?: boolean;
};
export type Opts = { year?: number; budget?: number; charts?: number; progress?: (label: string, k: number) => void };

export const PERSONAS: Record<string, [string, string]> = {
  paper: ["Paper Hands", "You sold the bottom of the move. Every time."],
  panic: ["Panic Seller", "One red candle and you were out the door."],
  early: ["Early Exit", "Right coins. Left the party at nine."],
  sniper: ["Sniper", "In, out, near the top. Annoyingly good."],
  diamond: ["Diamond Hands", "Nothing got away from you this year."],
  bag: ["Bag Holder", "You held on. All the way down."],
};

export async function buildFumbles(walletIn: string, o: Opts = {}): Promise<FSnap> {
  const wallet = walletIn.trim().toLowerCase();
  const year = o.year ?? 2026;
  let budget = o.budget ?? Infinity;
  let partial = false;
  const prog = o.progress ?? (() => {});
  const get = async (path: string, tries = 4): Promise<any> => {
    if (budget-- <= 0) { partial = true; throw new Error("budget"); }
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(API + path);
        if (r.ok) return await r.json();
        if (r.status === 404) return null;
        if ((r.status === 429 || r.status === 503) && i < tries - 1) { await sleep((2 + 2 * i) * 1000); continue; }
        throw new Error(`Montra API ${r.status}`);
      } catch (e) {
        if (i >= tries - 1 || (e as Error).message.startsWith("Montra API")) throw e;
        await sleep((1 + i) * 1000);
      }
    }
  };
  const pool = async <I, T>(items: I[], n: number, f: (x: I) => Promise<T>) => {
    const out: T[] = new Array(items.length); let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const j = i++; out[j] = await f(items[j]).catch(() => null as any); } }));
    return out;
  };

  prog("Opening the books", 0.04);
  const cfg = await get("/api/config");
  const protocol = new Set<string>();
  for (const v of Object.values(cfg?.contracts ?? {})) {
    if (typeof v === "string") protocol.add(v.toLowerCase());
    else if (Array.isArray(v)) v.forEach((x) => typeof x === "string" && protocol.add(x.toLowerCase()));
  }
  const display = wallet.slice(0, 6) + "…" + wallet.slice(-4);
  const base = { schema: "montra-fumbles/1" as const, version: VERSION, wallet, display, year, at: Date.now() };
  if (protocol.has(wallet)) return { ...base, error: "protocol_contract", message: "That address is one of Montra's own contracts, not a trader's wallet." } as FSnap;
  const quotes = new Set<string>((cfg?.quotes ?? []).map((q: any) => q.address.toLowerCase()));
  const isQuote = (a: string, s?: string) => quotes.has(a) || QUOTE_SYMBOLS.has((s ?? "").toUpperCase());

  // every swap, oldest first (cost basis and hold times need the trades before 2026 too)
  const swaps: any[] = [];
  let cursor: string | null = null, pages = 0;
  do {
    prog(`Reading your trades · ${swaps.length}`, 0.06 + Math.min(0.2, pages * 0.01));
    let d: any;
    try { d = await get(`/api/wallets/${wallet}/swaps?limit=100${cursor ? `&cursor=${cursor}` : ""}`); } catch (e) { if ((e as Error).message === "budget") break; throw e; }
    swaps.push(...(d?.swaps ?? []));
    cursor = d?.next ?? null; pages++;
  } while (cursor && pages < 400);
  if (cursor) partial = true;
  swaps.sort((a, b) => a.at - b.at);

  type Tr = { at: number; side: "buy" | "sell"; token: string; sym: string; qty: number; usd: number | null };
  const trades: Tr[] = [];
  for (const s of swaps) {
    const ia = s.in.address.toLowerCase(), oa = s.out.address.toLowerCase();
    const iq = isQuote(ia, s.in.symbol), oq = isQuote(oa, s.out.symbol);
    let side: "buy" | "sell", t: any;
    if (iq && !oq) { side = "buy"; t = s.out; } else if (oq && !iq) { side = "sell"; t = s.in; } else continue;
    trades.push({ at: s.at, side, token: t.address.toLowerCase(), sym: t.symbol, qty: Number(t.amount) / 10 ** (t.decimals ?? 18), usd: s.usd ?? null });
  }
  const start = Date.UTC(year, 0, 1), end = Date.UTC(year + 1, 0, 1);
  const sells0 = trades.filter((t) => t.side === "sell" && t.at >= start && t.at < end && t.usd && t.qty > 0);
  if (!sells0.length) {
    return finish(base, {}, [], [], [], partial, 0, trades.some((t) => t.at >= start && t.at < end));
  }

  // the coins you sold, biggest sales first (the order the budget is spent in)
  const usdBy: Record<string, number> = {};
  for (const s of sells0) usdBy[s.token] = (usdBy[s.token] ?? 0) + (s.usd ?? 0);
  const coins = Object.keys(usdBy).sort((a, b) => usdBy[b] - usdBy[a]).slice(0, 120);
  const tokens: FSnap["tokens"] = {};
  const series: Record<string, Candle[]> = {};
  let done = 0;
  await pool(coins, 6, async (a) => {
    const info = await get(`/api/tokens/${a}`);
    if (!info?.address) return; // not a Montra coin
    const first = Math.min(...sells0.filter((s) => s.token === a).map((s) => s.at));
    const now = Date.now();
    // one request covers first sell → now: the finest interval that fits in 1000 candles
    const [iv, step] = IV.slice(2).find(([, st]) => (now - first) / st < 990) ?? IV[4];
    const c = await get(`/api/tokens/${a}/candles?interval=${iv}&from=${Math.floor(first / step) * step}&to=${now}&limit=1000`);
    const cs = toCandles(c?.candles ?? []);
    // and the coin's history before the first sale (panic sells look back 24 h)
    const back = await get(`/api/tokens/${a}/candles?interval=1h&from=${first - 30 * H}&to=${first}&limit=40`).catch(() => null);
    const pre = toCandles(back?.candles ?? []);
    series[a] = mergeCandles(pre, cs, step);
    (series as any)[`${a}:step`] = step;
    const circ = Number(BigInt(info.supply ?? 0) - BigInt(info.burned ?? 0)) / 1e18 || 0;
    tokens[a] = { symbol: info.symbol ?? "?", name: info.name ?? info.symbol ?? "?", logo: logoUrl(info.imageUrl ?? info.metadata?.image), circ, nowPx: info.priceUsd ?? (cs.length ? cs[cs.length - 1][4] : 0) };
    prog(`Checking what happened after you sold · ${++done}/${coins.length}`, 0.3 + 0.55 * (done / coins.length));
  });
  const skipped = coins.length - Object.keys(tokens).length;

  // positions through time: how much of the bag each sale was, and when it was bought
  const posQty: Record<string, number> = {}, lastBuy: Record<string, number> = {}, cost: Record<string, number> = {}, openAt: Record<string, number> = {};
  const marks: Record<string, Mark[]> = {};
  const sells: Sell[] = [];
  const rebuys: { token: string; at: number; qty: number; px: number }[] = [];
  for (const t of trades) {
    const q0 = posQty[t.token] ?? 0;
    if (t.usd && tokens[t.token] && t.at >= start - 30 * 864e5) (marks[t.token] ??= []).push({ at: t.at, side: t.side, usd: r2(t.usd), px: t.usd / t.qty });
    if (t.side === "buy") {
      if (q0 <= 1e-9 || openAt[t.token] == null) openAt[t.token] = t.at;
      posQty[t.token] = q0 + t.qty; lastBuy[t.token] = t.at; cost[t.token] = (cost[t.token] ?? 0) + (t.usd ?? 0);
      if (t.usd && t.at >= start) rebuys.push({ token: t.token, at: t.at, qty: t.qty, px: t.usd / t.qty });
      continue;
    }
    const frac = q0 > 0 ? Math.min(1, t.qty / q0) : 1;
    const entryPx = q0 > 1e-9 && (cost[t.token] ?? 0) > 0 ? (cost[t.token] as number) / q0 : null;
    const entryAt = openAt[t.token] ?? null;
    posQty[t.token] = Math.max(0, q0 - t.qty);
    if (q0 > 0) cost[t.token] = (cost[t.token] ?? 0) * (1 - frac);
    if (!(t.at >= start && t.at < end && t.usd && tokens[t.token])) continue;
    const cs = series[t.token] ?? [];
    const step = (series as any)[`${t.token}:step`] ?? H;
    const px = t.usd / t.qty;
    // after the sale: candles that start after it (their highs are all after you left), plus the close of the candle
    // you sold in (that close is after the sale; its high may not be)
    let peakPx = px, peakAt = t.at, lowAfter = px;
    for (const c of cs) {
      if (c[0] + step <= t.at) continue;
      const after = c[0] >= t.at;
      const hi = after ? c[2] : c[4];
      if (hi > peakPx) { peakPx = hi; peakAt = after ? c[0] + step / 2 : c[0] + step; }
      const lo = after ? c[3] : c[4];
      if (lo < lowAfter) lowAfter = lo;
    }
    const nowPx = tokens[t.token].nowPx || px;
    // panic: sold at least 15 % under the prior 24 h high, and the price got back to that high within 24 h
    const prior = cs.filter((c) => c[0] >= t.at - 24 * H && c[0] + step <= t.at);
    const priorHi = prior.length ? Math.max(...prior.map((c) => c[2])) : 0;
    const next24 = cs.filter((c) => c[0] >= t.at && c[0] < t.at + 24 * H);
    const panic = priorHi > 0 && px <= priorHi * 0.85 && next24.some((c) => c[2] >= priorHi);
    const mult = peakPx / px;
    const circ = tokens[t.token].circ;
    sells.push({
      token: t.token, at: t.at, qty: t.qty, usd: r2(t.usd), px, frac,
      peakPx, peakAt, mult, left: r2(Math.max(0, t.qty * (peakPx - px))), nowPx, lowAfterPx: lowAfter,
      mcapSell: circ ? px * circ : null, mcapPeak: circ ? peakPx * circ : null,
      holdMs: lastBuy[t.token] != null ? t.at - lastBuy[t.token] : null,
      panic,
      sniper: mult <= 1.1 && lowAfter <= px * 0.7, // nothing much higher came after, and it fell hard
      saved: lowAfter <= px * 0.5 || nowPx <= px * 0.5, // got out before it halved
      rode: frac < 0.75 && posQty[t.token] > 0, // took some, kept the rest in
      fumble: mult >= 1.25 && t.qty * (peakPx - px) >= 1,
      entryPx, entryAt, mcapEntry: circ && entryPx ? entryPx * circ : null,
    });
    if (posQty[t.token] <= 1e-9) delete openAt[t.token];
  }
  // did the bag you kept ride? only credit it if you still held when the peak came
  for (const s of sells) if (s.rode) {
    const soldBeforePeak = trades.some((t) => t.token === s.token && t.side === "sell" && t.at > s.at && t.at < s.peakAt && t.qty >= 0.5 * s.qty);
    s.rode = !soldBeforePeak && s.mult >= 1.5;
  }
  const out = finish(base, tokens, sells, trades, rebuys, partial, skipped, true, series);
  // keep the trade marks only for coins that made the list (they go on the charts)
  out.marks = Object.fromEntries(out.coins.map((c) => [c.token, (marks[c.token] ?? []).slice(-40)]));
  return out;
}

function finish(base: any, tokens: FSnap["tokens"], sells: Sell[], trades: any[], rebuys: { token: string; at: number; qty: number; px: number }[], partial: boolean, skipped: number, any2026: boolean, series: Record<string, Candle[]> = {}): FSnap {
  const fumbles = sells.filter((s) => s.fumble).sort((a, b) => b.left - a.left);
  // per coin: all the sells of one coin together, ranked by what they left on the table
  const by: Record<string, Sell[]> = {};
  for (const s of fumbles) (by[s.token] ??= []).push(s);
  const coins: Coin[] = Object.entries(by).map(([token, ss]) => {
    const key = ss[0];
    return {
      token, left: r2(ss.reduce((a, x) => a + x.left, 0)), sold: r2(ss.reduce((a, x) => a + x.usd, 0)), sells: ss.length, key,
      entryPx: key.entryPx, entryAt: key.entryAt, mcapEntry: key.mcapEntry,
      xFromEntry: key.entryPx ? key.peakPx / key.entryPx : null, tookX: key.entryPx ? key.px / key.entryPx : null, xAfterSell: key.mult,
    };
  }).sort((a, b) => b.left - a.left);
  const got = sells.reduce((s, x) => s + x.usd, 0);
  const totals = {
    left: r2(fumbles.reduce((s, x) => s + x.left, 0)),
    got: r2(got),
    atPeak: r2(sells.reduce((s, x) => s + x.qty * Math.max(x.px, x.peakPx), 0)),
    now: r2(sells.reduce((s, x) => s + x.qty * x.nowPx, 0)),
    sells: sells.length,
    ran2x: sells.filter((s) => s.mult >= 2).length,
    coins: new Set(sells.map((s) => s.token)).size,
  };
  const biggest = fumbles[0] ?? null;
  const biggestX = [...fumbles].sort((a, b) => b.mult - a.mult)[0] ?? null;
  const flips = sells.filter((s) => s.holdMs != null && s.holdMs >= 0).sort((a, b) => (a.holdMs as number) - (b.holdMs as number));
  const fastest = flips[0] ? { token: flips[0].token, ms: flips[0].holdMs as number } : null;
  const panics = sells.filter((s) => s.panic);
  // buyback tax: bought the same coin again above what you sold it for
  let bb: FSnap["buyback"] = null;
  for (const s of sells) {
    const rb = rebuys.find((r) => r.token === s.token && r.at > s.at && r.px > s.px * 1.05);
    if (!rb) continue;
    const usd = Math.min(rb.qty, s.qty) * (rb.px - s.px);
    if (!bb || usd > bb.usd) bb = { usd: r2(usd), token: s.token, mult: rb.px / s.px };
  }
  // best exits: closest to the top that then fell hardest; the biggest drop dodged
  const sniper = sells.filter((s) => s.sniper).sort((a, b) => b.usd * (1 - b.lowAfterPx / b.px) - a.usd * (1 - a.lowAfterPx / a.px))[0] ?? null;
  const saved = sells.filter((s) => s.saved && !s.fumble).sort((a, b) => b.qty * (b.px - b.lowAfterPx) - a.qty * (a.px - a.lowAfterPx))[0] ?? null;
  const rode = sells.filter((s) => s.rode).length;
  // Paper Hands Score: the share of your selling (by $) that came right before a run, scaled by how big the run was
  // (a 10x after you sold counts in full, a 2x about a third)
  const w = (m: number) => (m < 1.25 ? 0 : Math.min(1, Math.log(m) / Math.log(10)));
  const score = got > 0 ? Math.round((100 * sells.reduce((s, x) => s + x.usd * w(x.mult), 0)) / got) : 0;
  // persona: fixed rules, in this order
  const n = sells.length;
  const lossy = sells.filter((s) => s.nowPx <= s.px * 0.2 && s.lowAfterPx <= s.px * 0.2).length;
  let id = "early";
  if (!n || (score < 12 && !fumbles.some((f) => f.mult >= 2))) id = sells.filter((s) => s.sniper).length >= Math.max(1, n * 0.3) ? "sniper" : "diamond";
  else if (score >= 50) id = "paper";
  else if (panics.length >= Math.max(2, n * 0.3)) id = "panic";
  else if (sells.filter((s) => s.sniper || s.saved).length >= n * 0.5) id = "sniper";
  else if (lossy >= n * 0.5) id = "bag";
  else if (score >= 30) id = "paper";
  const [name, line] = PERSONAS[id];
  const out: FSnap = {
    ...base, tokens, sells, fumbles, coins, marks: {}, totals, biggest, biggestX, fastest,
    panic: { count: panics.length, token: panics.sort((a, b) => b.usd - a.usd)[0]?.token ?? null },
    buyback: bb, sniper, saved, rode, score, persona: { id, name, line }, charts: [], partial, skipped,
  };
  if (!any2026) out.empty = true;
  void series;
  void trades;
  return out;
}

const toCandles = (raw: any[]): Candle[] => raw.map((c) => {
  const q = c.quoteUsd ?? 0;
  return [c.t, Number(c.open) * q, Number(c.high) * q, Number(c.low) * q, Number(c.close) * q, (Number(c.volumeQuote ?? 0) / 1e18) * q] as Candle;
}).filter((c) => c[2] > 0);

const mergeCandles = (pre: Candle[], main: Candle[], step: number): Candle[] => {
  const first = main.length ? main[0][0] : Infinity;
  void step;
  return [...pre.filter((c) => c[0] + 3600e3 <= first), ...main];
};

/** Candles for a coin's replay: from the day you got in, through your sale, to the top it made after. The finest
 * interval that keeps the whole story within about 140 candles. */
export async function loadCharts(f: FSnap, tokens?: string[]): Promise<Chart[]> {
  let picks: Sell[] = [];
  const list = tokens ?? f.coins.slice(0, 1).map((c) => c.token);
  for (const tk of list) { const c = f.coins.find((x) => x.token === tk); if (c) picks.push(c.key); }
  if (!picks.length && f.sniper) picks = [f.sniper];
  if (!picks.length && f.saved) picks = [f.saved];
  const out = await Promise.all(picks.map(async (s) => {
    const start = s.entryAt != null && s.entryAt < s.at ? s.entryAt : s.at - Math.max(3 * H, (s.peakAt - s.at) * 0.4);
    const end = Math.max(s.peakAt, s.at + (s.sniper || s.saved ? 6 * H : 30 * 60e3));
    const span = Math.max(45 * 60e3, end - start);
    const [iv, step] = IV.find(([, st]) => (span * 1.4) / st <= 140) ?? IV[4];
    const from = Math.floor((start - span * 0.12) / step) * step;
    const to = Math.min(Date.now(), Math.max(s.peakAt, s.at) + step); // the replay ends at the top
    try {
      const r = await fetch(`${API}/api/tokens/${s.token}/candles?interval=${iv}&from=${from}&to=${Math.round(to)}&limit=1000`);
      const cs = toCandles(r.ok ? (await r.json()).candles ?? [] : []);
      if (cs.length < 4) return null;
      const marks = (f.marks?.[s.token] ?? []).filter((m) => m.at >= from && m.at <= to);
      return { token: s.token, interval: iv, step, candles: fill(cs, step), sellAt: s.at, sellPx: s.px, peakAt: s.peakAt, peakPx: s.peakPx, qty: s.qty, circ: f.tokens[s.token]?.circ ?? 0, entryAt: s.entryAt, entryPx: s.entryPx, marks } as Chart;
    } catch { return null; }
  }));
  return out.filter((c): c is Chart => !!c);
}

/** Gaps (no trades) become flat candles at the last close, so the replay keeps a steady clock. */
const fill = (cs: Candle[], step: number): Candle[] => {
  const out: Candle[] = [];
  for (const c of cs) {
    const prev = out[out.length - 1];
    if (prev) for (let t = prev[0] + step; t < c[0] && out.length < 400; t += step) out.push([t, prev[4], prev[4], prev[4], prev[4], 0]);
    out.push(c);
  }
  return out;
};

/** The leaderboard row for a wallet. */
export const boardRow = (f: FSnap) => ({
  wallet: f.wallet, display: f.display, left: f.totals.left, topX: f.biggestX ? Math.round(f.biggestX.mult * 100) / 100 : 0,
  topSym: f.biggestX ? f.tokens[f.biggestX.token]?.symbol ?? "?" : "", bigSym: f.biggest ? f.tokens[f.biggest.token]?.symbol ?? "?" : "",
  score: f.score, persona: f.persona.name, sells: f.totals.sells,
});
