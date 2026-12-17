/**
 * Akış videoları: Firebase Storage (feedVideos/{uid}/{ad}). Yalnızca video paylaşılınca ya da
 * yüklenir (ayrı parça). Yol sunucunun verdiği izindir (feedVideoSlot); kurallar: storage.rules
 * (en çok 10 MB, yalnızca video). İzleme adresini sunucu verir (feedVideoUrl).
 */
import { connectStorageEmulator, deleteObject, getStorage, ref, uploadBytesResumable, type FirebaseStorage } from "firebase/storage";
import { STORAGE_EMULATOR, firebaseApp } from "./cloud";

let st: FirebaseStorage | null = null;
function storage(): FirebaseStorage {
  if (!st) {
    st = getStorage(firebaseApp());
    if (STORAGE_EMULATOR) connectStorageEmulator(st, location.hostname || "127.0.0.1", 9199);
  }
  return st;
}

export async function uploadVideo(path: string, file: Blob, type: string, onProgress?: (pct: number) => void): Promise<void> {
  const task = uploadBytesResumable(ref(storage(), path), file, { contentType: type });
  await new Promise<void>((ok, bad) => {
    task.on("state_changed", (s) => onProgress?.(Math.round((s.bytesTransferred / Math.max(1, s.totalBytes)) * 100)), bad, () => ok());
  });
}

export async function removeVideo(path: string) {
  try { await deleteObject(ref(storage(), path)); } catch { /* zaten yok */ }
}

