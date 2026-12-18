/** Arkadaşlar ve çevrimiçi durumu (sunucu çağrıları). */
import { isAdult } from "../age";
import { CLOUD, call } from "./cloud";

export interface FriendStatus {
  uid: string;
  name: string;
  online: boolean;
  tableStatus: "waiting" | "playing" | null;
  /** Başarı oranı (eski sunucu sürümünde yok). */
  rate?: number;
}
export interface FriendRequest {
  uid: string;
  name: string;
}

/** Gelen masa daveti. */
export interface TableInvite {
  tableId: string;
  name: string;
  code: string;
  type: string;
  /** Davet eden oyuncu (engellemek için). */
  fromUid?: string;
  /** Oyundaki oyuncu "oyunum bitince gelirim" dedi. */
  accepted?: boolean;
  /** Bekleyen oyun daveti (hamle 36 saat). */
  async?: boolean;
}
/** Profilim → Aktif oyunlarım: arkadaşla bekleyen (hamle 36 saat) oyunlar. */
export interface AsyncGame { id: string; type: string; status: "waiting" | "playing"; opponent: string | null; oppBot: boolean; myTurn: boolean; deadline: number | null; host: boolean; code: string | null }
/** Bitenler: biten bekleyen oyun (reason: timeout = süren doldu, left = masadan kalktın, oppTimeout / oppLeft = rakip). */
export interface AsyncDone { id: string; type: string; opponent: string | null; oppUid: string | null; result: "won" | "lost" | "draw"; reason: "timeout" | "left" | "oppTimeout" | "oppLeft" | null; payout: number; at: number }
export const asyncGames = () => call<{ list: AsyncGame[]; done?: AsyncDone[]; max: number }>("asyncGames");
/** "… seni takip etmeye başladı" bildirimi. */
export interface FollowNotice { id: string; kind: string; uid: string; name: string; photo: string | null; rate: number; played: number; won: number; at: number }
export const friendsStatus = () => call<{ myRate?: number; friends: FriendStatus[]; requests: FriendRequest[]; invites: TableInvite[]; notices?: FollowNotice[]; asyncTurns?: number }>("friendsStatus");
export const clearNotices = (ids: string[]) => call("clearNotices", { ids });
/** Takip bildiriminden: takip eden oyuncuya teşekkür bildirimi. */
export const thankFollow = (targetUid: string) => call<{ ok: boolean }>("thankFollow", { targetUid });
export const inviteFriend = (tableId: string, friendUid: string) => call("inviteFriend", { tableId, friendUid });
export const acceptInvite = (tableId: string) => call<{ ok: boolean; code: string }>("acceptInvite", { tableId });
export const declineInvite = (tableId: string) => call("declineInvite", { tableId });
export const sendFriendRequest = (targetUid: string) => call<{ status: "sent" | "friends" }>("sendFriendRequest", { targetUid });
export const respondFriendRequest = (fromUid: string, accept: boolean) => call("respondFriendRequest", { fromUid, accept });
/** Hesabı ve sunucudaki verileri kalıcı olarak siler. */
export const deleteAccount = () => call<{ ok: boolean }>("deleteAccount");
/** Oyuncu engelleme: mesajları gizlenir, davet/istek/hediye gönderemez, aynı masaya eşleşilmez. */
export const blockPlayer = (targetUid: string, name: string) => call("blockPlayer", { targetUid, name });
export const unblockPlayer = (targetUid: string) => call("unblockPlayer", { targetUid });
export const blockedList = () => call<{ blocked: { uid: string; name: string }[] }>("blockedList");
export const removeFriend = (friendUid: string) => call("removeFriend", { friendUid });

/** Şu an çevrimiçi (uygulaması açık) oyuncu sayısı; shown: düğme bir kez açıldıysa hep true. */
export const onlineCount = () => call<{ count: number; shown: boolean }>("onlineCount");

let beat: ReturnType<typeof setInterval> | null = null;
/** Uygulama açıkken dakikada bir "çevrimiçiyim" bildirir (arkadaş listesindeki yeşil nokta). */
export function startHeartbeat(name: string, invites = true) {
  if (!CLOUD) return;
  const send = () => {
    if (document.visibilityState === "visible") void call("heartbeat", { name, invites, adult: isAdult() }).catch(() => {});
  };
  if (beat) clearInterval(beat);
  send();
  beat = setInterval(send, 60_000);
}
