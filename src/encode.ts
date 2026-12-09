// Montra Fumbles · the export: redraws the film frame by frame with the same code the viewer watched, encodes with the
// device's hardware encoder and muxes the soundtrack (AAC, or a WASM AAC encoder where the browser has none).
import * as mb from "mediabunny";
import { registerAacEncoder } from "@mediabunny/aac-encoder";
import type { Assets, G } from "./draw";
import type { FSnap } from "./data";
import { FILM_SEC, FPS, filmView, layout, renderFrame, starts } from "./film";
import { buildFilm } from "./mog";

export type EncodeIn = { f: FSnap; A: Assets; W: number; H: number; left: Float32Array; right: Float32Array; rate: number; token?: string | null };
export type Progress = { pct: number; eta: number | null };
const yieldNow = () => new Promise<void>((r) => { if (typeof MessageChannel !== "undefined") { const ch = new MessageChannel(); ch.port1.onmessage = () => r(); ch.port2.postMessage(0); } else setTimeout(r, 0); });

export async function encodeFilm(job: EncodeIn, onProgress: (p: Progress) => void, aborted: () => boolean): Promise<ArrayBuffer> {
  const { W, H } = job;
  const canvas: OffscreenCanvas | HTMLCanvasElement = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(W, H) : Object.assign(document.createElement("canvas"), { width: W, height: H });
  const g = canvas.getContext("2d", { alpha: false }) as G;
  const bitrate = 8_000_000;
  if (!(await mb.canEncodeVideo("avc", { width: W, height: H, bitrate }))) throw new Error("This browser can't make MP4 video. Try Chrome, Edge or Safari 17+.");
  const out = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: "in-memory" }), target: new mb.BufferTarget() });
  const video = new mb.CanvasSource(canvas as any, { codec: "avc", bitrate, latencyMode: "quality", keyFrameInterval: 2 } as mb.VideoEncodingConfig);
  out.addVideoTrack(video, { frameRate: FPS });
  const aacCfg = { numberOfChannels: 2, sampleRate: job.rate, bitrate: 192000 };
  let acodec: "aac" | "opus" = "aac";
  if (!(await mb.canEncodeAudio("aac", aacCfg).catch(() => false))) { registerAacEncoder(); if (!(await mb.canEncodeAudio("aac", aacCfg).catch(() => false))) acodec = "opus"; }
  const audio = new mb.AudioSampleSource({ codec: acodec, bitrate: 192000 });
  out.addAudioTrack(audio);
  await out.start();
  const n = job.left.length;
  for (let s = 0; s < n; s += job.rate) {
    const len = Math.min(job.rate, n - s);
    const data = new Float32Array(len * 2); data.set(job.left.subarray(s, s + len), 0); data.set(job.right.subarray(s, s + len), len);
    const sample = new mb.AudioSample({ data, format: "f32-planar", numberOfChannels: 2, sampleRate: job.rate, timestamp: s / job.rate });
    await audio.add(sample); sample.close();
  }
  audio.close();
  const scenes = buildFilm(job.f, job.token); const st = starts(scenes); const L = layout(W, H);
  const total = FILM_SEC * FPS; const pts: [number, number][] = [];
  for (let fr = 0; fr < total; fr++) {
    if (aborted()) throw new DOMException("cancelled", "AbortError");
    const T = fr / FPS;
    renderFrame(g, L, job.A, job.f, scenes, filmView(st, T), T);
    await video.add(T, 1 / FPS);
    if (fr % 10 === 9) {
      const pct = (fr + 1) / total, now = performance.now() / 1000;
      pts.push([now, pct]); while (pts.length > 2 && now - pts[0][0] > 5) pts.shift();
      const rate = pts.length > 1 ? (pct - pts[0][1]) / Math.max(0.25, now - pts[0][0]) : 0;
      onProgress({ pct: pct * 0.98, eta: rate > 0 ? (1 - pct) / rate + 0.6 : null });
      await yieldNow();
    }
  }
  video.close(); await out.finalize(); onProgress({ pct: 1, eta: 0 });
  return (out.target as mb.BufferTarget).buffer as ArrayBuffer;
}
