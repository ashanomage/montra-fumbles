// Montra Fumbles · the Departures UI. A split-flap departures board for the coins you got off of right before they
// took off. Patterns adapted from the design library (no code copied): split-flap board (aceternity text-flipping-board),
// slot-machine number ticker (beui number-ticker), border beam (cult-ui), shimmer button (magicui), confetti (magicui).
// Plain CSS, respects prefers-reduced-motion.
import { useEffect, useMemo, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import { asset } from "./audio";

const reduce = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789$.,×-";

// ------------------------------------------------------------------ split-flap text

/** Text on split-flap tiles: each tile rattles through glyphs and lands on its letter, left to right. */
export const Flap = ({ text, tone = "", delay = 0, size = "" }: { text: string; tone?: "" | "y" | "r" | "g"; delay?: number; size?: "" | "s" | "l" }) => {
  const target = text.toUpperCase();
  const [shown, setShown] = useState(() => (reduce() ? target : target.replace(/[^ ]/g, " ")));
  useEffect(() => {
    if (reduce()) { setShown(target); return; }
    const lands = [...target].map((_, i) => 4 + ((i * 7 + target.length) % 6) + i);
    let step = 0, id = 0;
    const start = window.setTimeout(() => {
      id = window.setInterval(() => {
        step++;
        setShown([...target].map((ch, i) => (ch === " " || step >= lands[i] ? ch : GLYPHS[(i * 13 + step * 7) % GLYPHS.length])).join(""));
        if (step >= Math.max(...lands, 0)) window.clearInterval(id);
      }, 55);
    }, delay);
    return () => { window.clearTimeout(start); window.clearInterval(id); };
  }, [target, delay]);
  return (
    <span className={`flap ${tone} ${size}`} aria-label={text}>
      {[...shown].map((ch, i) => <i key={i} aria-hidden data-c={ch}>{ch === " " ? " " : ch}</i>)}
    </span>
  );
};

// ------------------------------------------------------------------ slot-machine counter

/** A number that rolls up digit by digit (slot machine), once it scrolls into view. */
export const Slot = ({ value, prefix = "", suffix = "", decimals = 0 }: { value: number; prefix?: string; suffix?: string; decimals?: number }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [on, setOn] = useState(reduce());
  useEffect(() => {
    if (on || !ref.current) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setOn(true); io.disconnect(); } }, { threshold: 0.4 });
    io.observe(ref.current);
    const fallback = window.setTimeout(() => setOn(true), 2500); // never sit on zeros
    return () => { io.disconnect(); window.clearTimeout(fallback); };
  }, [on]);
  const s = value.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <span className="slot" ref={ref} aria-label={`${prefix}${s}${suffix}`}>
      {prefix}
      {[...s].map((ch, i) => /\d/.test(ch)
        ? <span key={i} className="col" aria-hidden><span className="reel" style={{ transform: `translateY(-${on ? +ch * 10 : 0}%)`, transitionDelay: `${i * 70}ms` }}>{"0123456789".split("").map((d) => <span key={d}>{d}</span>)}</span></span>
        : <span key={i} aria-hidden>{ch}</span>)}
      {suffix}
    </span>
  );
};

// ------------------------------------------------------------------ confetti (paper, of course)

export const confetti = (x: number, y: number) => {
  if (reduce()) return;
  const cv = document.createElement("canvas"); cv.className = "confetti";
  const dpr = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  document.body.appendChild(cv);
  const g = cv.getContext("2d")!; g.scale(dpr, dpr);
  const cols = ["#FFC21A", "#F4F1EA", "#2EBD85", "#FF3B4E"];
  const ps = Array.from({ length: 90 }, (_, i) => ({ x, y, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, w: 6 + Math.random() * 8, h: 4 + Math.random() * 6, c: cols[i % 4] }));
  const t0 = performance.now();
  const f = (now: number) => {
    const t = (now - t0) / 1000;
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of ps) { p.vy += 0.45; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr; g.save(); g.globalAlpha = Math.max(0, 1 - t / 2.2); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore(); }
    if (t < 2.3) requestAnimationFrame(f); else cv.remove();
  };
  requestAnimationFrame(f);
};

// ------------------------------------------------------------------ the departures board (leaderboard)

