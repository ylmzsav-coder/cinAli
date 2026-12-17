/**
 * Akış videoları: Firebase Storage (feedVideos/{uid}/{ad}). Yalnızca video paylaşılınca ya da
 * oynatılınca yüklenir (ayrı parça). Kurallar: storage.rules (en çok 20 MB, yalnızca video).
 */
import { connectStorageEmulator, deleteObject, getDownloadURL, getStorage, ref, uploadBytesResumable, type FirebaseStorage } from "firebase/storage";
import { STORAGE_EMULATOR, firebaseApp } from "./cloud";

let st: FirebaseStorage | null = null;
function storage(): FirebaseStorage {
  if (!st) {
    st = getStorage(firebaseApp());
    if (STORAGE_EMULATOR) connectStorageEmulator(st, location.hostname || "127.0.0.1", 9199);
  }
  return st;
}

const EXT: Record<string, string> = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };

export async function uploadVideo(uid: string, file: Blob, type: string, onProgress?: (pct: number) => void): Promise<string> {
  const name = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.${EXT[type] ?? "mp4"}`;
  const path = `feedVideos/${uid}/${name}`;
  const task = uploadBytesResumable(ref(storage(), path), file, { contentType: type });
  await new Promise<void>((ok, bad) => {
    task.on("state_changed", (s) => onProgress?.(Math.round((s.bytesTransferred / Math.max(1, s.totalBytes)) * 100)), bad, () => ok());
  });
  return path;
}

export async function removeVideo(path: string) {
  try { await deleteObject(ref(storage(), path)); } catch { /* zaten yok */ }
}

export function videoUrl(path: string): Promise<string> {
  return getDownloadURL(ref(storage(), path));
}
