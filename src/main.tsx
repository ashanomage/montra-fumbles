// Montra Fumbles. Paste a wallet → the page dissolves into gold dust → your 20 s film plays full screen (the coins you
// sold too early, replayed on their real candles) → Your fumbles: save the video (9:16 or 16:9, auto-download), the X
// card and the Stories card, post, and see where you land on the leaderboard.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { Assets } from "./draw";
import { Board, type By, Flap, Slot, Ticker, TipJar, boardGet, boarding } from "./ui";
import { type Mix, Speaker, asset, filmMix } from "./audio";
import { type FSnap, buildFumbles, isAddress, loadCharts } from "./data";
import { type Aspect, SIZE, exportVideo } from "./exporter";
import { FILM_SEC, type Scene, filmView, layout, mc, renderFrame, starts } from "./film";
import { CLIP_NAMES, MEMES, REAL, buildFilm, drawWanted, musicCues } from "./mog";
import { background } from "./scenes";
import "./style.css";

const BUILD = "f3-0";
(globalThis as any).__BUILD = BUILD;
const SAMPLES = [
  { label: "a trader", wallet: "0x80bffee5c265061934b16fdfb1638d8d232061da" },
  { label: "a holder", wallet: "0xc028a98477319006bd0eab0d436893310eab65cb" },
];
const MARK = "M259.159 89.329L354.471 0.00139487L449.783 0.00490694V157.868L304.024 157.866L449.783 273.104V341.64H331.06L259.159 217.222V341.64H190.623V217.222L118.726 341.604L0.00271331 341.64V273.104L145.755 157.866H0L0.00271331 0.00212551L95.3128 0L190.623 89.329V0.0181332H259.159V89.329Z";
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const touch = () => matchMedia("(pointer: coarse)").matches;
const deviceAspect = (): Aspect => (innerWidth >= innerHeight ? "16:9" : "9:16");
const money = (v: number) => "$" + Math.round(v).toLocaleString("en-US");
const xs = (m: number) => (m >= 10 ? m.toFixed(1) : m.toFixed(2).replace(/0$/, "")) + "x";

type Base = { f: FSnap; A: Assets; speaker: Speaker };
type Loaded = Base & { scenes: Scene[]; mix: Mix; token: string | null };
type Phase = { kind: "landing" } | { kind: "loading"; label: string; pct: number } | ({ kind: "pick"; busy?: string } & Base) | ({ kind: "film" } & Loaded) | ({ kind: "done" } & Loaded) | { kind: "error"; message: string };

const loadImg = (src: string) => new Promise<HTMLImageElement | null>((res) => { const i = new Image(); i.decoding = "async"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
/** Logos come from Montra's API as blobs, so the canvas stays exportable; a monogram if one fails. */
const loadLogos = async (f: FSnap) => {
  const logos = new Map<string, HTMLImageElement | null>();
  await Promise.all(Object.entries(f.tokens).map(async ([a, t]) => {
    let im: HTMLImageElement | null = null;
    // straight from the host when it allows it, else through our own image proxy (some hosts block cross-origin reads)
    const alt = t.logo?.includes("/ipfs/") ? `https://ipfs.io/ipfs/${t.logo.split("/ipfs/")[1]}` : null;
    for (const src of t.logo ? [t.logo, `api/img?u=${encodeURIComponent(t.logo)}`, ...(alt ? [alt] : [])] : []) {
      try { const r = await fetch(src, { mode: "cors" }); const b = await r.blob(); if (r.ok && b.type.startsWith("image/")) { im = await loadImg(URL.createObjectURL(b)); if (im) break; } } catch { /* next */ }
    }
    logos.set(a, im);
  }));
  return logos;
};
/** The meme templates and the Blender trophy, loaded into the same image map the film draws from. */
const loadFx = async (logos: Map<string, HTMLImageElement | null>) => {
  await Promise.all([...MEMES.map((m) => [`meme:${m}`, `memes/${m}.webp`]), ...CLIP_NAMES.map((m) => [`clip:${m}`, `clips/${m}.webp`]), ...REAL.map((m) => [`real:${m}`, `real/${m}.webp`]), ["fx:trophy", "trophy.webp"]].map(async ([k, p]) => logos.set(k, await loadImg(asset(p)))));
  return logos;
};
const fontsReady = () => Promise.all(['"Instrument Serif"', '"Instrument Serif Italic"', '"JetBrains Mono"', '"Inter"'].map((x) => document.fonts.load(`40px ${x}`))).then(() => document.fonts.ready);
const download = (blob: Blob, name: string) => {
  const u = URL.createObjectURL(blob); const a = document.createElement("a");
  a.href = u; a.download = name; a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 10 * 60000);
};
const save = async (blob: Blob, name: string): Promise<"shared" | "downloaded" | "cancelled"> => {
  const file = new File([blob], name, { type: blob.type });
  if (touch() && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return "shared"; } catch (e) { if ((e as Error).name === "AbortError") return "cancelled"; }
  }
  download(blob, name); return "downloaded";
};
const enterFullscreen = () => { const el = document.documentElement as any; try { (el.requestFullscreen ?? el.webkitRequestFullscreen)?.call(el, { navigationUI: "hide" })?.catch?.(() => {}); } catch { /* */ } };
const exitFullscreen = () => { const d = document as any; if (d.fullscreenElement || d.webkitFullscreenElement) { try { (d.exitFullscreen ?? d.webkitExitFullscreen)?.call(d)?.catch?.(() => {}); } catch { /* */ } } };

