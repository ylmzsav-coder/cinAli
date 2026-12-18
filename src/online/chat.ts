/**
 * Hazır mesajlar ve emoji tepkileri. Masaya yalnızca kimlik (id) gönderilir;
 * her oyuncu mesajı kendi dilinde görür. Serbest metin yoktur, bu yüzden
 * küfür/taciz riski ve dil engeli yoktur.
 */
export const CHAT_MESSAGES = [
  // "Teşekkürler" başta: panelde kaydırmadan görünsün
  "hello", "thanks", "thanksFollow", "goodLuck", "niceWord", "wellPlayed", "thinking",
  "hurry", "almost", "oops", "gg",
  // Masaya selam: her masada yalnızca o masanınki görünür (sonunda el sallayan yüz)
  "helloCayhane", "helloCarli", "helloFifty", "helloSosyete",
] as const;
export type ChatMessageId = (typeof CHAT_MESSAGES)[number];

export const EMOJIS = [
  "😂", "😮", "😅", "😢", "😡", "👍", "👏", "👋", "👌", "✌️", "🙏", "❤️", "🔥",
] as const;

export interface ChatEvent {
  /** Görünümdeki oyuncu sırası (0 = siz). */
  seat: number;
  kind: "msg" | "emoji" | "text" | "gift";
  id: string;
  /** Serbest yazışma (yalnızca arkadaş masaları; sunucuda süzülmüş). */
  text?: string;
  /** Kişiye özel mesaj: alıcının görünümdeki sırası (yalnızca gönderen ve alıcı görür). */
  to?: number;
  at: number;
}

/** Serbest mesajın en fazla uzunluğu (sunucuyla aynı). */
export const MAX_TEXT = 120;

export interface SendTextResult {
  ok: boolean;
  blocked?: boolean;
  muted?: boolean;
  strikesLeft?: number;
}

/** Balonun ekranda kalma süresi. */
export const BUBBLE_MS = 3500;
/** Art arda gönderme arası en az süre. */
export const CHAT_COOLDOWN_MS = 2000;

export const isValidChat = (kind: string, id: string) =>
  kind === "msg" ? (CHAT_MESSAGES as readonly string[]).includes(id) : kind === "emoji" && (EMOJIS as readonly string[]).includes(id);

/** Bilgisayar oyuncularının olası cevapları. */
export const BOT_REPLIES: Partial<Record<ChatMessageId, ChatMessageId[]>> = {
  hello: ["hello", "goodLuck"],
  goodLuck: ["thanks", "goodLuck"],
  niceWord: ["thanks"],
  wellPlayed: ["thanks"],
  hurry: ["thinking"],
  thanks: [],
  thanksFollow: [],
  gg: ["thanks", "wellPlayed"],
  helloCayhane: ["helloCayhane", "hello"],
  helloCarli: ["helloCarli", "hello"],
  helloFifty: ["helloFifty", "hello"],
  helloSosyete: ["helloSosyete", "hello"],
};

/** Masaya selam mesajı (masa türüne göre). */
export function helloFor(tableId: string | undefined): ChatMessageId | null {
  if (!tableId) return null;
  if (tableId.startsWith("caylak")) return "helloCayhane";
  if (tableId.startsWith("carli")) return "helloCarli";
  if (tableId.startsWith("ozel")) return "helloFifty";
  if (tableId.startsWith("usta")) return "helloSosyete";
  return null;
}
export const HELLO_MESSAGES: readonly ChatMessageId[] = ["helloCayhane", "helloCarli", "helloFifty", "helloSosyete"];
