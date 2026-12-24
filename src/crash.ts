/**
 * Hata bildirimi (kullanıcının isteği, 24.12.2026): oyunda beklenmeyen bir hata olunca kısa bir rapor
 * sunucuya (Firebase, `reportCrash`) yollanır; yönetici panelindeki "Hatalar" sekmesinde görünür.
 * Sunucu kapalıyken ya da çevrimdışıyken raporlar cihazda bekler (en çok 20), sunucu açılınca yollanır.
 * Kişisel bilgi yollanmaz: hata metni, yığın, sürüm, cihaz türü (web / android / ios) ve hatanın yeri.
 */
import { Capacitor } from "@capacitor/core";

export interface CrashReport { message: string; stack: string; where: string; version: string; platform: string; at: number }
const KEY = "wordokey.crashQueue";
const MAX_QUEUE = 20;
/** Bir oturumda en çok bu kadar rapor (döngüye giren hata bataryayı ve ağı yormasın). */
const MAX_PER_SESSION = 8;
let sent = 0;
const seen = new Set<string>();

/** Tarayıcı eklentisi, reklam engelleyici, yeniden boyutlama uyarısı gibi oyunla ilgisiz gürültü. */
export function isNoise(message: string, stack = ""): boolean {
  return /ResizeObserver loop|^Script error\.?$|chrome-extension:|moz-extension:|safari-extension:|Non-Error promise rejection captured|AbortError|The play\(\) request was interrupted|NotAllowedError: play\(\)/im.test(`${message}\n${stack}`);
}

function readQueue(): CrashReport[] {
  try { return JSON.parse(localStorage.getItem(KEY) || "[]") as CrashReport[]; } catch { return []; }
}
function writeQueue(q: CrashReport[]) {
  try { localStorage.setItem(KEY, JSON.stringify(q.slice(-MAX_QUEUE))); } catch { /* depolama dolu: rapor atlanır */ }
}
/** Cihazda bekleyen raporlar (testler ve sahip modu için). */
export const pendingCrashes = () => readQueue();

async function send(r: CrashReport): Promise<boolean> {
  try {
    const cloud = await import("./online/cloud");
    if (!cloud.CLOUD || !navigator.onLine) return false;
    await cloud.call("reportCrash", r);
    return true;
  } catch {
    return false;
  }
}

/** Bekleyenleri yollar (açılışta ve hata olunca). */
export async function flushCrashes() {
  const q = readQueue();
  if (!q.length) return;
  const left: CrashReport[] = [];
  for (const r of q) if (!(await send(r))) left.push(r);
  writeQueue(left);
}

/** Bir hatayı raporlar (aynı hata bir oturumda bir kez). */
export function reportError(err: unknown, where = "global") {
  const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : JSON.stringify(err ?? "unknown"));
  const message = `${e.name && e.name !== "Error" ? e.name + ": " : ""}${e.message || String(err)}`.slice(0, 300);
  const stack = (e.stack ?? "").slice(0, 2000);
  if (isNoise(message, stack) || sent >= MAX_PER_SESSION) return;
  const key = `${message}|${stack.split("\n")[1] ?? ""}`;
  if (seen.has(key)) return;
  seen.add(key);
  sent++;
  const r: CrashReport = {
    message, stack, where,
    version: typeof __APP_VERSION__ !== "undefined" ? __APP_VERSION__ : "",
    platform: Capacitor.getPlatform(),
    at: Date.now(),
  };
  writeQueue([...readQueue(), r]);
  void flushCrashes();
}

/** Genel hata dinleyicilerini kurar (main.tsx, bir kez). */
export function installCrashReporter() {
  window.addEventListener("error", (ev) => {
    if (ev.error || ev.message) reportError(ev.error ?? ev.message, "window");
  });
  window.addEventListener("unhandledrejection", (ev) => reportError(ev.reason, "promise"));
  setTimeout(() => void flushCrashes(), 5000);
}
