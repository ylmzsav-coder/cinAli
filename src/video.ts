/**
 * Akış için kısa video: süre ve boyut sınırı, cihazda uygunsuz içerik denetimi, kapak resmi.
 *
 * Denetim, resim denetimiyle aynı modelle (photocheck) videodan eşit aralıklarla alınan karelerde yapılır;
 * tek bir uygunsuz kare bile videoyu reddeder. Video denetim için hiçbir yere gönderilmez.
 * Sunucu yokken videolar cihazda (IndexedDB) saklanır; localStorage videoya yetmez.
 */
/** Ücretsiz sunucu payında kalmak için kısa ve küçük: en çok 15 sn, 10 MB; oyuncu başına günde 1 video. */
export const VIDEO_MAX_SEC = 15;
export const VIDEO_MAX_BYTES = 10 * 1024 * 1024;
export const VIDEO_PER_DAY = 1;
/** Seçilebilecek en büyük özgün dosya (küçültmeden önce). */
export const VIDEO_INPUT_MAX_BYTES = 300 * 1024 * 1024;
/** Küçültme: uzun kenar en çok 854 px (480p), yaklaşık 1 Mbit/sn → 15 sn ≈ 2 MB. */
export const SHRINK_LONG_SIDE = 854;
const SHRINK_VIDEO_BPS = 900_000, SHRINK_AUDIO_BPS = 64_000;
/** Bundan küçük ve zaten 480p olan video olduğu gibi kalır. */
const SHRINK_SKIP_BYTES = 3 * 1024 * 1024;
export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

export interface VideoDraft {
  file: Blob;
  type: string;
  poster: string;
  duration: number;
}

export type VideoPhase = "shrink" | "check";
export type VideoCheck = { ok: true; draft: VideoDraft } | { ok: false; reason: "type" | "big" | "long" | "bad" | "error" };

/** Kaç kare denetlenir: yaklaşık her 1,5 saniyede bir, en az 3, en çok 20. */
export function sampleTimes(duration: number): number[] {
  const n = Math.min(20, Math.max(3, Math.ceil(duration / 1.5)));
  return Array.from({ length: n }, (_, i) => ((i + 0.5) * duration) / n);
}

function frame(v: HTMLVideoElement, maxW: number): HTMLCanvasElement {
  const k = Math.min(1, maxW / (v.videoWidth || maxW));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round((v.videoWidth || maxW) * k));
  c.height = Math.max(1, Math.round((v.videoHeight || maxW) * k));
  c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
  return c;
}

function seek(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((ok, bad) => {
    const done = () => { clear(); ok(); };
    const fail = () => { clear(); bad(new Error("seek")); };
    const timer = setTimeout(fail, 8000);
    const clear = () => { clearTimeout(timer); v.removeEventListener("seeked", done); v.removeEventListener("error", fail); };
    v.addEventListener("seeked", done);
    v.addEventListener("error", fail);
    v.currentTime = t;
  });
}

/** Bazı WebM kayıtlarında süre yazılı değildir (Infinity): sona atlayınca tarayıcı gerçek süreyi bulur. */
async function realDuration(v: HTMLVideoElement): Promise<number> {
  if (Number.isFinite(v.duration)) return v.duration;
  await new Promise<void>((ok) => {
    const done = () => { clearTimeout(timer); v.removeEventListener("durationchange", check); ok(); };
    const check = () => { if (Number.isFinite(v.duration)) done(); };
    const timer = setTimeout(done, 5000);
    v.addEventListener("durationchange", check);
    v.currentTime = 1e7;
  });
  return v.duration;
}

/** Küçültülmüş boyut: uzun kenar en çok 854 px, kenarlar çift sayı. */
export function shrinkSize(w: number, h: number): { w: number; h: number } {
  const k = Math.min(1, SHRINK_LONG_SIDE / Math.max(w, h, 1));
  const even = (x: number) => Math.max(2, Math.round((x * k) / 2) * 2);
  return { w: even(w), h: even(h) };
}

function recorderType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const t of ["video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return null;
}

/**
 * Videoyu telefonda küçültür (480p, ~1 Mbit/sn, ses korunur): video sessizce baştan sona oynatılıp
 * kareleri küçük bir tuvale çizilir ve yeniden kaydedilir; süre videonun kendi süresi kadardır.
 * Tarayıcı desteklemezse null (özgün dosya kullanılır).
 */
