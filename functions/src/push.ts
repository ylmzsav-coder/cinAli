/**
 * Telefon ve web bildirimleri (Firebase Cloud Messaging): uygulama ya da sayfa kapalıyken de gelir.
 *
 * Firestore (yalnızca sunucu; istemci kurallarda kapalı):
 *  pushTokens/{token}   { uid, lang, at }   (bir hesabın en çok 5 cihazı)
 *
 * Gönderilenler: yeni oyun isteği / masa daveti, bekleyen oyunda "sıra sende", bekleyen oyunun sonucu
 * (36 saatte hamle yapılmadı dahil), yeni takipçi. Uygulama açıkken bildirim telefona düşmez
 * (eklenti ön planda göstermez; uygulama kendi işaretlerini gösterir).
 * Emülatörde gerçek gönderim yapılmaz; mesaj pushLog'a yazılır (testler için).
 */
import { getMessaging } from "firebase-admin/messaging";
import { onCall } from "firebase-functions/v2/https";
import { IS_EMULATOR, db, uidOf } from "./common";
import { LANGS, type LangCode } from "../../src/game/lang";
import de from "../../src/i18n/de";
import en from "../../src/i18n/en";
import es from "../../src/i18n/es";
import fr from "../../src/i18n/fr";
import it from "../../src/i18n/it";
import pt from "../../src/i18n/pt";
import tr, { type Messages } from "../../src/i18n/tr";

const CATALOGS: Record<LangCode, Messages> = { tr, en, de, es, fr, it, pt };
/** Bir hesapta bildirim alan en çok cihaz. */
export const PUSH_TOKENS_MAX = 5;
const tokenRef = (token: string) => db.collection("pushTokens").doc(token);

type Key = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];
function text(lang: string, key: Key, params: Record<string, string | number> = {}): string {
  const cat = CATALOGS[(lang in CATALOGS ? lang : "tr") as LangCode];
  const s = (cat[key] as string | undefined) ?? (tr[key] as string);
  return s.replace(/\{(\w+)\}/g, (_, k: string) => (k in params ? String(params[k]) : `{${k}}`));
}
/** Masa adı ("Fifty Cent", "Sosyete Özel" …) bildirimin dilinde. */
function tableName(lang: string, type: string): string {
  const key = `table_${type}` as Key;
  const cat = CATALOGS[(lang in CATALOGS ? lang : "tr") as LangCode] as unknown as Record<string, string>;
  return cat[key] ?? (tr as unknown as Record<string, string>)[key] ?? type;
}

/**
 * Cihazın bildirim adresini kaydeder ya da siler (Bildirimler kapatılınca on: false).
 * Adres tek hesaba bağlıdır: telefonda hesap değişince yeni hesaba geçer.
 */
export const setPushToken = onCall(async (req) => {
  const uid = uidOf(req);
  const token = typeof req.data?.token === "string" ? req.data.token.slice(0, 400) : "";
  const lang = typeof req.data?.lang === "string" && req.data.lang in LANGS ? req.data.lang : "tr";
  const on = req.data?.on !== false;
  if (!token || token.includes("/")) return { ok: false };
  const ref = tokenRef(token);
  if (!on) {
    const cur = await ref.get();
    if (cur.data()?.uid === uid) await ref.delete();
    return { ok: true };
  }
  await ref.set({ uid, lang, at: Date.now() });
  // En yeni 5 cihaz kalır
  const mine = await db.collection("pushTokens").where("uid", "==", uid).get();
  const old = mine.docs.sort((x, y) => Number(y.data().at) - Number(x.data().at)).slice(PUSH_TOKENS_MAX);
  await Promise.all(old.map((d) => d.ref.delete()));
  return { ok: true };
});

export type PushKind = "invite" | "turn" | "result" | "follow";
/** Bildirimin metni alıcının dilinde üretilir (cihaz başına). */
type Compose = (lang: string) => { title: string; body: string };