// ------------------------------------------------------------------ leaderboard

const BOARDS: [By, string, string][] = [["left", "Most fumbled", "Total $ left on the table after selling"], ["x", "Biggest fumble", "The biggest run after a single sell"], ["score", "Paper Hands Score", "Out of 100, wallets with 3+ sells"]];
const boardPost = async (wallet: string): Promise<{ ranks: Record<By, number | null>; total: number } | null> => {
  try { const r = await fetch("api/board", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet }) }); return r.ok ? await r.json() : null; } catch { return null; }
};

// ------------------------------------------------------------------ export jobs (one per framing, one at a time)

type Job = { state: "idle" | "queued" | "busy" | "done" | "error"; pct: number; eta: number | null; at: number; blob?: Blob; error?: string; want?: boolean; auto?: boolean };
const blank = (): Job => ({ state: "idle", pct: 0, eta: null, at: 0 });
const jobs = { map: { "9:16": blank(), "16:9": blank() } as Record<Aspect, Job>, subs: new Set<() => void>(), running: null as Aspect | null, ctl: null as AbortController | null, l: null as Loaded | null };
const setJob = (a: Aspect, j: Partial<Job>) => { jobs.map[a] = { ...jobs.map[a], ...j, at: Date.now() }; jobs.subs.forEach((f) => f()); };
const useJobs = () => { const [, f] = useState(0); useEffect(() => { const s = () => f((x) => x + 1); jobs.subs.add(s); return () => { jobs.subs.delete(s); }; }, []); return jobs.map; };
const fileName = (f: FSnap, a: Aspect) => `montra-fumbles-${f.year}-${f.wallet.slice(2, 8)}${jobs.l?.token ? "-" + (f.tokens[jobs.l.token]?.symbol ?? "").toLowerCase().replace(/[^a-z0-9]/g, "") : ""}-${a === "9:16" ? "story" : "wide"}.mp4`;
const pump = () => {
  const l = jobs.l;
  if (!l || jobs.running) return;
  const next = (["9:16", "16:9"] as Aspect[]).find((a) => jobs.map[a].state === "queued");
  if (!next) return;
  jobs.running = next;
  const ctl = new AbortController(); jobs.ctl = ctl;
  setJob(next, { state: "busy", pct: 0, eta: null });
  exportVideo(l.f, l.A, next, l.mix, (p) => setJob(next, { pct: p.pct, eta: p.eta }), ctl.signal, l.token)
    .then((blob) => {
      (window as any).__exportBlob = blob;
      const j = jobs.map[next]; const auto = !!j.want && !isIOS();
      if (auto) download(blob, fileName(l.f, next));
      setJob(next, { state: "done", pct: 1, eta: 0, blob, auto: auto || j.auto });
    })
    .catch((e) => { if ((e as Error).name !== "AbortError") setJob(next, { state: "error", error: (e as Error).message }); else setJob(next, blank()); })
    .finally(() => { jobs.running = null; jobs.ctl = null; pump(); });
};
const queue = (a: Aspect, want = false) => {
  const j = jobs.map[a];
  if (want) setJob(a, { want: true });
  if (j.state === "idle" || j.state === "error") { setJob(a, { state: "queued", pct: 0, eta: null, error: undefined }); pump(); }
};
const resetJobs = () => { jobs.ctl?.abort(); jobs.map = { "9:16": blank(), "16:9": blank() }; jobs.running = null; jobs.l = null; jobs.subs.forEach((f) => f()); };

// ------------------------------------------------------------------ the film, full screen