export type Row = { wallet: string; display: string; left: number; topX: number; topSym: string; bigSym: string; score: number; persona: string; sells: number };
export type By = "left" | "x" | "score";
const TABS: [By, string, string][] = [["left", "Most fumbled", "Total $ left on the table after selling"], ["x", "Biggest fumble", "The biggest run after a single sell"], ["score", "Paper hands score", "Out of 100 · wallets with 3+ sells"]];
const safe = (p: string) => p === "Sniper" || p === "Diamond Hands";
export const boardGet = async (by: By, limit = 12): Promise<Row[] | null> => { try { const r = await fetch(`api/board?by=${by}&limit=${limit}`); return r.ok ? (await r.json()).rows : null; } catch { return null; } };
const money = (v: number) => "$" + Math.round(v).toLocaleString("en-US");
const xs = (m: number) => (m >= 10 ? m.toFixed(1) : m.toFixed(2).replace(/0$/, "")) + "×";

const Clock = () => {
  const [t, setT] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setT(new Date()), 30000); return () => clearInterval(id); }, []);
  return <Flap text={t.toISOString().slice(11, 16)} tone="y" size="s" />;
};

export const Board = ({ me, onPick, id = "board" }: { me?: string; onPick?: (w: string) => void; id?: string }) => {
  const [by, setBy] = useState<By>("left");
  const [rows, setRows] = useState<Row[] | null | undefined>(undefined);
  useEffect(() => { let live = true; setRows(undefined); boardGet(by).then((r) => live && setRows(r)); return () => { live = false; }; }, [by, me]);
  const val = (r: Row) => (by === "left" ? money(r.left) : by === "x" ? xs(r.topX) : `${r.score}/100`);
  const flight = (r: Row) => "$" + (by === "x" ? r.topSym : r.bigSym || r.topSym || "—");
  const list = rows ?? [];
  return (
    <section className="dep" id={id} aria-labelledby={`${id}-h`}>
      <div className="dep-top">
        <div><p className="kick y">● Live board · updates as wallets check in</p><h2 id={`${id}-h`}>Departures</h2></div>
        <div className="dep-clock"><span className="kick">UTC</span><Clock /></div>
      </div>
      <div className="tabs" role="tablist" aria-label="Board">
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={by === k} className={by === k ? "on" : ""} onClick={() => setBy(k)}>{l}</button>)}
      </div>
      <p className="dep-note">{TABS.find((t) => t[0] === by)![2]}. Tap a row to watch that wallet's film.</p>
      <div className="fb" role="table" aria-label={TABS.find((t) => t[0] === by)![1]}>
        <div className="fb-h" role="row"><span role="columnheader">Gate</span><span role="columnheader">Passenger</span><span role="columnheader">Flight</span><span role="columnheader">{by === "left" ? "Left behind" : by === "x" ? "Ran" : "Score"}</span><span role="columnheader">Status</span></div>
        {rows === undefined ? <div className="fb-empty"><Flap text="UPDATING BOARD" tone="y" /></div>
          : rows === null ? <div className="fb-empty"><Flap text="BOARD OFFLINE" tone="r" /></div>
          : list.length === 0 ? <div className="fb-empty"><Flap text="BOARDING SOON" tone="y" /></div>
          : list.map((r, i) => (
            <button key={r.wallet} role="row" className={`fb-r${r.wallet === me ? " me" : ""}`} onClick={() => onPick?.(r.wallet)} title={`Watch ${r.display}'s film`}>
              <span role="cell"><Flap text={String(i + 1).padStart(2, "0")} tone="y" delay={i * 60} /></span>
              <span role="cell"><Flap text={r.display.replace("…", "").slice(0, 6)} delay={i * 60 + 40} /></span>
              <span role="cell"><Flap text={flight(r).slice(0, 10)} delay={i * 60 + 80} /></span>
              <span role="cell"><Flap text={val(r)} tone={by === "score" ? "" : "r"} delay={i * 60 + 120} /></span>
              <span role="cell"><em className={`status ${safe(r.persona) ? "ok" : "l"}`}>{safe(r.persona) ? "Landed safe" : "Departed w/o you"}</em></span>
            </button>
          ))}
      </div>
    </section>
  );
};