/** Bir oyuncunun tüm cihazlarına bildirim gönderir; geçersiz adresler silinir. Hata oyunu durdurmaz. */
export async function sendPush(uid: string, kind: PushKind, compose: Compose, data: Record<string, string> = {}): Promise<void> {
  try {
    const snap = await db.collection("pushTokens").where("uid", "==", uid).limit(PUSH_TOKENS_MAX).get();
    const tokens = snap.docs.map((d) => [d.id, { lang: String(d.data().lang ?? "tr") }] as const);
    if (!tokens.length) return;
    if (IS_EMULATOR) {
      for (const [token, v] of tokens) await db.collection("pushLog").add({ uid, token, kind, ...compose(v.lang), data, at: Date.now() });
      return;
    }
    const bad: string[] = [];
    for (const [token, v] of tokens) {
      const { title, body } = compose(v.lang);
      try {
        await getMessaging().send({
          token,
          notification: { title, body },
          data: { kind, ...data },
          android: { priority: "high", notification: { icon: "ic_stat_notify", color: "#6b8e3f", tag: `${kind}${data.tableId ?? data.from ?? ""}` } },
          // Web: bildirimi servis worker gösterir (public/push-sw.js); hemen iletilsin
          webpush: { headers: { Urgency: "high", TTL: String(36 * 3600) } },
        });
      } catch (e) {
        const code = (e as { code?: string }).code ?? "";
        if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) bad.push(token);
      }
    }
    await Promise.all(bad.map((b) => tokenRef(b).delete()));
  } catch {
    /* bildirim gönderilemezse oyun etkilenmez */
  }
}

/** Yeni oyun isteği (bekleyen oyun) ya da canlı masa daveti (davet yazıldıktan sonra). */
export async function pushInvite(to: string, tableId: string, inv: { name: string; type: string; async?: boolean }): Promise<void> {
  await sendPush(to, "invite", (lang) => ({
    title: text(lang, inv.async ? "pushInviteAsyncTitle" : "inviteTitle"),
    body: text(lang, inv.async ? "pushInviteAsync" : "pushInvite", { name: inv.name, game: tableName(lang, inv.type) }),
  }), { tableId });
}

/** "… seni takip etmeye başladı" / "… takibin için teşekkür etti". */
export async function pushNotice(to: string, n: { kind: "follow" | "thanks"; from: string; name: string }): Promise<void> {
  const thanks = n.kind === "thanks";
  await sendPush(to, "follow", (lang) => ({
    title: text(lang, thanks ? "noticeThanksTitle" : "noticeFollowTitle"),
    body: text(lang, thanks ? "noticeThanks" : "noticeFollow", { name: n.name }),
  }), { from: n.from });
}

/** Bekleyen oyun bitti: oyuncunun Bitenler kaydına göre sonuç (36 saatte hamle yapılmadı dahil). */
async function pushResult(uid: string, tableId: string, skip: string | null): Promise<void> {
  if (uid === skip) return;
  const d = (await db.collection("users").doc(uid).collection("asyncDone").doc(tableId).get()).data();
  if (!d || d.reason === "left") return;
  const name = String(d.opponent ?? "?"), n = Number(d.payout ?? 0);
  const key: Key = d.reason === "timeout" ? "pushTimeout"
    : d.reason === "oppTimeout" ? "pushOppTimeout"
    : d.reason === "oppLeft" ? "pushOppLeft"
    : d.result === "won" ? "pushWon" : d.result === "draw" ? "pushDraw" : "pushLost";
  await sendPush(uid, "result", (lang) => ({
    title: text(lang, "pushResultTitle"),
    body: text(lang, key, { name, n: n.toLocaleString(LANGS[(lang in LANGS ? lang : "tr") as LangCode].locale), game: tableName(lang, String(d.type ?? "")) }),
  }), { tableId });
}

/**
 * Bekleyen oyunda hamleden sonra (işlem bittikten sonra çağrılır): sıra başka oyuncuya geçtiyse ona
 * "sıra sende"; oyun bittiyse oyunculara sonuç. Oyunu bitiren hamleyi yapan (actor) uygulamada
 * sonucu zaten görür, ona sonuç bildirimi gitmez.
 */
export async function pushAfterAsync(tableId: string, before: { turnUid?: string | null; status: string }, actor: string | null): Promise<void> {
  try {
    const tb = (await db.collection("tables").doc(tableId).get()).data();
    if (!tb?.async) return;
    const seats = (tb.seats ?? []) as { uid?: string | null; was?: string; name?: string }[];
    if (before.status === "playing" && tb.status !== "playing") {
      const uids = new Set<string>([...((tb.uids ?? []) as string[]), ...seats.map((s) => s.was ?? "").filter(Boolean)]);
      await Promise.all([...uids].map((u) => pushResult(u, tableId, actor)));
      return;
    }
    const next = tb.turnUid as string | null | undefined;
    if (tb.status !== "playing" || !next || next === before.turnUid) return;
    const opp = seats.find((s) => s.uid && s.uid !== next)?.name ?? "?";
    await sendPush(next, "turn", (lang) => ({
      title: text(lang, "asyncTurnNotifyTitle"),
      body: text(lang, "pushTurn", { name: opp, game: tableName(lang, String(tb.type ?? "")) }),
    }), { tableId });
  } catch {
    /* yok say */
  }
}