const fit = (c: HTMLCanvasElement) => {
  const r = c.getBoundingClientRect();
  let dpr = Math.min(2, devicePixelRatio || 1);
  if (r.width * r.height * dpr * dpr > 2.4e6) dpr = Math.sqrt(2.4e6 / (r.width * r.height));
  const W = Math.max(2, Math.round(r.width * dpr)), H = Math.max(2, Math.round(r.height * dpr));
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  return [W, H];
};

const Theater = ({ l, onDone }: { l: Loaded; onDone: () => void }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const [muted, setMuted] = useState(false);
  useEffect(() => {
    const g = canvas.current!.getContext("2d", { alpha: false })!;
    const st = starts(l.scenes);
    const clock = l.speaker.play(l.mix);
    let raf = 0, ended = false;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const [W, H] = fit(canvas.current!);
      const T = Math.max(0, clock());
      if (T >= FILM_SEC) { if (!ended) { ended = true; onDone(); } return; }
      renderFrame(g, layout(W, H), l.A, l.f, l.scenes, filmView(st, T), T, true);
      if (bar.current) bar.current.style.width = `${(T / FILM_SEC) * 100}%`;
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); l.speaker.stop(); };
  }, [l, onDone]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onDone(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [onDone]);
  return (
    <div className="theater">
      <canvas ref={canvas} className="film-canvas" aria-label="Your Montra Fumbles film" />
      <div className="chrome">
        <div className="bars film"><div ref={bar} /></div>
        <div className="tools">
          <span className="tag">Your film · 0:{FILM_SEC}</span>
          <span>
            <button onClick={() => { const m = !muted; setMuted(m); l.speaker.mute(m); }}>{muted ? "Sound off" : "Sound on"}</button>
            <button onClick={onDone}>Skip ›</button>
          </span>
        </div>
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ cards

const cardCanvas = (l: Loaded, W: number, H: number) => {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d")!;
  const L = layout(W, H);
  background(g, L, l.A, 9, 1, 1);
  drawWanted(g, L, l.A, l.f, l.token, 9, 9);
  return c;
};
const cardBlob = (l: Loaded, story: boolean): Promise<Blob> => new Promise((r) => cardCanvas(l, story ? 1080 : 1600, story ? 1920 : 900).toBlob((b) => r(b!), "image/png"));

// ------------------------------------------------------------------ your fumbles (save screen)

const Done = ({ l, onFilm, onReset, onPick, onCoin }: { l: Loaded; onFilm: () => void; onReset: () => void; onPick: (w: string) => void; onCoin: () => void }) => {
  const { f } = l;
  const map = useJobs();
  const [aspect, setAspect] = useState<Aspect>(() => deviceAspect());
  const job = map[aspect];
  const [saved, setSaved] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [rank, setRank] = useState<{ ranks: Record<By, number | null>; total: number } | null>(null);
  const [, tick] = useState(0);
  useEffect(() => { queue(aspect); }, [aspect]);
  useEffect(() => { if (job.state !== "busy") return; const id = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(id); }, [job.state]);
  useEffect(() => { if (!(map["9:16"].state === "busy" || map["16:9"].state === "busy")) return; const w = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; }; addEventListener("beforeunload", w); return () => removeEventListener("beforeunload", w); }, [map]);
  useEffect(() => setSaved(null), [aspect]);
  useEffect(() => { boardPost(f.wallet).then(setRank); }, [f.wallet]);
  const posters = useMemo(() => ({ "9:16": cardCanvas(l, 432, 768).toDataURL("image/jpeg", 0.88), "16:9": cardCanvas(l, 768, 432).toDataURL("image/jpeg", 0.88) }), [l]);
  const link = `${location.origin}${location.pathname}?w=${f.wallet}`;
  const big = f.biggest, bx = f.biggestX;
  const sym = (a?: string) => (a ? f.tokens[a]?.symbol ?? "?" : "?");
  const pc = (l.token ? f.coins.find((c) => c.token === l.token) : f.coins[0]) ?? null;
  const [post, setPost] = useState(f.totals.left > 0
    ? `I fumbled ${money(f.totals.left)} on @MontraXYZ this year.\n${pc ? (pc.xFromEntry && pc.xFromEntry >= 1.25 && pc.tookX != null ? `Sold $${sym(pc.token)} at ${xs(pc.tookX)}. It ran ${xs(pc.xFromEntry)} from my entry. ` : `Sold $${sym(pc.token)} right before a ${xs(pc.xAfterSell)}. `) : bx ? `Sold $${sym(bx.token)} right before a ${xs(bx.mult)}. ` : ""}Paper Hands Score: ${f.score}/100. Verdict: ${f.persona.name}.\n\nSee yours: ${link}`
    : `Nothing got away from me on @MontraXYZ this year. Verdict: ${f.persona.name}.\n\nSee yours: ${link}`);
  const ready = job.state === "done" && !!job.blob;
  const pct = Math.round(job.pct * 100);
  const left = job.eta == null ? null : Math.max(1, job.eta - (Date.now() - job.at) / 1000);
  const eta = left == null ? "working out the time left" : left < 60 ? `about ${Math.ceil(left)} s left` : `about ${Math.floor(left / 60)} min ${String(Math.round(left % 60)).padStart(2, "0")} s left`;
  const fileUrl = useMemo(() => (job.blob ? URL.createObjectURL(job.blob) : null), [job.blob]);
  const name = fileName(f, aspect);
  const asked = !!job.want;
  const onVideo = async () => { if (ready) { const how = await save(job.blob!, name); setSaved(how === "cancelled" ? null : how); return; } queue(aspect, true); };
  const label = ready ? (saved || job.auto ? "Saved · save again" : asked && isIOS() ? "Ready · tap to save" : "Save video") : job.state === "error" ? "Try again" : job.state === "busy" ? `Rendering · ${pct}%` : job.state === "queued" ? "Waiting…" : "Save video";
  const [W, H] = SIZE[aspect];
  const sub = ready ? `MP4 · ${W}×${H} · ready` : job.state === "error" ? (job.error ?? "something went wrong") : job.state === "busy" ? `${eta}${asked ? (isIOS() ? " · tap again when ready" : " · downloads by itself") : ""}` : `MP4 · ${W}×${H} · 0:${FILM_SEC}`;
  return (
    <>
      <section className="yours" data-enter>
        <div className={`wrap grid ${aspect === "16:9" ? "wide" : ""}`}>
          <div className="result">
            <p className="eyebrow"><span className="dot" />{f.display} · {f.year}</p>
            <h1 className="persona">{f.totals.left > 0 ? <>{money(f.totals.left)} <em>fumbled.</em></> : <>Verdict: <em>{f.persona.name}.</em></>}</h1>
            <p className="lede">{f.totals.left > 0 ? <>Verdict: <b>{f.persona.name}</b>. {f.persona.line} Paper Hands Score <b>{f.score}/100</b>.</> : f.persona.line}</p>
            {rank ? <p className="ranks">{(["left", "x", "score"] as By[]).filter((k) => rank.ranks[k]).map((k) => <span key={k}><b>#{rank.ranks[k]}</b> {BOARDS.find((b) => b[0] === k)![1].toLowerCase()}</span>)}<a href="#board">see the board</a></p> : null}
            <div className="seg" role="radiogroup" aria-label="Video shape">
              {(["9:16", "16:9"] as Aspect[]).map((a) => (
                <button key={a} role="radio" aria-checked={aspect === a} className={aspect === a ? "on" : ""} onClick={() => setAspect(a)}>
                  <i className={`shape s${a.replace(":", "")}`} aria-hidden /><b>{a}</b><small>{a === "9:16" ? "Stories, TikTok, Reels" : "X, YouTube, desktop"}</small>
                  {map[a].state === "done" ? <em>ready</em> : null}
                </button>
              ))}
            </div>
            <div className="actions">
              <button className={`btn primary ${job.state}${ready && asked && !saved && !job.auto && isIOS() ? " pulse" : ""}`} onClick={job.state === "error" ? () => queue(aspect, true) : onVideo} disabled={job.state === "busy" && asked}>
                <span className="bar" style={{ width: job.state === "busy" ? `${job.pct * 100}%` : "0%" }} />
                <span className="t">{label}</span><small>{sub}</small>
              </button>
              <button className="btn" onClick={async () => save(await cardBlob(l, false), name.replace(/-(story|wide)\.mp4$/, "-card.png"))}><span className="t">Save card</span><small>PNG · 1600×900 for X</small></button>
            </div>
            <p className="open"><button className="linkish" onClick={async () => save(await cardBlob(l, true), name.replace(/-(story|wide)\.mp4$/, "-story.png"))}>Save the 1080×1920 card for Stories</button></p>
            {job.state === "busy" || job.state === "queued" ? <p className="keep"><span className="dot" />Keep this tab open until your video is ready. Switching tabs is fine; closing the browser stops it.</p> : null}
            {ready && fileUrl ? <p className="open">Didn't save? <a href={fileUrl} target="_blank" rel="noopener" download={name}>Open the video</a>{touch() ? " and use Share, then Save Video." : "."}</p> : null}
            <label className="post"><span className="label">Your post</span><textarea value={post} onChange={(e) => setPost(e.target.value)} rows={5} /></label>
            <div className="actions">
              <a className="btn x" href={`https://x.com/intent/post?text=${encodeURIComponent(post)}`} target="_blank" rel="noopener"><span className="t">Post on X</span><small>you post it; attach the video or card</small></a>
              <button className="btn" onClick={() => { navigator.clipboard?.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1600); }}><span className="t">{copied ? "Link copied" : "Copy link"}</span><small>opens these fumbles</small></button>
            </div>
            <div className="again-row">
              <button className="again" onClick={onFilm}>Watch the film again</button>
              {l.f.coins.length > 1 ? <button className="again duel-link" onClick={onCoin}>Make one for another coin</button> : null}
              <button className="again" onClick={onReset}>Check another wallet</button>
            </div>
          </div>
          <div className={`frame f${aspect.replace(":", "")}`}>
            <div className="glow" aria-hidden />
            <div className="screen">
              {ready && fileUrl ? <video key={fileUrl} src={fileUrl} controls playsInline loop poster={posters[aspect]} /> : <img src={posters[aspect]} alt={`Your fumbles card, ${aspect}`} />}
              {!ready && job.state === "busy" ? <div className="cover"><div className="ring"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" /><circle className="arc" cx="50" cy="50" r="44" style={{ strokeDashoffset: 276 * (1 - job.pct) }} /></svg><span>{pct}%</span></div><p>{eta}</p></div> : null}
            </div>
          </div>
        </div>
      </section>
      <section className="report">
        <div className="wrap">
          <p className="eyebrow"><span className="dot" />Every sell, checked</p>
          <h2>The full <em>report.</em></h2>
          <div className="stats">
            <div><b>{money(f.totals.got)}</b><span>what you sold for</span></div>
            <div><b>{money(f.totals.atPeak)}</b><span>the same coins at their peaks</span></div>
            <div><b>{money(f.totals.now)}</b><span>the same coins today</span></div>
            <div><b>{f.totals.ran2x}/{f.totals.sells}</b><span>sells that ran 2x+ after</span></div>
          </div>
          {f.coins.length ? (
            <table className="tbl">
              <thead><tr><th>Coin</th><th>Entry → sold → ATH (mcap)</th><th>You took</th><th>From entry</th><th>After you sold</th><th>Left on the table</th></tr></thead>
              <tbody>{f.coins.slice(0, 20).map((c) => (
                <tr key={c.token}><td>${sym(c.token)}{c.sells > 1 ? <small> {c.sells} sells</small> : c.key.frac < 0.99 ? <small> {Math.round(c.key.frac * 100)}% of bag</small> : null}</td>
                  <td>{c.mcapEntry ? mc(c.mcapEntry) : "—"} → {c.key.mcapSell ? mc(c.key.mcapSell) : "—"} → {c.key.mcapPeak ? mc(c.key.mcapPeak) : "—"}</td>
                  <td className={c.tookX != null && c.tookX < 1 ? "r" : ""}>{c.tookX != null ? xs(c.tookX) : "—"}</td><td className="g">{c.xFromEntry != null ? xs(c.xFromEntry) : "—"}</td><td className="g">{xs(c.xAfterSell)}</td><td className="g">{money(c.left)}</td></tr>
              ))}</tbody>
            </table>
          ) : <p className="board-empty">No fumbles: nothing you sold ran 25% after you left.</p>}
          <p className="fine">Peak = the coin's highest traded price after your sale (true all-time high from then on, wicks included). Sells of coins that don't trade on Montra are left out{f.skipped ? ` (${f.skipped} here)` : ""}. Partial sells count for the part you sold.{big ? "" : ""}</p>
        </div>
      </section>
      <div className="wrap"><Board me={rank ? f.wallet : undefined} onPick={onPick} /></div>
      <div className="wrap"><TipJar compact id="tip-done" /></div>
    </>
  );
};

// ------------------------------------------------------------------ pick your fumble

const Picker = ({ b, busy, onMake }: { b: Base; busy?: string; onMake: (token: string) => void }) => {
  const { f, A } = b;
  const [sel, setSel] = useState(f.coins[0]?.token ?? "");
  const sym = (a: string) => f.tokens[a]?.symbol ?? "?";
  return (
    <section className="pick" data-enter>
      <div className="wrap">
        <p className="eyebrow"><span className="dot" />{f.display} · {f.coins.length} coins got away · {money(f.totals.left)} in all</p>
        <h1>Pick your <em>fumble.</em></h1>
        <p className="lede">Each one gets its own film and card: from the moment you bought, to your sell, to the top it made after. Your biggest is picked for you.</p>
        <div className="tiles" role="radiogroup" aria-label="Coins you fumbled">
          {f.coins.slice(0, 12).map((c, i) => {
            const im = A.logos.get(c.token) as HTMLImageElement | null | undefined;
            return (
              <button key={c.token} role="radio" aria-checked={sel === c.token} className={`tile${sel === c.token ? " on" : ""}`} onClick={() => setSel(c.token)} disabled={!!busy}>
                <span className="rank">#{i + 1}</span>
                <span className="logo">{im?.src ? <img src={im.src} alt="" /> : <b>{sym(c.token)[0]}</b>}</span>
                <span className="sym">${sym(c.token)}</span>
                <span className="x">▲{xs(c.xAfterSell)} <small>after you sold</small></span>
                <span className="left">{money(c.left)} <small>left on the table</small></span>
                <span className="mcaps">{c.mcapEntry ? mc(c.mcapEntry) : "—"} → {c.key.mcapSell ? mc(c.key.mcapSell) : "—"} → {c.key.mcapPeak ? mc(c.key.mcapPeak) : "—"}</span>
              </button>
            );
          })}
        </div>
        <div className="actions pick-go">
          <button className="btn primary" disabled={!sel || !!busy} onClick={() => onMake(sel)}><span className="t">{busy ?? `Make the film · $${sym(sel)}`}</span><small>20 s · 9:16 and 16:9 · card for X and Stories</small></button>
        </div>
      </div>
    </section>
  );
};

// ------------------------------------------------------------------ landing

/** The hero: the sample's first replay, looping live on a canvas (the real film, not a recording). */
const HeroFilm = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0, live = true;
    (async () => {
      const [f, valley] = await Promise.all([fetch(asset("hero.json")).then((r) => r.json()) as Promise<FSnap>, loadImg(asset("valley.jpg")), fontsReady()]);
      if (!live) return;
      const logos = await loadLogos(f).then(loadFx);
      if (!live || !ref.current) return;
      const A: Assets = { valley, logos };
      const hero = [...f.coins].filter((c) => f.charts.some((ch) => ch.token === c.token)).sort((a, b) => (b.xFromEntry ?? b.xAfterSell) - (a.xFromEntry ?? a.xAfterSell))[0];
      const scenes = buildFilm(f, hero?.token); const st = starts(scenes);
      const g = ref.current!.getContext("2d", { alpha: false })!;
      const t0 = performance.now() / 1000;
      const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const frame = () => {
        if (!live || !ref.current) return;
        raf = requestAnimationFrame(frame);
        const [W, H] = fit(ref.current);
        const T = reduce ? 7.6 : ((performance.now() / 1000 - t0) % FILM_SEC);
        renderFrame(g, layout(W, H), A, f, scenes, filmView(st, T), T);
      };
      frame();
    })();
    return () => { live = false; cancelAnimationFrame(raf); };
  }, []);
  return <canvas ref={ref} className="hero-canvas" aria-label="A sample Montra Fumbles film" />;
};

/** The word in the headline flips like a departures board: DEPARTED → MOONED → RAN 12.4× … */
const WORDS = ["departed", "mooned", "ran 12.4×", "hit ATH", "took off"];
const FlipWord = () => {
  const [i, setI] = useState(0);
  useEffect(() => { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; const id = setInterval(() => setI((x) => (x + 1) % WORDS.length), 2800); return () => clearInterval(id); }, []);
  return <span className="hl-flap"><Flap text={WORDS[i].padEnd(9, " ")} tone="y" size="l" /></span>;
};

const Kpis = () => {
  const [k, setK] = useState<{ n: number; left: number; top: number } | null>(null);
  useEffect(() => { boardGet("left", 100).then((r) => r && setK({ n: r.length, left: r.reduce((a, x) => a + x.left, 0), top: Math.max(0, ...r.map((x) => x.topX)) })); }, []);
  if (!k) return null;
  return (
    <div className="kpis" aria-label="Board so far">
      <div><b><Slot value={k.n} /></b><span>wallets on the board</span></div>
      <div><b><Slot value={k.left} prefix="$" /></b><span>left on the table</span></div>
      <div><b className="r"><Slot value={k.top} decimals={1} suffix="×" /></b><span>biggest run after a sell</span></div>
    </div>
  );
};

const Landing = ({ onGo, error }: { onGo: (w: string) => void; error?: string }) => {
  const [w, setW] = useState(() => new URLSearchParams(location.search).get("w") ?? "");
  const valid = isAddress(w.trim());
  return (
    <>
      <section className="hero2">
        <div className="wrap">
          <p className="kick y rise" style={{ animationDelay: "60ms" }}>Departures · Montra · 2026</p>
          <h1 className="hl rise" style={{ animationDelay: "120ms" }}>Your bag <FlipWord /><br />without you.</h1>
          <p className="lede rise" style={{ animationDelay: "220ms" }}>Paste a wallet. We pull every Montra coin you sold too early: where you got in, where you got off, and how high it flew without you. Then you get the 30-second film and the WANTED poster. Read-only. No wallet connection, no signature.</p>
          <form className="checkin rise" style={{ animationDelay: "300ms" }} onSubmit={(e) => { e.preventDefault(); if (valid) onGo(w.trim()); }}>
            <label className="sr" htmlFor="w">Wallet address</label>
            <span className="gate-tag" aria-hidden>GATE 0X</span>
            <input id="w" value={w} onChange={(e) => setW(e.target.value)} placeholder="Paste a wallet address (0x…)" spellCheck={false} autoComplete="off" aria-invalid={!!w && !valid} />
            <button className="shimmer" disabled={!valid}><span>Check in</span></button>
          </form>
          {w && !valid ? <p className="msg warn">That isn't a wallet address: it starts with 0x and has 40 more characters.</p> : null}
          {error ? <p className="msg warn" role="alert">{error}</p> : null}
          <div className="samples rise" style={{ animationDelay: "380ms" }}><span>Or board as</span>{SAMPLES.map((s) => <button type="button" key={s.wallet} onClick={() => { setW(s.wallet); onGo(s.wallet); }}>{s.label}</button>)}</div>
          <Kpis />
        </div>
      </section>
      <section className="gate">
        <div className="wrap gate-grid">
          <div className="monitor">
            <div className="mon-bar"><span className="live">● Now showing</span><span>Gate 01 · sample film · 0:30</span></div>
            <div className="mon-screen"><HeroFilm /></div>
          </div>
          <ol className="steps">
            <li><b>01</b><div><h3>Check in</h3><p>Paste any public wallet. We read Montra's public API, nothing else.</p></div></li>
            <li><b>02</b><div><h3>Security</h3><p>Every 2026 sell is checked against the coin's real candles: your entry, your exit, the top it made after.</p></div></li>
            <li><b>03</b><div><h3>Departure</h3><p>Pick the coin. Watch it leave without you in a 30-second film, then save it and the WANTED poster.</p></div></li>
          </ol>
        </div>
      </section>
      <div className="wrap"><Board onPick={(x) => { setW(x); onGo(x); }} /></div>
      <div className="wrap"><TipJar /></div>
    </>
  );
};

/** Loading: the departures board checking you in. */
const Loader = ({ label, pct }: { label: string; pct: number }) => (
  <div className="loader2" aria-live="polite">
    <p className="kick y">Checking in</p>
    <Flap text={pct < 0.35 ? "READING TRADES" : pct < 0.85 ? "PULLING CANDLES" : "CUTTING FILM"} tone="y" />
    <div className="lbar"><div style={{ width: `${pct * 100}%` }} /></div>
    <p className="l-label">{label}</p>
  </div>
);

// ------------------------------------------------------------------ app

let valleyP: Promise<HTMLImageElement | null> | null = null;

const App = () => {
  const [phase, setPhase] = useState<Phase>({ kind: "landing" });
  const root = useRef<HTMLDivElement>(null);
  const make = useCallback(async (b0: Base, token: string | null) => {
    const b: Base = { f: b0.f, A: b0.A, speaker: b0.speaker }; // only the data, never the picker's own phase fields
    setPhase({ kind: "pick", ...b, busy: "Cutting your film…" });
    try {
      if (token && !b.f.charts.some((c) => c.token === token)) b.f.charts = [...b.f.charts, ...(await loadCharts(b.f, [token]))];
      if (!token && !b.f.charts.length) b.f.charts = await loadCharts(b.f);
      const scenes = buildFilm(b.f, token);
      const mix = await filmMix(scenes, musicCues(scenes, b.f, token));
      const l: Loaded = { ...b, scenes, mix, token };
      (window as any).__f = l.f;
      resetJobs(); jobs.l = l;
      if (!touch() && (navigator.hardwareConcurrency ?? 4) >= 4) setTimeout(() => queue(deviceAspect()), 1500);
      enterFullscreen();
      setPhase({ kind: "film", ...l });
    } catch (e) { exitFullscreen(); setPhase({ kind: "error", message: (e as Error).message }); }
  }, []);
  const go = useCallback(async (w: string) => {
    const speaker = new Speaker(); // inside the tap, so phones allow sound
    enterFullscreen();
    history.replaceState(null, "", `?w=${w.toLowerCase()}`);
    valleyP ??= loadImg(asset("valley.jpg"));
    const work = (async () => {
      const [f] = await Promise.all([
        buildFumbles(w, { progress: (label, k) => setPhase((p) => (p.kind === "loading" ? { ...p, label, pct: Math.max(p.pct, Math.min(0.9, k)) } : p)) }),
        fontsReady(),
      ]);
      if (f.error) throw new Error(f.message);
      if (f.empty) throw new Error(`No Montra trades found for ${f.display} in 2026. If you traded from another wallet, try that one.`);
      setPhase((p) => (p.kind === "loading" ? { ...p, label: "Pulling the candles", pct: 0.92 } : p));
      // the biggest fumble's chart comes now, so the picker can go straight to the film
      const [charts, logos, valley] = await Promise.all([loadCharts(f), loadLogos(f).then(loadFx), valleyP!]);
      f.charts = charts;
      return { f, A: { valley, logos } as Assets, speaker } as Base;
    })();
    await boarding(w);
    setPhase({ kind: "loading", label: "Opening the books", pct: 0.05 });
    try {
      const b = await work;
      (window as any).__f = b.f;
      if (b.f.coins.length > 1) { exitFullscreen(); scrollTo(0, 0); setPhase({ kind: "pick", ...b }); }
      else await make(b, b.f.coins[0]?.token ?? null);
    } catch (e) {
      exitFullscreen();
      setPhase({ kind: "error", message: (e as Error).message });
    }
  }, [make]);
  const toDone = useCallback(() => { exitFullscreen(); scrollTo(0, 0); setPhase((p) => ("f" in p ? { ...(p as any), kind: "done" } : p)); }, []);
  const reset = () => { resetJobs(); history.replaceState(null, "", location.pathname); setPhase({ kind: "landing" }); scrollTo(0, 0); };
  useEffect(() => { const w = new URLSearchParams(location.search).get("w"); if (w && isAddress(w) && new URLSearchParams(location.search).has("go")) go(w); }, [go]);
  const header = (
    <header className="top2">
      <Ticker />
      <div className="wrap nav2">
        <a className="brand2" href={location.pathname} aria-label="Montra Fumbles home"><svg viewBox="0 0 450 342" width="26" aria-hidden><path d={MARK} fill="currentColor" /></svg><span>MONTRA <em>FUMBLES</em></span></a>
        <nav><a href="#board">Board</a><a href="#tip" className="tipl">Tip the dev</a><a className="out" href="https://montramarkets.xyz" target="_blank" rel="noopener">montramarkets.xyz</a></nav>
      </div>
    </header>
  );
  return (
    <div ref={root} className={`app ${phase.kind}`}>
      {phase.kind === "landing" || phase.kind === "error" ? <>{header}<Landing onGo={go} error={phase.kind === "error" ? phase.message : undefined} /></> : null}
      {phase.kind === "loading" ? <Loader label={phase.label} pct={phase.pct} /> : null}
      {phase.kind === "pick" ? <>{header}<Picker b={phase} busy={phase.busy} onMake={(tk) => make(phase, tk)} /></> : null}
      {phase.kind === "film" ? <Theater l={phase} onDone={toDone} /> : null}
      {phase.kind === "done" ? <>{header}<Done l={phase} onFilm={() => { enterFullscreen(); setPhase({ ...phase, kind: "film" }); }} onReset={reset} onPick={(w) => { resetJobs(); go(w); }} onCoin={() => { resetJobs(); scrollTo(0, 0); setPhase({ kind: "pick", f: phase.f, A: phase.A, speaker: phase.speaker }); }} /></> : null}
      <footer className="foot2"><div className="wrap"><p>Read-only from Montra's public API. Nothing is signed. Checked wallets appear on the public board. Not financial advice.</p><p><a href="https://montramarkets.xyz" target="_blank" rel="noopener">montramarkets.xyz</a> · <a href="https://x.com/MontraXYZ" target="_blank" rel="noopener">@MontraXYZ</a></p><p className="credits">Photos: "McDonald's McDouble burger" (CC BY-SA 3.0), "PlayStation 5 and DualSense" (CC BY-SA 4.0), "Lamborghini Huracán LP 610-4" (CC BY-SA 4.0), "Cup of Coffee with foam" (CC BY-SA 3.0), "A roll of white embossed toilet paper" (CC BY-SA 3.0), via <a href="https://commons.wikimedia.org" target="_blank" rel="noopener">Wikimedia Commons</a>. Meme templates belong to their creators.</p></div></footer>
    </div>
  );
};

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
