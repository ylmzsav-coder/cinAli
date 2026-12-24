/**
 * Hata (çökme) raporları: oyunda beklenmeyen bir hata olunca uygulama buraya kısa bir rapor yollar
 * (kullanıcının isteği, 24.12.2026). Aynı hata tek kayıtta toplanır (kaç kez, kaç oyuncuda, son ne zaman);
 * yönetici panelinin "Hatalar" sekmesinde görünür. Kişisel bilgi yollanmaz: hata metni, yığın, sürüm, cihaz türü.
 */
import { createHash } from "node:crypto";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { db, fail, uidOf } from "./common";
import { isAdmin } from "./admin";

const str = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").slice(0, n);
/** Bir oyuncu günde en çok bu kadar rapor yollayabilir (döngüye giren hata sunucuyu doldurmasın). */
export const CRASH_DAILY_LIMIT = 30;

export const reportCrash = onCall(async (req) => {
  const uid = uidOf(req);
  const d = (req.data ?? {}) as Record<string, unknown>;
  const message = str(d.message, 300).trim();
  if (!message) fail("badRequest", {}, "invalid-argument");
  const stack = str(d.stack, 2000);
  const where = str(d.where, 40);
  const version = str(d.version, 40);
  const platform = str(d.platform, 20);
  // Günlük sınır
  const day = new Date().toISOString().slice(0, 10);
  const quota = db.collection("crashQuota").doc(`${uid}_${day}`);
  const ok = await db.runTransaction(async (tx) => {
    const n = Number((await tx.get(quota)).data()?.n ?? 0);
    if (n >= CRASH_DAILY_LIMIT) return false;
    tx.set(quota, { n: n + 1, at: FieldValue.serverTimestamp() }, { merge: true });
    return true;
  });
  if (!ok) return { ok: false };
  // Aynı hata aynı kayıtta: ileti + yığının ilk satırı
  const firstFrame = stack.split("\n").find((l) => /\bat\b|@/.test(l))?.trim() ?? "";
  const id = createHash("sha1").update(`${message}|${firstFrame}`).digest("hex").slice(0, 24);
  const ref = db.collection("crashes").doc(id);
  await db.runTransaction(async (tx) => {
    const cur = (await tx.get(ref)).data();
    const users = ((cur?.users as string[] | undefined) ?? []);
    tx.set(ref, {
      message, stack, where, lastVersion: version,
      platforms: FieldValue.arrayUnion(platform || "?"),
      count: FieldValue.increment(1),
      users: users.includes(uid) || users.length >= 200 ? users : [...users, uid],
      lastAt: FieldValue.serverTimestamp(),
      ...(cur ? {} : { firstAt: FieldValue.serverTimestamp(), firstVersion: version }),
    }, { merge: true });
  });
  return { ok: true };
});

const ms = (v: unknown): number | null => (v instanceof Timestamp ? v.toMillis() : null);

/** Yönetici: en son görülen 50 hata. */
export const adminCrashes = onCall(async (req) => {
  const uid = uidOf(req);
  if (!(await isAdmin(uid, req))) fail("adminOnly", { uid }, "permission-denied");
  const snap = await db.collection("crashes").orderBy("lastAt", "desc").limit(50).get();
  return {
    crashes: snap.docs.map((x) => {
      const c = x.data();
      return { id: x.id, message: c.message, stack: c.stack, where: c.where, count: c.count ?? 0, players: (c.users ?? []).length,
        platforms: c.platforms ?? [], firstVersion: c.firstVersion ?? "", lastVersion: c.lastVersion ?? "", firstAt: ms(c.firstAt), lastAt: ms(c.lastAt) };
    }),
  };
});

/** Yönetici: düzeltilen hatayı listeden kaldır (yeniden olursa yeniden görünür). */
export const adminCrashResolve = onCall(async (req) => {
  const uid = uidOf(req);
  if (!(await isAdmin(uid, req))) fail("adminOnly", { uid }, "permission-denied");
  const id = str((req.data as { id?: unknown })?.id, 40);
  if (!/^[0-9a-f]{24}$/.test(id)) fail("badRequest", {}, "invalid-argument");
  await db.collection("crashes").doc(id).delete();
  return { ok: true };
});