async function shrinkVideo(url: string, duration: number, onProgress?: (pct: number) => void): Promise<Blob | null> {
  const mime = recorderType();
  const canvasStream = typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
  if (!mime || !canvasStream) return null;
  const v = document.createElement("video");
  v.playsInline = true; v.preload = "auto"; v.src = url;
  await new Promise<void>((ok, bad) => { v.onloadeddata = () => ok(); v.onerror = () => bad(new Error("load")); });
  const { w, h } = shrinkSize(v.videoWidth, v.videoHeight);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d")!;
  x.drawImage(v, 0, 0, w, h);
  const stream = c.captureStream(30);
  // Ses: videonun sesi hoparlöre değil, yalnızca kayda gider
  let actx: AudioContext | null = null;
  try {
    actx = new AudioContext();
    const dest = actx.createMediaStreamDestination();
    actx.createMediaElementSource(v).connect(dest);
    await actx.resume().catch(() => {});
    for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
  } catch { v.muted = true; }
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: SHRINK_VIDEO_BPS, audioBitsPerSecond: SHRINK_AUDIO_BPS });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
  const stopped = new Promise<void>((ok) => { rec.onstop = () => ok(); });
  let live = true;
  const rvfc = (v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback?.bind(v);
  const draw = () => {
    if (!live) return;
    x.drawImage(v, 0, 0, w, h);
    onProgress?.(Math.min(99, Math.round((v.currentTime / Math.max(0.1, duration)) * 100)));
    if (rvfc) rvfc(draw); else requestAnimationFrame(draw);
  };
  try {
    rec.start(500);
    try { await v.play(); } catch { v.muted = true; await v.play(); }
    draw();
    await new Promise<void>((ok) => {
      const timer = setTimeout(ok, duration * 1000 + 8000);
      v.onended = () => { clearTimeout(timer); ok(); };
      v.onerror = () => { clearTimeout(timer); ok(); };
    });
  } finally {
    live = false;
    if (rec.state !== "inactive") rec.stop();
    await stopped;
    stream.getTracks().forEach((tr) => tr.stop());
    v.pause(); v.removeAttribute("src"); v.load();
    void actx?.close().catch(() => {});
  }
  onProgress?.(100);
  const out = new Blob(parts, { type: mime.split(";")[0] });
  return out.size > 0 ? out : null;
}

/**
 * Seçilen videoyu hazırlar: tür, süre (15 sn), küçültme (480p) ve uygunsuz içerik (kare kare).
 * Küçültülmüş video en çok 10 MB olmalıdır. onProgress(aşama, yüzde).
 */
export async function inspectVideo(file: File, onProgress?: (phase: VideoPhase, pct: number) => void): Promise<VideoCheck> {
  const type = file.type || "video/mp4";
  if (!VIDEO_TYPES.includes(type)) return { ok: false, reason: "type" };
  if (file.size > VIDEO_INPUT_MAX_BYTES) return { ok: false, reason: "big" };
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true; v.playsInline = true; v.preload = "auto"; v.crossOrigin = "anonymous";
  try {
    await new Promise<void>((ok, bad) => {
      v.onloadeddata = () => ok();
      v.onerror = () => bad(new Error("load"));
      v.src = url;
    });
    const duration = await realDuration(v);
    if (!Number.isFinite(duration) || duration <= 0) return { ok: false, reason: "error" };
    if (duration > VIDEO_MAX_SEC + 0.5) return { ok: false, reason: "long" };
    // Önce küçült (seçimden hemen sonra: sesli oynatmaya izin varken), sonra denetle
    let out: Blob = file, outType = type;
    const big = Math.max(v.videoWidth, v.videoHeight) > SHRINK_LONG_SIDE;
    if (file.size > SHRINK_SKIP_BYTES || big) {
      onProgress?.("shrink", 0);
      const small = await shrinkVideo(url, duration, (p) => onProgress?.("shrink", p)).catch(() => null);
      if (small && small.size < file.size) { out = small; outType = small.type; }
    }
    if (out.size > VIDEO_MAX_BYTES) return { ok: false, reason: "big" };
    const { isInappropriate } = await import("./photocheck");
    const times = sampleTimes(duration);
    let poster = "";
    for (let i = 0; i < times.length; i++) {
      onProgress?.("check", Math.round((i / times.length) * 100));
      await seek(v, times[i]);
      if (await isInappropriate(frame(v, 320))) return { ok: false, reason: "bad" };
      if (!poster) poster = frame(v, 480).toDataURL("image/jpeg", 0.7);
    }
    onProgress?.("check", 100);
    return { ok: true, draft: { file: out, type: outType, poster, duration: Math.round(duration * 10) / 10 } };
  } catch {
    return { ok: false, reason: "error" };
  } finally {
    v.removeAttribute("src"); v.load();
    URL.revokeObjectURL(url);
  }
}

/** "0:27" biçiminde süre. */
export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// ---- Cihazdaki videolar (IndexedDB) ----
const DB = "wordokey-feed-media", STORE = "videos";
function open(): Promise<IDBDatabase> {
  return new Promise((ok, bad) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => bad(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, bad) => {
      const t = db.transaction(STORE, mode);
      const r = fn(t.objectStore(STORE));
      t.oncomplete = () => ok(r.result);
      t.onerror = () => bad(t.error);
      t.onabort = () => bad(t.error);
    });
  } finally {
    db.close();
  }
}
export const putLocalVideo = (id: string, blob: Blob) => tx("readwrite", (s) => s.put(blob, id)).then(() => undefined);
export const getLocalVideo = (id: string) => tx<Blob | undefined>("readonly", (s) => s.get(id) as IDBRequest<Blob | undefined>).catch(() => undefined);
export const deleteLocalVideo = (id: string) => tx("readwrite", (s) => s.delete(id)).then(() => undefined, () => undefined);
/** Akıştan düşen (silinen ya da eskiyen) paylaşımların videoları silinir. */
export async function pruneLocalVideos(keep: Set<string>) {
  try {
    const keys = (await tx<IDBValidKey[]>("readonly", (s) => s.getAllKeys())) as string[];
    for (const k of keys) if (!keep.has(k)) await deleteLocalVideo(k);
  } catch { /* IndexedDB yok */ }
}
