/**
 * Oyuncu hangi reklamdan / paylaşımdan geldi? (kullanıcının isteği, 27.12.2026; store/reklam-plani.md)
 * İlk açılışta bir kez kaydedilir, sonra değişmez:
 *  - Web: adresteki utm_source / utm_medium / utm_campaign (ör. ?utm_source=tiktok&utm_campaign=ucak-video),
 *    davet bağlantısıyla gelen (?davet=KOD) "davet" sayılır.
 *  - Android: Google Play Install Referrer (Play bağlantısındaki &referrer=utm_source%3D...).
 * Firebase açılınca kaynak sunucuya da gönderilecek (hatırlatma listesi).
 */
import { Capacitor, registerPlugin } from "@capacitor/core";

export type Source = { source: string; medium?: string; campaign?: string; via: "web" | "play"; at: number };

const KEY = "wordokey.source";
const clip = (v: string | null | undefined) => (v ? v.trim().slice(0, 64).replace(/[^\p{L}\p{N}_.\-]/gu, "") || undefined : undefined);

/** "utm_source=x&utm_campaign=y" ya da "?utm_source=..." metninden kaynak; utm yoksa davet koduna bakılır. */
export function parseSource(query: string, via: Source["via"], at = Date.now()): Source | null {
  const q = new URLSearchParams(query.replace(/^\?/, ""));
  const source = clip(q.get("utm_source"));
  if (source) return { source, medium: clip(q.get("utm_medium")), campaign: clip(q.get("utm_campaign")), via, at };
  if (q.get("davet")) return { source: "davet", via, at };
  return null;
}

export function getSource(): Source | null {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "null"); return v && typeof v.source === "string" ? v as Source : null; } catch { return null; }
}

function save(s: Source | null) {
  if (!s || getSource()) return;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* dolu */ }
}

const InstallReferrer = registerPlugin<{ get(): Promise<{ referrer?: string }> }>("InstallReferrer");

/** Uygulama açılışında çağrılır; kaynak zaten kayıtlıysa bir şey yapmaz. */
export async function captureSource(): Promise<void> {
  if (getSource()) return;
  try {
    if (Capacitor.isNativePlatform()) {
      const r = await InstallReferrer.get();
      // Play'den reklamsız gelen yüklemede referrer "utm_source=google-play&utm_medium=organic" olur
      save(parseSource(r.referrer || "", "play") ?? { source: "bilinmiyor", via: "play", at: Date.now() });
    } else {
      save(parseSource(location.search, "web") ?? { source: document.referrer ? clip(new URL(document.referrer).hostname) ?? "dogrudan" : "dogrudan", via: "web", at: Date.now() });
    }
  } catch { /* eklenti yok / okunamadı: sonraki açılışta yeniden denenir */ }
}