/** The live strip under the nav: real fumbles from the board, scrolling. */
export const Ticker = () => {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => { boardGet("left", 12).then((r) => r && setRows(r)); }, []);
  if (!rows.length) return <div className="ticker" aria-hidden><div className="in"><span><b className="live">LIVE</b> Departures board opening</span></div></div>;
  const items = rows.map((r) => <span key={r.wallet}><b>{r.display}</b> left <b className="y">{money(r.left)}</b>{r.bigSym ? <> on ${r.bigSym}</> : null}{r.topX ? <> · ran <b className="r">{xs(r.topX)}</b></> : null}</span>);
  return <div className="ticker" aria-label="Live fumbles"><div className="in"><b className="live">LIVE</b>{items}<b className="live">LIVE</b>{items}</div></div>;
};

// ------------------------------------------------------------------ the boarding transition (replaces the gold dust)

export const boarding = (wallet: string): Promise<void> => new Promise((done) => {
  const el = document.createElement("div"); el.className = "boarding"; el.setAttribute("aria-hidden", "true");
  const line = `NOW BOARDING  ${wallet.slice(0, 6)}…${wallet.slice(-4)}`.toUpperCase();
  el.innerHTML = `<div class="b-in"><p>GATE 0X · MONTRA FUMBLES</p><div class="b-row">${[...line].map((c, i) => `<i style="animation-delay:${i * 28}ms">${c === " " ? "&nbsp;" : c}</i>`).join("")}</div><p class="b-sub">Pulling your receipts…</p></div>`;
  document.body.appendChild(el);
  const ms = reduce() ? 250 : 1150;
  setTimeout(() => { done(); el.classList.add("out"); setTimeout(() => el.remove(), 500); }, ms);
});

// ------------------------------------------------------------------ the tip jar: a boarding-pass upgrade for the dev

const EVM = "0xFa15283B60371F0Be5265Be7FE4798803b2Bb776";
const SOL = "5c6rkfYzzBt4h1wSef7UW7ThFnnPUTQmz6L6AJ6taeMw";
const BTC = "bc1qdpw585muz8q23jkn30rdg0kxlfdl9h4557m4u2";
type Chain = { id: string; name: string; sym: string; addr: string; cg: string; dec: number; chainId?: number; rpc?: string; kind: "evm" | "sol" | "btc" };
const CHAINS: Chain[] = [
  { id: "hyper", name: "HyperEVM", sym: "HYPE", addr: EVM, cg: "hyperliquid", dec: 18, chainId: 999, rpc: "https://rpc.hyperliquid.xyz/evm", kind: "evm" },
  { id: "base", name: "Base", sym: "ETH", addr: EVM, cg: "ethereum", dec: 18, chainId: 8453, rpc: "https://mainnet.base.org", kind: "evm" },
  { id: "eth", name: "Ethereum", sym: "ETH", addr: EVM, cg: "ethereum", dec: 18, chainId: 1, rpc: "https://ethereum-rpc.publicnode.com", kind: "evm" },
  { id: "sol", name: "Solana", sym: "SOL", addr: SOL, cg: "solana", dec: 9, kind: "sol" },
  { id: "btc", name: "Bitcoin", sym: "BTC", addr: BTC, cg: "bitcoin", dec: 8, kind: "btc" },
];
// real photos (Wikimedia Commons, credited in the footer) and the Blender diamond
const TIERS: [string, number, string, string][] = [
  ["tp", 1, "A roll of paper", "For your paper hands"],
  ["burger", 3.5, "One McDouble", "What you could've bought"],
  ["coffee", 5, "Buy the dev a coffee", "Keeps the board flipping"],
  ["diamond", 50, "Diamond hands", "Held the whole way. Legend."],
];
const rpcCall = (url: string, method: string, params: unknown[]) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) }).then((r) => r.json()).then((d) => d.result);
const toUnits = (amount: number, dec: number) => BigInt(Math.round(amount * 10 ** Math.min(dec, 9))) * 10n ** BigInt(Math.max(0, dec - 9));
const fmtAmt = (a: number) => (a >= 1 ? a.toFixed(3) : a >= 0.01 ? a.toFixed(4) : a.toPrecision(3)).replace(/\.?0+$/, "");

