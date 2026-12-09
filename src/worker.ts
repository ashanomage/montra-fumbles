// Montra Fumbles · export worker: draws and encodes off the main thread (keeps going in a background tab).
import type { Assets } from "./draw";
import { encodeFilm } from "./encode";

let cancelled = false;
self.onmessage = async (e: MessageEvent) => {
  if (e.data === "cancel") { cancelled = true; return; }
  const m = e.data;
  try {
    const fs = (self as any).fonts as FontFaceSet | undefined;
    if (!fs || typeof OffscreenCanvas === "undefined" || !new OffscreenCanvas(2, 2).getContext("2d")) { postMessage({ type: "unsupported" }); return; }
    for (const [fam, buf] of m.fonts) { const f = new FontFace(fam, buf); await f.load(); fs.add(f); }
    const A: Assets = { valley: m.valley, logos: new Map(m.logos) };
    const buf = await encodeFilm({ f: m.f, A, W: m.W, H: m.H, left: m.left, right: m.right, rate: m.rate, token: m.token }, (p) => postMessage({ type: "progress", ...p }), () => cancelled);
    postMessage({ type: "done", buf }, { transfer: [buf] });
  } catch (err) {
    postMessage({ type: (err as Error).name === "AbortError" ? "cancelled" : "error", message: (err as Error).message });
  }
};
