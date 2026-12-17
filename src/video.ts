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
export const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

export interface VideoDraft {
  file: Blob;
  type: string;
  poster: string;
  duration: number;
}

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

/**
 * Seçilen videoyu denetler: tür, boyut (20 MB), süre (30 sn) ve uygunsuz içerik (kare kare).
 * onProgress(i, n): denetlenen kare sayısı.
 */
export async function inspectVideo(file: File, onProgress?: (i: number, n: number) => void): Promise<VideoCheck> {
  const type = file.type || "video/mp4";
  if (!VIDEO_TYPES.includes(type)) return { ok: false, reason: "type" };
  if (file.size > VIDEO_MAX_BYTES) return { ok: false, reason: "big" };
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
    const { isInappropriate } = await import("./photocheck");
    const times = sampleTimes(duration);
    let poster = "";
    for (let i = 0; i < times.length; i++) {
      onProgress?.(i, times.length);
      await seek(v, times[i]);
      if (await isInappropriate(frame(v, 320))) return { ok: false, reason: "bad" };
      if (!poster) poster = frame(v, 480).toDataURL("image/jpeg", 0.7);
    }
    onProgress?.(times.length, times.length);
    return { ok: true, draft: { file, type, poster, duration: Math.round(duration * 10) / 10 } };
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
