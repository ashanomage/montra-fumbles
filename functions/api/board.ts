// Montra Fumbles leaderboard (Cloudflare Pages Function + D1, free tier).
// GET  /api/board?by=left|x|score&limit=25  → the top rows
// POST /api/board {wallet}                  → recompute that wallet on the server (never trusts the page's numbers),
//                                             store it, return its ranks. A wallet is recomputed at most every 15 min.
import { boardRow, buildFumbles, isAddress } from "../../src/data";

type Env = { DB: any };
const SCHEMA = `CREATE TABLE IF NOT EXISTS board (wallet TEXT PRIMARY KEY, display TEXT, left_usd REAL, top_x REAL, top_sym TEXT, big_sym TEXT, score INTEGER, persona TEXT, sells INTEGER, partial INTEGER, updated INTEGER)`;
const COL: Record<string, string> = { left: "left_usd", x: "top_x", score: "score" };
const WHERE: Record<string, string> = { left: "left_usd > 0", x: "top_x > 0", score: "sells >= 3" };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const out = (r: any) => ({ wallet: r.wallet, display: r.display, left: r.left_usd, topX: r.top_x, topSym: r.top_sym, bigSym: r.big_sym, score: r.score, persona: r.persona, sells: r.sells });

const ranksOf = async (db: any, wallet: string) => {
  const ranks: Record<string, number | null> = {};
  for (const k of Object.keys(COL)) {
    const r = await db.prepare(`SELECT (SELECT COUNT(*) FROM board b2 WHERE ${WHERE[k]} AND b2.${COL[k]} > b.${COL[k]}) + 1 AS rk, (${WHERE[k].replace(/(\w+)/, "b.$1")}) AS ok FROM board b WHERE wallet = ?`).bind(wallet).first();
    ranks[k] = r && r.ok ? r.rk : null;
  }
  const total = (await db.prepare("SELECT COUNT(*) AS n FROM board").first())?.n ?? 0;
  return { ranks, total };
};

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
  if (!env.DB) return json({ error: "no database" }, 503);
  await env.DB.prepare(SCHEMA).run();
  const u = new URL(request.url);
  const by = COL[u.searchParams.get("by") ?? "left"] ? u.searchParams.get("by") ?? "left" : "left";
  const limit = Math.min(100, Math.max(1, Number(u.searchParams.get("limit") ?? 25) || 25));
  const { results } = await env.DB.prepare(`SELECT * FROM board WHERE ${WHERE[by]} ORDER BY ${COL[by]} DESC LIMIT ?`).bind(limit).all();
  return json({ by, rows: (results ?? []).map(out) });
};

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  if (!env.DB) return json({ error: "no database" }, 503);
  let wallet = "";
  try { wallet = String((await request.json() as any).wallet ?? "").trim().toLowerCase(); } catch { /* */ }
  if (!isAddress(wallet)) return json({ error: "not a wallet address" }, 400);
  await env.DB.prepare(SCHEMA).run();
  const have = await env.DB.prepare("SELECT updated FROM board WHERE wallet = ?").bind(wallet).first();
  if (!have || Date.now() - have.updated > 15 * 60e3) {
    // Workers allow 50 outbound requests per call: spend 44 on Montra's API (biggest sales first)
    const f = await buildFumbles(wallet, { budget: 44 });
    if (f.error || f.empty || !f.totals?.sells) return json({ ranks: { left: null, x: null, score: null }, total: 0, skipped: true });
    const r = boardRow(f);
    await env.DB.prepare(`INSERT INTO board VALUES (?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(wallet) DO UPDATE SET display=excluded.display, left_usd=excluded.left_usd, top_x=excluded.top_x, top_sym=excluded.top_sym, big_sym=excluded.big_sym, score=excluded.score, persona=excluded.persona, sells=excluded.sells, partial=excluded.partial, updated=excluded.updated`)
      .bind(r.wallet, r.display, r.left, r.topX, r.topSym, r.bigSym, r.score, r.persona, r.sells, f.partial ? 1 : 0, Date.now()).run();
  }
  return json(await ranksOf(env.DB, wallet));
};
