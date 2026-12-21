import { LANGS, LangCode } from "../game/lang";
import de from "./de";
import en from "./en";
import es from "./es";
import fr from "./fr";
import it from "./it";
import pt from "./pt";
import tr, { Messages } from "./tr";

const CATALOGS: Record<LangCode, Messages> = { tr, en, de, fr, es, it, pt };

export type StringKey = { [K in keyof Messages]: Messages[K] extends string ? K : never }[keyof Messages];
export type Params = Record<string, string | number>;

let ui: LangCode = "tr";

export function setUiLang(code: LangCode) {
  ui = code;
  try {
    document.documentElement.lang = code;
  } catch {
    /* testlerde document yok */
  }
}

export const uiLang = () => ui;
export const uiLocale = () => LANGS[ui].locale;

function format(s: string, params?: Params): string {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => {
    const v = params[k];
    if (v === undefined) return m;
    return typeof v === "number" ? v.toLocaleString(uiLocale()) : v;
  });
}

/** Çeviri: t("shop"), t("dailyToast", { n: 1000 }). Sayılar yerel biçimde yazılır. */
export function t(key: StringKey, params?: Params): string {
  const msg = (CATALOGS[ui][key] ?? tr[key]) as string;
  return format(msg, params);
}

/** Dinamik anahtar (motorun hata ve kayıt kodları için); yoksa anahtarın kendisi. */
export function tk(key: string, params?: Params): string {
  const msg = (CATALOGS[ui] as Record<string, unknown>)[key] ?? (tr as Record<string, unknown>)[key];
  return typeof msg === "string" ? format(msg, params) : key;
}

/**
 * Bilgisayar oyuncularının adları: her bilgisayarın 3 adı var, her yeni oyunda sıradaki ada geçer
 * (Ayşe → Sibel → Ayşegül …; kullanıcının isteği). Katalogda 9 ad: 1. tur 3 ad, 2. tur 3 ad, 3. tur 3 ad.
 * Yalnızca yeni oyun kurulurken çağrılır; her çağrı turu bir ilerletir.
 */
const BOT_ROUND_KEY = "wordokey.botRound";
export const botNames = (): string[] => {
  const all = CATALOGS[ui].botNames;
  let k = 0;
  try { k = Number(localStorage.getItem(BOT_ROUND_KEY)) || 0; localStorage.setItem(BOT_ROUND_KEY, String((k + 1) % 3)); } catch { /* yok */ }
  const r = k % Math.max(1, Math.floor(all.length / 3));
  return all.length >= 9 ? all.slice(r * 3, r * 3 + 3) : all.slice(0, 3);
};

/** Motor/sunucu hatasını (code + params) kullanıcının dilinde metne çevirir. */
export function errorText(e: unknown): string {
  const err = e as { code?: string; params?: Params };
  if (err?.code) {
    const text = tk(`err.${err.code}`, err.params);
    if (text !== `err.${err.code}`) return text;
  }
  return tk("err.network");
}

export function formatNumber(n: number): string {
  return n.toLocaleString(uiLocale());
}