/** Prices + live balances: the jar's total in USD across every chain (all reads are public, front end only). */
const useJar = () => {
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [usd, setUsd] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      let p: Record<string, number> = {};
      try { const d = await (await fetch("https://api.coingecko.com/api/v3/simple/price?ids=hyperliquid,solana,ethereum,bitcoin&vs_currencies=usd")).json(); p = Object.fromEntries(Object.entries(d).map(([k, v]: [string, any]) => [k, v.usd])); } catch { /* prices stay unknown */ }
      if (!p.hyperliquid) { try { const c = await (await fetch("https://api.montramarkets.xyz/api/config")).json(); p.hyperliquid = c.quotes?.find((q: any) => q.symbol === "HYPE")?.usd; } catch { /* */ } }
      if (live) setPrices(p);
      const bal = await Promise.all(CHAINS.map(async (c) => {
        try {
          if (c.kind === "evm") return Number(BigInt(await rpcCall(c.rpc!, "eth_getBalance", [c.addr, "latest"]))) / 1e18;
          if (c.kind === "sol") return (await rpcCall("https://solana-rpc.publicnode.com", "getBalance", [c.addr]))?.value / 1e9 || 0;
          const d = await (await fetch(`https://mempool.space/api/address/${c.addr}`)).json(); return (d.chain_stats.funded_txo_sum - d.chain_stats.spent_txo_sum) / 1e8;
        } catch { return 0; }
      }));
      if (live) setUsd(bal.reduce((s, b, i) => s + b * (p[CHAINS[i].cg] ?? 0), 0));
    })();
    return () => { live = false; };
  }, []);
  return { prices, usd };
};

const QR = ({ text }: { text: string }) => {
  const svg = useMemo(() => { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }, [text]);
  return <div className="qr" role="img" aria-label="QR code for this tip" dangerouslySetInnerHTML={{ __html: svg }} />;
};

