/**
 * Kelime Düellosu bildirimleri.
 * Oyuncu düellodan rakibin sırasında çıkarsa rakip birkaç dakika "düşünür"; süre dolunca
 * sıra oyuncuya geçmiş sayılır (rakibin hamlesi oyun açılınca görünür). Sırası gelen oyunlar
 * ana menüde profil düğmesinin üstünde sayıyla gösterilir; Bildirimler açıksa telefona da
 * bildirim gelir (yalnızca uygulamada; web sürümünde yalnızca menüdeki işaret).
 */
import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { DUEL_MOVE_HOURS } from "./economy/config";
import type { GameState } from "./game/engine";
import { t } from "./i18n";
import type { SavedGame } from "./storage";

/** Rakibin düşünme süresi: 2–8 dakika (oyuna ve tura göre sabit). */
export function duelThinkMs(s: GameState): number {
  const turn = (s.turnsDone ?? []).reduce((a, b) => a + b, 0);
  const x = Math.abs((s.seed * 9301 + turn * 49297) % 233280) / 233280;
  return Math.round((2 + x * 6) * 60_000);
}

/** Rakibin hamlesini yapmış sayılacağı an (rakibin sırasıysa); değilse null. */
export function duelOppReadyAt(s: GameState): number | null {
  if (!s.duel || s.phase !== "play" || s.current === 0 || !s.turnAt) return null;
  return s.turnAt + duelThinkMs(s);
}

/** Sıra oyuncuda mı (ya da rakibin düşünme süresi doldu mu)? */
export function duelMyTurn(s: GameState, now = Date.now()): boolean {
  if (!s.duel || s.phase !== "play") return false;
  if (s.current === 0) return true;
  const at = duelOppReadyAt(s);
  return at !== null && now >= at;
}

export const duelsMyTurnCount = (list: SavedGame[], now = Date.now()) => list.filter((g) => duelMyTurn(g.state, now)).length;

/** Hamle süresinin bitmesinden bu kadar önce hatırlatılır. */
const REMIND_BEFORE_MS = 3 * 3600_000;
const ID_BASE = 7000;
let asked = false;

/**
 * Bekleyen düellolar için telefon bildirimlerini yeniden kurar: rakibin hamlesi (sıra sende)
 * ve hamle süresi bitmeden 3 saat önce hatırlatma. Bildirimler kapalıysa hepsi silinir.
 */
export async function syncDuelNotifications(parked: SavedGame[], enabled: boolean): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const pending = await LocalNotifications.getPending();
    const ours = pending.notifications.filter((n) => n.id >= ID_BASE && n.id < ID_BASE + 1000);
    if (ours.length) await LocalNotifications.cancel({ notifications: ours.map((n) => ({ id: n.id })) });
    if (!enabled || !parked.length) return;
    let perm = await LocalNotifications.checkPermissions();
    if (perm.display !== "granted") {
      if (asked || perm.display === "denied") return;
      asked = true;
      perm = await LocalNotifications.requestPermissions();
      if (perm.display !== "granted") return;
    }
    const now = Date.now();
    const list: { id: number; title: string; body: string; schedule: { at: Date; allowWhileIdle: boolean }; extra: { seed: number } }[] = [];
    parked.slice(0, 400).forEach((g, k) => {
      const s = g.state;
      if (!s.duel || s.phase !== "play" || !s.turnAt) return;
      const opp = s.players[1]?.name ?? "";
      const ready = duelOppReadyAt(s);
      const title = `⚔️ ${t("duelTitle")}`;
      if (ready !== null && ready > now) {
        list.push({ id: ID_BASE + k * 2, title, body: t("notifyDuelTurn", { name: opp }), schedule: { at: new Date(ready), allowWhileIdle: true }, extra: { seed: s.seed } });
      }
      // Sıra oyuncuya geçtikten sonra hamle süresi işler: rakibin sırasıysa süre onun hamlesinden başlar
      const start = ready ?? s.turnAt;
      const remind = start + DUEL_MOVE_HOURS * 3600_000 - REMIND_BEFORE_MS;
      if (remind > now) {
        list.push({ id: ID_BASE + k * 2 + 1, title, body: t("notifyDuelRemind", { name: opp, h: 3 }), schedule: { at: new Date(remind), allowWhileIdle: true }, extra: { seed: s.seed } });
      }
    });
    if (list.length) await LocalNotifications.schedule({ notifications: list.map((n) => ({ ...n, smallIcon: "ic_stat_notify", iconColor: "#6b8e3f" })) });
  } catch {
    /* bildirim izni ya da eklenti yoksa sessizce geç */
  }
}

/** Telefon bildirimine dokunulunca ilgili düelloyu açmak için. */
export function onDuelNotificationTap(open: (seed: number) => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  const h = LocalNotifications.addListener("localNotificationActionPerformed", (e) => {
    const seed = Number((e.notification.extra as { seed?: number } | undefined)?.seed);
    if (Number.isFinite(seed)) open(seed);
  });
  return () => void h.then((x) => x.remove());
}
