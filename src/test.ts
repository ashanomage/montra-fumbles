// Dev stills: test.html?s=trader&w=1080&h=1920&t=2.2 (every scene at local time t) · &scene=replay1&ts=0.5,1,2,3,4 (one
// scene at several times) · &wallet=0x… (live) · &export=9:16 (full export, window.__blob)
import type { Assets } from "./draw";
import { buildFumbles, loadCharts } from "./data";
import { layout, renderFrame } from "./film";
import { CLIP_NAMES, MEMES, REAL, buildFilm, musicCues } from "./mog";
import { filmMix } from "./audio";
import { exportVideo } from "./exporter";

const q = new URLSearchParams(location.search);
const loadImg = (src: string) => new Promise<HTMLImageElement | null>((res) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
(async () => {
  await Promise.all(['"Instrument Serif"', '"Instrument Serif Italic"', '"JetBrains Mono"', '"Inter"'].map((f) => document.fonts.load(`40px ${f}`)));
  let f: any;
  if (q.get("wallet")) { f = await buildFumbles(q.get("wallet")!); f.charts = await loadCharts(f); }
  else f = await (await fetch(`assets/samples/${q.get("s") ?? "trader"}.json`)).json();
  (window as any).__f = f;
  const logos = new Map();
  await Promise.all(Object.entries(f.tokens ?? {}).map(async ([a, t]: [string, any]) => logos.set(a, t.logo ? await loadImg(t.logo) : null)));
  await Promise.all([...MEMES.map((m) => [`meme:${m}`, `assets/memes/${m}.webp`]), ...CLIP_NAMES.map((m) => [`clip:${m}`, `assets/clips/${m}.webp`]), ...REAL.map((m) => [`real:${m}`, `assets/real/${m}.webp`]), ["fx:trophy", "assets/trophy.webp"]].map(async ([k, p]) => logos.set(k, await loadImg(p))));
  const A: Assets = { valley: await loadImg("assets/valley.jpg"), logos };
  const coin = q.get("coin"); const token = coin ? Object.keys(f.tokens).find((a) => f.tokens[a].symbol === coin) ?? null : null;
  if (token && !f.charts.some((c: any) => c.token === token)) f.charts.push(...(await loadCharts(f, [token])));
  const scenes = buildFilm(f, token);
  if (q.get("export")) {
    const mix = await filmMix(scenes, musicCues(scenes, f, token));
    const t0 = performance.now();
    (window as any).__blob = await exportVideo(f, A, q.get("export") as any, mix, (p) => { (window as any).__pct = p.pct; }, new AbortController().signal, token);
    (window as any).__sec = (performance.now() - t0) / 1000;
    return;
  }
  const W = +(q.get("w") ?? 1080), H = +(q.get("h") ?? 1920);
  const L = layout(W, H);
  const one = q.get("scene");
  const shots: [number, number][] = one ? (q.get("ts") ?? "1,2,3,4,5").split(",").map((x) => [scenes.findIndex((s) => s.id === one), +x]) : scenes.map((s, i) => [i, +(q.get("t") ?? s.dur - 0.3)]);
  for (const [i, t] of shots) {
    const c = document.createElement("canvas"); c.width = W; c.height = H; c.title = `${scenes[i].id}@${t}`;
    c.style.width = `${W > H ? 480 : 270}px`; c.style.margin = "4px";
    renderFrame(c.getContext("2d")!, L, A, f, scenes, { i, t }, t);
    document.body.appendChild(c);
  }
  (window as any).__done = true;
})().catch((e) => { console.error(e); (window as any).__err = String(e); (window as any).__done = true; });