export const TipJar = ({ compact = false, id = "tip" }: { compact?: boolean; id?: string }) => {
  const [tier, setTier] = useState(2);
  const CUSTOM = TIERS.length; // the "name your price" tier: any amount from $1
  const [custom, setCustom] = useState("10");
  const [cid, setCid] = useState("hyper");
  const [msg, setMsg] = useState<string | null>(null);
  const { prices, usd } = useJar();
  const c = CHAINS.find((x) => x.id === cid)!;
  const price = prices[c.cg];
  const customUsd = Number(custom);
  const customOk = Number.isFinite(customUsd) && customUsd >= 1 && customUsd <= 100000;
  const usdAmt = tier === CUSTOM ? (customOk ? Math.round(customUsd * 100) / 100 : 0) : TIERS[tier][1];
  const amt = price && usdAmt >= 1 ? usdAmt / price : null;
  const uri = c.kind === "evm" ? `ethereum:${c.addr}@${c.chainId}${amt ? `?value=${toUnits(amt, 18).toString()}` : ""}`
    : c.kind === "sol" ? `solana:${c.addr}?${amt ? `amount=${fmtAmt(amt)}&` : ""}label=Montra%20Fumbles&message=Upgrade%20the%20dev`
    : `bitcoin:${c.addr}${amt ? `?amount=${fmtAmt(amt)}` : ""}`;
  const eth = (window as any).ethereum;
  const flash = (s: string, e?: { clientX: number; clientY: number }) => { setMsg(s); if (e) confetti(e.clientX, e.clientY); setTimeout(() => setMsg(null), 2600); };
  const copy = async (e: React.MouseEvent) => { try { await navigator.clipboard.writeText(c.addr); flash(`${c.name} address copied. Thank you, legend.`, e); } catch { flash("Couldn't copy. Long-press the address instead."); } };
  const send = async (e: React.MouseEvent) => {
    if (!eth || !amt) return;
    try {
      const [from] = await eth.request({ method: "eth_requestAccounts" });
      const hex = "0x" + c.chainId!.toString(16);
      try { await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] }); }
      catch (err: any) {
        if (err?.code === 4902 && c.id === "hyper") await eth.request({ method: "wallet_addEthereumChain", params: [{ chainId: hex, chainName: "HyperEVM", nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, rpcUrls: [c.rpc], blockExplorerUrls: ["https://hyperevmscan.io"] }] });
        else throw err;
      }
      await eth.request({ method: "eth_sendTransaction", params: [{ from, to: c.addr, value: "0x" + toUnits(amt, 18).toString(16) }] });
      flash("Sent. The dev just got upgraded. 🛫", e);
    } catch (err: any) { flash(err?.code === 4001 ? "No worries, maybe next flight." : "Wallet didn't go through. Try the QR or copy the address."); }
  };
  return (
    <section className={`tipjar${compact ? " compact" : ""}`} id={id} aria-labelledby={`${id}-h`}>
      <div className="pass">
        <div className="pass-l">
          <p className="kick">Boarding pass · Seat 0x · Class: upgrade</p>
          <h2 id={`${id}-h`}>Upgrade the dev to first class</h2>
          <p className="pass-copy">Montra Fumbles is free, has no ads and renders every film on your own device. If it roasted you good, tip the dev. Every tip lands in the jar below, live.</p>
          <div className="jar">
            <span className="kick">The jar</span>
            <b>{usd == null ? "…" : usd > 0 ? <Slot value={usd} prefix="$" decimals={2} /> : "$0"}</b>
            <span className="jar-sub">{usd == null ? "counting" : usd > 0 ? "from fumblers like you" : "Empty. Be the first to upgrade the dev."}</span>
          </div>
        </div>
        <div className="pass-stub" aria-hidden><span>MONTRA</span><span>FUMBLES</span><span>✈</span></div>
      </div>
      <div className="tip-r">
        <div className="tiers" role="radiogroup" aria-label="Tip size">
          {TIERS.map(([em, usdv, label, sub], i) => (
            <button key={label} role="radio" aria-checked={tier === i} className={`tier${tier === i ? " on" : ""}`} onClick={() => setTier(i)}>
              <span className={`ph ph-${em}`} aria-hidden>{em === "diamond" ? <span className="spin" style={{ backgroundImage: `url(${asset("real/diamond.webp")})` }} /> : <img src={asset(`real/${em}.webp`)} alt="" loading="lazy" />}</span><b>${usdv % 1 ? usdv.toFixed(2) : usdv}</b><span className="lab">{label}</span><span className="sub">{sub}</span>
            </button>
          ))}
          <button role="radio" aria-checked={tier === CUSTOM} className={`tier custom${tier === CUSTOM ? " on" : ""}`} onClick={() => setTier(CUSTOM)}>
            <span className="ph ph-lambo" aria-hidden><img src={asset("real/lambo.webp")} alt="" loading="lazy" /></span>
            <span className="cu-r"><b>Name your price</b><span className="lab">Any amount from $1</span><span className="sub">Dream big. The dev's still saving for this.</span></span>
          </button>
        </div>
        {tier === CUSTOM ? (
          <label className="custom-in">
            <span className="kick">Your tip in USD</span>
            <span className="cin"><i aria-hidden>$</i><input type="number" inputMode="decimal" min={1} step={0.5} value={custom} onChange={(e) => setCustom(e.target.value)} aria-invalid={!customOk} aria-describedby={`${id}-min`} /></span>
            <span id={`${id}-min`} className={`min${customOk ? "" : " bad"}`}>{customOk ? "Minimum $1. Thank you, legend." : "Minimum tip is $1."}</span>
          </label>
        ) : null}
        <div className="chains" role="tablist" aria-label="Network">
          {CHAINS.map((x) => <button key={x.id} role="tab" aria-selected={cid === x.id} className={cid === x.id ? "on" : ""} onClick={() => setCid(x.id)}>{x.name}</button>)}
        </div>
        <div className="pay">
          <QR text={uri} />
          <div className="pay-r">
            <p className="kick">{tier === CUSTOM ? `$${usdAmt || "—"} tip` : TIERS[tier][2]} on {c.name}</p>
            <p className="amt">{amt ? <>{fmtAmt(amt)} <span>{c.sym}</span></> : usdAmt >= 1 ? <>${usdAmt} <span>in {c.sym}</span></> : <span className="need">Enter $1 or more</span>}</p>
            <button className="addr" onClick={copy} aria-label={`Copy ${c.name} address`}><code>{c.addr}</code><span>Copy</span></button>
            <div className="pay-actions">
              {c.kind === "evm" && eth ? <button className="shimmer" onClick={send} disabled={!amt}><span>Send with wallet</span></button> : null}
              <a className="ghost" href={uri}>Open in wallet app</a>
            </div>
            <p className="fine" aria-live="polite">{msg ?? (c.kind === "evm" ? "One address for HyperEVM, Base and Ethereum. Scan the QR or copy it." : "Scan the QR with any wallet, or copy the address.")}</p>
          </div>
        </div>
      </div>
    </section>
  );
};
