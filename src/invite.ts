/**
 * Arkadaşını davet et: her oyuncunun kalıcı bir davet kodu vardır; davet linki
 * https://ylmzsav-coder.github.io/cinAli/?davet=KOD biçimindedir.
 *  - Paylaşan oyuncu günde bir kez INVITE_SHARE_REWARD çip alır.
 *  - Linkle gelen oyuncu (kendi kodu değilse) cihaz başına bir kez INVITE_FRIEND_BONUS çip alır.
 * Ödüller cihaz kumbarasına eklenir; sunucu (Firebase) kurulunca sunucuya taşınmalıdır.
 */
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { INVITE_FRIEND_BONUS, INVITE_SHARE_REWARD, dayKey } from "./economy/config";
import { wallet } from "./economy/wallet";
import { CLOUD } from "./online/cloud";

export const GAME_URL = "https://ylmzsav-coder.github.io/cinAli/";
const CODE_KEY = "wordokey.inviteCode";
const DAY_KEY = "wordokey.inviteShareDay";
const USED_KEY = "wordokey.invitedBonus";
const ALPHABET = "ABCDEFGHJKLMNPRSTUVYZ23456789";

function get(k: string): string | null {
  try { return localStorage.getItem(k); } catch { return null; }
}
function set(k: string, v: string) {
  try { localStorage.setItem(k, v); } catch { /* depolama yoksa oturum boyunca geçerli değil */ }
}

/** Oyuncunun kalıcı davet kodu (6 karakter). */
export function myInviteCode(): string {
  let c = get(CODE_KEY);
  if (!c || !/^[A-Z0-9]{6}$/.test(c)) {
    c = Array.from({ length: 6 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");
    set(CODE_KEY, c);
  }
  return c;
}

export const inviteLink = () => `${GAME_URL}?davet=${myInviteCode()}`;

/** Ödüller şimdilik yalnızca cihaz kumbarasında verilir. */
export const inviteRewardsOn = () => !CLOUD;

export const canClaimShareReward = () => inviteRewardsOn() && get(DAY_KEY) !== dayKey();

/** Paylaşımdan sonra günlük ödülü verir; verilen çip (0 = bugün alınmış). */
export function claimShareReward(): number {
  if (!canClaimShareReward()) return 0;
  set(DAY_KEY, dayKey());
  wallet.add(INVITE_SHARE_REWARD, "davet", "paylas");
  return INVITE_SHARE_REWARD;
}

/**
 * Açılışta linkteki ?davet=KOD'u okur ve adres çubuğundan siler. Başkasının koduyla ilk kez
 * gelindiyse hediyeyi ekler ve çip sayısını döndürür; yoksa 0.
 */
export function consumeInviteLink(): number {
  let code: string | null = null;
  try {
    const u = new URL(location.href);
    code = u.searchParams.get("davet");
    if (code !== null) {
      u.searchParams.delete("davet");
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    }
  } catch {
    return 0;
  }
  code = (code ?? "").toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code) || code === myInviteCode() || get(USED_KEY) || !inviteRewardsOn()) return 0;
  set(USED_KEY, code);
  wallet.add(INVITE_FRIEND_BONUS, "davet", code);
  return INVITE_FRIEND_BONUS;
}

let pending: number | null = null;
/** Linkle gelenin hediyesi (açılışta bir kez hesaplanır, pencere kapanana kadar aynı kalır). */
export function pendingInviteBonus(): number {
  if (pending === null) pending = consumeInviteLink();
  return pending;
}
/** Oyuncu davet hediyesi aldı mı (paylaşım ödülü ya da davet linkiyle gelen hediye; değerlendirme isteği için). */
export const inviteGiftReceived = () => !!get(DAY_KEY) || !!get(USED_KEY);
export function dismissInviteBonus() {
  pending = 0;
}

/** Davet linkini paylaşır; paylaşım yoksa panoya kopyalar. */
export async function shareInvite(text: string, dialogTitle: string): Promise<"shared" | "copied" | "cancel"> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ title: "Word Uzay Okey", text, dialogTitle });
      return "shared";
    }
    if (navigator.share) {
      await navigator.share({ title: "Word Uzay Okey", text });
      return "shared";
    }
  } catch {
    return "cancel";
  }
  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "cancel";
  }
}
