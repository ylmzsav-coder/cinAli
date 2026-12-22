/**
 * Akış için kısa video: süre ve boyut sınırı, cihazda uygunsuz içerik denetimi, kapak resmi.
 *
 * Denetim, resim denetimiyle aynı modelle (photocheck) videodan eşit aralıklarla alınan karelerde yapılır;
 * tek bir uygunsuz kare bile videoyu reddeder. Video denetim için hiçbir yere gönderilmez.
 * Sunucu yokken videolar cihazda (IndexedDB) saklanır; localStorage videoya yetmez.
 */
/** Ücretsiz sunucu payında kalmak için kısa ve küçük: en çok 15 sn, 5 MB; oyuncu başına günde 1 video (kotayı korumak için 10 → 5 MB, kullanıcının isteği). */
export const VIDEO_MAX_SEC = 15;
export const VIDEO_MAX_BYTES = 5 * 1024 * 1024;
export const VIDEO_PER_DAY = 1;
/** Seçilebilecek en büyük özgün dosya (küçültmeden önce). */
export const VIDEO_INPUT_MAX_BYTES = 300 * 1024 * 1024;
/** Küçültme: uzun kenar en çok 640 px (360p), yaklaşık 0,55 Mbit/sn → 15 sn ≈ 1 MB (kotayı korumak için 480p → 360p). */
export const SHRINK_LONG_SIDE = 640;
/** Kırpılmak üzere seçilebilecek en uzun video. */
export const VIDEO_INPUT_MAX_SEC = 10 * 60;
const SHRINK_VIDEO_BPS = 500_000, SHRINK_AUDIO_BPS = 48_000;
/** Bundan küçük ve zaten 360p olan video olduğu gibi kalır. */
const SHRINK_SKIP_BYTES = 1.5 * 1024 * 1024;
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

/** Küçültülmüş boyut: uzun kenar en çok 640 px, kenarlar çift sayı. */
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
 * Videoyu telefonda küçültür (360p, ~0,55 Mbit/sn, ses korunur): video sessizce baştan sona oynatılıp
 * kareleri küçük bir tuvale çizilir ve yeniden kaydedilir; süre videonun kendi süresi kadardır.
 * Tarayıcı desteklemezse null (özgün dosya kullanılır).
 */
async function shrinkVideo(url: string, start: number, end: number, onProgress?: (pct: number) => void): Promise<Blob | null> {
  const mime = recorderType();
  const canvasStream = typeof HTMLCanvasElement !== "undefined" && "captureStream" in HTMLCanvasElement.prototype;
  if (!mime || !canvasStream) return null;
  const v = document.createElement("video");
  v.playsInline = true; v.preload = "auto"; v.src = url;
  await new Promise<void>((ok, bad) => { v.onloadeddata = () => ok(); v.onerror = () => bad(new Error("load")); });
  if (start > 0) await seek(v, start);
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
  let finish = () => {};
  const rvfc = (v as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback?.bind(v);
  const draw = () => {
    if (!live) return;
    x.drawImage(v, 0, 0, w, h);
    onProgress?.(Math.min(99, Math.max(0, Math.round(((v.currentTime - start) / Math.max(0.1, end - start)) * 100))));
    if (v.currentTime >= end) { finish(); return; }
    if (rvfc) rvfc(draw); else requestAnimationFrame(draw);
  };
  try {
    rec.start(500);
    try { await v.play(); } catch { v.muted = true; await v.play(); }
    // Seçilen bölümün sonunda (ya da video bitince) kayıt durur
    await new Promise<void>((ok) => {
      const timer = setTimeout(() => finish(), (end - start) * 1000 + 8000);
      finish = () => { clearTimeout(timer); v.pause(); ok(); };
      v.onended = () => finish();
      v.onerror = () => finish();
      v.ontimeupdate = () => { if (v.currentTime >= end) finish(); };
      draw();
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

/** Seçilen dosyanın türü, boyutu ve süresi (kırpma gerekip gerekmediğini anlamak için). */
export async function probeVideo(file: File): Promise<{ ok: true; duration: number } | { ok: false; reason: "type" | "big" | "long" | "error" }> {
  const type = file.type || "video/mp4";
  if (!VIDEO_TYPES.includes(type)) return { ok: false, reason: "type" };
  if (file.size > VIDEO_INPUT_MAX_BYTES) return { ok: false, reason: "big" };
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true; v.preload = "metadata";
  try {
    await new Promise<void>((ok, bad) => { v.onloadedmetadata = () => ok(); v.onerror = () => bad(new Error("load")); v.src = url; });
    const duration = await realDuration(v);
    if (!Number.isFinite(duration) || duration <= 0) return { ok: false, reason: "error" };
    if (duration > VIDEO_INPUT_MAX_SEC) return { ok: false, reason: "long" };
    return { ok: true, duration };
  } catch {
    return { ok: false, reason: "error" };
  } finally {
    v.removeAttribute("src"); v.load();
    URL.revokeObjectURL(url);
  }
}

/** Kırpma: başlangıç, videonun içinde kalacak ve bölüm en çok 15 sn olacak şekilde. */
export function trimRange(duration: number, start: number): { start: number; end: number } {
  const len = Math.min(VIDEO_MAX_SEC, duration);
  const s = Math.min(Math.max(0, start), Math.max(0, duration - len));
  return { start: Math.round(s * 10) / 10, end: Math.round((s + len) * 10) / 10 };
}

/**
 * Seçilen videoyu hazırlar: tür, süre (15 sn; uzun video için kırpılan bölüm), küçültme (360p) ve
 * uygunsuz içerik (kare kare). Küçültülmüş video en çok 5 MB olmalıdır. onProgress(aşama, yüzde).
 */
export async function inspectVideo(file: File, onProgress?: (phase: VideoPhase, pct: number) => void, range?: { start: number; end: number }): Promise<VideoCheck> {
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
    const full = await realDuration(v);
    if (!Number.isFinite(full) || full <= 0) return { ok: false, reason: "error" };
    const start = range ? Math.max(0, range.start) : 0, end = range ? Math.min(full, range.end) : full;
    const duration = end - start;
    if (duration <= 0) return { ok: false, reason: "error" };
    if (duration > VIDEO_MAX_SEC + 0.5) return { ok: false, reason: "long" };
    const trimmed = start > 0.05 || end < full - 0.05;
    // Önce küçült (seçimden hemen sonra: sesli oynatmaya izin varken), sonra denetle.
    // Kırpılan video mutlaka yeniden kaydedilir (yalnızca seçilen bölüm).
    let out: Blob = file, outType = type;
    const big = Math.max(v.videoWidth, v.videoHeight) > SHRINK_LONG_SIDE;
    if (trimmed || file.size > SHRINK_SKIP_BYTES || big) {
      onProgress?.("shrink", 0);
      const small = await shrinkVideo(url, start, end, (p) => onProgress?.("shrink", p)).catch(() => null);
      if (small && (trimmed || small.size < file.size)) { out = small; outType = small.type; }
      else if (trimmed) return { ok: false, reason: "error" };
    }
    if (out.size > VIDEO_MAX_BYTES) return { ok: false, reason: "big" };
    const { isInappropriate } = await import("./photocheck");
    const times = sampleTimes(duration).map((x) => x + start);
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
