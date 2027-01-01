import { Capacitor } from "@capacitor/core";
import { useEffect, useState } from "react";
import { t, uiLang } from "../i18n";
import { shareCanvas } from "./shareCard";
import { WordNumSocial } from "./WordNumSocial";

/**
 * Kelimelerin Gücü kartları (kullanıcının isteği, 25.12.2026): web'den çekilir (public/power/cards.json, yeni kart en üste).
 * Kök sayfasındaki "Kelimelerin Gücü Sayfası"nda ve Ana Akış'ta görünür (kullanıcının isteği, 26.12.2026); ikisinde de
 * beğeni ve yorumlar aynıdır (konu "guc_<id>"), Paylaş düğmesi kartın resmini ve oyun bağlantısını paylaşır.
 */
export const SHARE_LINK = "https://ylmzsav-coder.github.io/cinAli/";
export const POWER_AUTHOR = "Yılmaz Savaş";
export const POWER_AUTHOR_IMG = `${import.meta.env.BASE_URL}yilmaz-savas.jpg`;
/** date: paylaşım tarihi (YYYY-AA-GG); her yeni kartta yazılır (kullanıcının isteği, 26.12.2026). */
export type PowerCard = { id: string; title: string; img: string; date?: string };
const powerBase = () => (Capacitor.isNativePlatform() ? SHARE_LINK : new URL(".", document.baseURI).href);
const POWER_CACHE = "wordokey.powerCards";
const POWER_FALLBACK: PowerCard[] = [
  { id: "o-fm", title: "O FM › ORHAN, FERDİ, MÜSLÜM · M F Ö", img: "power/o-fm-9.jpg", date: "2026-12-30" },
  { id: "uzay-5lisi", title: "UZAY 5'LİSİ › hepsi 25, kök değeri 7", img: "power/uzay-5lisi-2.jpg", date: "2026-12-31" },
  { id: "nasa-4lusu", title: "NASA 4'LÜSÜ › hepsi 16, kök değeri 7", img: "power/nasa-4lusu-2.jpg", date: "2026-12-31" },
  { id: "luks-3lusu", title: "LÜKS 5'LİSİ › hepsi 21, kök değeri 3", img: "power/luks-5lisi-1.jpg", date: "2026-12-31" },
  { id: "kirtasiye-kok7", title: "KALEM 6'SI › hepsinin kök değeri 7", img: "power/kirtasiye-kok7-4.jpg", date: "2026-12-31" },
  { id: "kirtasiye-kok6", title: "CETVEL 10'U › hepsinin kök değeri 6", img: "power/kirtasiye-kok6-3.jpg", date: "2026-12-31" },
  { id: "kirtasiye-kok5", title: "MAKAS 6'SI › hepsinin kök değeri 5", img: "power/kirtasiye-kok5-3.jpg", date: "2026-12-31" },
  { id: "kirtasiye-kok4", title: "ÇANTA 8'İ › hepsinin kök değeri 4", img: "power/kirtasiye-kok4-3.jpg", date: "2026-12-31" },
  { id: "kirtasiye-kok3", title: "KİTAP 6'SI › hepsinin kök değeri 3", img: "power/kirtasiye-kok3-3.jpg", date: "2026-12-31" },
  { id: "kirtasiye-kok1", title: "MÜREKKEP 16'SI › hepsinin kök değeri 10", img: "power/kirtasiye-kok1-3.jpg", date: "2026-12-31" },
  { id: "kara-kok8", title: "KUNDUZ VE SU AYGIRI 2'LİSİ › ikisinin de kök değeri 8", img: "power/kara-kok8-5.jpg", date: "2026-12-31" },
  { id: "uzay-10lusu", title: "UZAY 13'LÜSÜ › hepsi 16, kök değeri 7", img: "power/uzay-10lusu-7.jpg", date: "2026-12-31" },
  { id: "kara-kok7", title: "FİL 9'U › hepsinin kök değeri 7", img: "power/kara-kok7-2.jpg", date: "2026-12-31" },
  { id: "kara-kok6", title: "JAGUAR 7'Sİ › hepsinin kök değeri 6", img: "power/kara-kok6-5.jpg", date: "2026-12-31" },
  { id: "kara-kok5", title: "AT 10'LUSU › hepsinin kök değeri 5", img: "power/kara-kok5-4.jpg", date: "2026-12-31" },
  { id: "kara-kok4", title: "KOYUN 13'Ü › hepsinin kök değeri 4", img: "power/kara-kok4-2.jpg", date: "2026-12-31" },
  { id: "kara-kok3", title: "ASLAN 13'Ü › hepsinin kök değeri 3", img: "power/kara-kok3-4.jpg", date: "2026-12-31" },
  { id: "kara-kok1", title: "BOĞA 4'Ü › hepsinin kök değeri 10", img: "power/kara-kok1-4.jpg", date: "2026-12-31" },
  { id: "balik-kok9", title: "LEVREK 6'SI › hepsinin kök değeri 9", img: "power/balik-kok9-4.jpg", date: "2026-12-31" },
  { id: "balik-kok8", title: "LÜFER 6'SI › hepsinin kök değeri 8", img: "power/balik-kok8-3.jpg", date: "2026-12-31" },
  { id: "balik-kok7", title: "İSKORPİT 5'İ › hepsinin kök değeri 7", img: "power/balik-kok7-4.jpg", date: "2026-12-31" },
  { id: "balik-kok6", title: "KEFAL 6'SI › hepsinin kök değeri 6", img: "power/balik-kok6-4.jpg", date: "2026-12-31" },
  { id: "balik-kok5", title: "ORKİNOS 2'Sİ › hepsinin kök değeri 5", img: "power/balik-kok5-3.jpg", date: "2026-12-31" },
  { id: "balik-kok4", title: "HAMSİ 7'Sİ › hepsinin kök değeri 4", img: "power/balik-kok4-4.jpg", date: "2026-12-31" },
  { id: "balik-kok2", title: "USKUMRU 9'U › hepsinin kök değeri 2", img: "power/balik-kok2-2.jpg", date: "2026-12-31" },
  { id: "balik-kok1", title: "PALAMUT 7'Sİ › hepsinin kök değeri 10", img: "power/balik-kok1-4.jpg", date: "2026-12-31" },
  { id: "kedi-kok9", title: "PARS 3'LÜSÜ › hepsinin kök değeri 9", img: "power/kedi-kok9-4.jpg", date: "2026-12-31" },
  { id: "kedi-kok6", title: "LEOPAR 3'LÜSÜ › hepsinin kök değeri 6", img: "power/kedi-kok6-3.jpg", date: "2026-12-31" },
  { id: "kedi-kok3", title: "ASLAN 3'LÜSÜ › hepsinin kök değeri 3", img: "power/kedi-kok3-3.jpg", date: "2026-12-31" },
  { id: "kus-kok9", title: "LEYLEK 6'SI › hepsinin kök değeri 9", img: "power/kus-kok9-3.jpg", date: "2026-12-31" },
  { id: "kus-kok8", title: "BAYKUŞ 9'U › hepsinin kök değeri 8", img: "power/kus-kok8-2.jpg", date: "2026-12-31" },
  { id: "kus-kok7", title: "KARTAL 5'İ › hepsinin kök değeri 7", img: "power/kus-kok7-3.jpg", date: "2026-12-31" },
  { id: "kus-kok6", title: "ÖRDEK 3'LÜSÜ › hepsinin kök değeri 6", img: "power/kus-kok6-4.jpg", date: "2026-12-31" },
  { id: "kus-kok5", title: "SERÇE 6'SI › hepsinin kök değeri 5", img: "power/kus-kok5-3.jpg", date: "2026-12-31" },
  { id: "kus-kok4", title: "GÜVERCİN 6'SI › hepsinin kök değeri 4", img: "power/kus-kok4-3.jpg", date: "2026-12-31" },
  { id: "kus-kok3", title: "KUĞU 4'Ü › hepsinin kök değeri 3", img: "power/kus-kok3-3.jpg", date: "2026-12-31" },
  { id: "kus-kok2", title: "BÜLBÜL 4'Ü › hepsinin kök değeri 2", img: "power/kus-kok2-3.jpg", date: "2026-12-31" },
  { id: "kus-kok1", title: "PAPAĞAN 3'Ü › hepsinin kök değeri 10", img: "power/kus-kok1-5.jpg", date: "2026-12-31" },
  { id: "yaprak-2lisi", title: "YAPRAK 2'LİSİ › ikisi de 20, kök değeri 2", img: "power/yaprak-2lisi-2.jpg", date: "2026-12-31" },
  { id: "sis-bulut", title: "SİS BULUT › ikisinin de kök değeri 4", img: "power/sis-bulut-2.jpg", date: "2026-12-31" },
  { id: "ruzgar-yagmur", title: "RÜZGAR YAĞMUR › ikisi de 19, kök değeri 10", img: "power/ruzgar-yagmur-3.jpg", date: "2026-12-31" },
  { id: "prizma-3lusu", title: "PRİZMA 3'LÜSÜ › hepsi 17, kök değeri 8", img: "power/prizma-3lusu-2.jpg", date: "2026-12-31" },
  { id: "harita-3lusu", title: "HARİTA 3'LÜSÜ › hepsi 16, kök değeri 7", img: "power/harita-3lusu-2.jpg", date: "2026-12-31" },
  { id: "rasathane-3lusu", title: "RASATHANE 3'LÜSÜ › hepsi 25, kök değeri 7", img: "power/rasathane-3lusu-2.jpg", date: "2026-12-31" },
  { id: "teleskop-3lusu", title: "TELESKOP 3'LÜSÜ › hepsi 19, kök değeri 10", img: "power/teleskop-3lusu-3.jpg", date: "2026-12-31" },
  { id: "tehlikeli-atcilar", title: "Tehlikeli ATÇI'lar › 40 haramiler", img: "power/tehlikeli-atcilar-5.jpg", date: "2026-12-29" },
  { id: "atci-meslek", title: "Meslek adlarında ATÇI › 19 meslek", img: "power/atci-meslek-8.jpg", date: "2026-12-29" },
  { id: "haram-et", title: "Kötülüğün dilinde de ET › 19 kelime", img: "power/haram-et-30.jpg", date: "2026-12-29" },
  { id: "inanc-et", title: "İnancın dilinde ET › 38 kelime", img: "power/inanc-et-8.jpg", date: "2026-12-29" },
  { id: "et-is-alani", title: "Gözde iş alanları ve kazanç yolları › 38 kelimede ET", img: "power/et-is-alani-19.jpg", date: "2026-12-29" },
  { id: "yolda-ot", title: "YOLDA OT VAR › 19 kelime", img: "power/yolda-ot-4.jpg", date: "2026-12-29" },
  { id: "deniz-kok9", title: "DENİZ 11'İ › hepsinin kök değeri 9", img: "power/deniz-kok9-2.jpg", date: "2026-12-31" },
  { id: "deniz-kok3", title: "DENİZ 11'İ › hepsinin kök değeri 3", img: "power/deniz-kok3-2.jpg", date: "2026-12-31" },
  { id: "deniz-kok1", title: "DENİZ 11'İ › hepsinin kök değeri 10", img: "power/deniz-kok1-3.jpg", date: "2026-12-31" },
  { id: "deniz-kok8", title: "DENİZ 19'U › hepsinin kök değeri 8", img: "power/deniz-kok8-2.jpg", date: "2026-12-31" },
  { id: "deniz-kok7", title: "DENİZ 19'U › hepsinin kök değeri 7", img: "power/deniz-kok7-2.jpg", date: "2026-12-31" },
  { id: "dag-kok8", title: "DAĞ 19'LUSU › hepsinin kök değeri 8", img: "power/dag-kok8-7.jpg", date: "2026-12-30" },
  { id: "dag-12lisi", title: "DAĞ 19'LUSU › hepsinin kök değeri 7", img: "power/dag-12lisi-10.jpg", date: "2026-12-28" },
  { id: "soguk-kok9", title: "BUZ 13'Ü › hepsinin kök değeri 9", img: "power/soguk-kok9-2.jpg", date: "2026-12-31" },
  { id: "soguk-kok8", title: "SOĞUTMA 7'Sİ › hepsinin kök değeri 8", img: "power/soguk-kok8-5.jpg", date: "2026-12-31" },
  { id: "soguk-kok7", title: "DONMAK 7'Sİ › hepsinin kök değeri 7", img: "power/soguk-kok7-9.jpg", date: "2026-12-31" },
  { id: "soguk-kok6", title: "KIŞ 13'Ü › hepsinin kök değeri 6", img: "power/soguk-kok6-5.jpg", date: "2026-12-31" },
  { id: "soguk-kok5", title: "BUZUL 13'Ü › hepsinin kök değeri 5", img: "power/soguk-kok5-2.jpg", date: "2026-12-31" },
  { id: "soguk-kok4", title: "SERİN 13'Ü › hepsinin kök değeri 4", img: "power/soguk-kok4-3.jpg", date: "2026-12-31" },
  { id: "soguk-kok3", title: "AYAZ 13'Ü › hepsinin kök değeri 3", img: "power/soguk-kok3-2.jpg", date: "2026-12-31" },
  { id: "soguk-kok2", title: "SOĞUK 7'Sİ › hepsinin kök değeri 2", img: "power/soguk-kok2-3.jpg", date: "2026-12-31" },
  { id: "soguk-kok1", title: "SOĞUKLUK 7'Sİ › hepsinin kök değeri 10", img: "power/soguk-kok1-4.jpg", date: "2026-12-31" },
  { id: "buhar-5lisi", title: "BUHAR 5'LİSİ › hepsinin kök değeri 6", img: "power/buhar-5lisi-3.jpg", date: "2026-12-31" },
  { id: "isi-kok6", title: "ISI 19'U › hepsinin kök değeri 6", img: "power/isi-kok6-4.jpg", date: "2026-12-31" },
  { id: "enerji-kok6", title: "ENERJİ 19'U › hepsinin kök değeri 6", img: "power/enerji-kok6-3.jpg", date: "2026-12-31" },
  { id: "enerji-3lusu", title: "ENERJİ 19'U › hepsinin kök değeri 8", img: "power/enerji-3lusu-17.jpg", date: "2026-12-28" },
  { id: "isik-12lisi", title: "IŞIK 19'U › hepsinin kök değeri 7", img: "power/isik-12lisi-15.jpg", date: "2026-12-30" },
  { id: "uzay-6lisi", title: "UZAY 19'U › hepsinin kök değeri 7", img: "power/uzay-6lisi-19.jpg", date: "2026-12-28" },
  { id: "av-su", title: "AV = SU › suyun yolculuğu", img: "power/av-su-18.jpg", date: "2026-12-29" },
  { id: "araba-kok1", title: "SKODA 10'U › hepsinin kök değeri 10", img: "power/araba-kok1-4.jpg", date: "2026-12-31" },
  { id: "arkadas", title: "ARKADAŞ › ARK, KAR, KARDAŞ", img: "power/arkadas-8.jpg", date: "2026-12-29" },
  { id: "yaratma", title: "YARATMA › TAM, ARA, ATMA", img: "power/yaratma-4.jpg", date: "2026-12-29" },
  { id: "bilim", title: "BİLİM › BİL, İLİM, MİL", img: "power/bilim-4.jpg", date: "2026-12-29" },
  { id: "ucak", title: "UÇAK › UÇ › AK", img: "power/ucak-5.jpg", date: "2026-12-25" },
  { id: "uzay", title: "UZAY › UZA-Y › UZA", img: "power/uzay-5.jpg", date: "2026-12-25" },
  { id: "oto", title: "OTO › tekerlek ve dingil", img: "power/oto-5.jpg", date: "2026-12-25" },
  { id: "et", title: "ET › masa ve balta", img: "power/et-5.jpg", date: "2026-12-25" },
  { id: "su", title: "SU › dere ve bardak", img: "power/su-5.jpg", date: "2026-12-25" },
  { id: "ev", title: "EV › zemin, duvar ve çatı", img: "power/ev-5.jpg", date: "2026-12-25" },
];
export const powerDate = (d?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
  return m ? new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(uiLang(), { day: "numeric", month: "long", year: "numeric" }) : "";
};
/** Tarihi gelmemiş kart gösterilmez (ileri tarihli paylaşım; kullanıcının isteği, 26.12.2026). */
export const powerDue = (c: PowerCard) => {
  if (!c.date) return true;
  const n = new Date(), today = `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
  return c.date <= today;
};
export const powerImg = (c: PowerCard) => new URL(c.img, powerBase()).href;
/** O FM kartı her zaman en üstte (en büyük numara) durur (kullanıcının isteği, 31.12.2026). */
const PINNED_TOP = "o-fm";
export const pinTop = (l: PowerCard[]) => [...l.filter((c) => c.id === PINNED_TOP), ...l.filter((c) => c.id !== PINNED_TOP)];
/** Sabit numaralı kartlar: kart eklense de silinse de hep bu numarada durur (UZAY 13'LÜSÜ = 74; kullanıcının isteği, 01.01.2027). */
export const PINNED_AT: Record<string, number> = { "uzay-10lusu": 74 };
/** Görünen listeyi sıralar: O FM en üstte, sabit numaralı kartlar kendi numaralarında (numara = liste uzunluğu − sıra). */
export function orderPower(l: PowerCard[]): PowerCard[] {
  const out = pinTop(l).filter((c) => !(c.id in PINNED_AT));
  const pins = l.filter((c) => c.id in PINNED_AT).sort((a, b) => PINNED_AT[b.id] - PINNED_AT[a.id]);
  const n = out.length + pins.length;
  for (const c of pins) out.splice(Math.max(c.id === PINNED_TOP ? 0 : 1, Math.min(out.length, n - PINNED_AT[c.id])), 0, c);
  return out;
}
function cachedPower(): PowerCard[] {
  try { const v = JSON.parse(localStorage.getItem(POWER_CACHE) || "null"); if (Array.isArray(v)) return v as PowerCard[]; } catch { /* yok */ }
  return POWER_FALLBACK;
}


/** Kartlar: önce son görülen liste, sonra web'den güncel liste; yalnızca tarihi gelmiş kartlar. */
export function usePowerCards(): PowerCard[] {
  const [cards, setCards] = useState<PowerCard[]>(() => pinTop(cachedPower()));
  useEffect(() => {
    let live = true;
    fetch(new URL("power/cards.json?t=" + Date.now(), powerBase()).href, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((v: unknown) => {
        if (!Array.isArray(v)) return;
        const list = v.filter((c): c is PowerCard => !!c && typeof c.id === "string" && /^[a-z0-9-]{1,32}$/.test(c.id) && typeof c.title === "string" && typeof c.img === "string");
        if (!live) return;
        setCards(pinTop(list));
        try { localStorage.setItem(POWER_CACHE, JSON.stringify(list)); } catch { /* dolu */ }
      })
      .catch(() => { /* internet yok: son görülen liste */ });
    return () => { live = false; };
  }, []);
  return orderPower(cards.filter(powerDue));
}

/** Paylaş: kartın resmi tuvale çizilip ortak paylaşım yoluyla gönderilir (Android: Capacitor Share, web: navigator.share). */
export async function sharePower(c: PowerCard): Promise<void> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = powerImg(c);
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  canvas.getContext("2d")!.drawImage(img, 0, 0);
  const text = [`✨ ${t("wordPowerTitle")}: ${c.title}`, "", `${t("wordNumShareCta")} ${SHARE_LINK}`].join("\n");
  await shareCanvas(canvas, `kelimelerin-gucu-${c.id}.png`, text, t("wordNumShare"));
}

/** Kartın Beğen | Yorum | Paylaş satırı (Kelimelerin Gücü sayfası ve Ana Akış). */
export function PowerSocial({ c }: { c: PowerCard }) {
  const [busy, setBusy] = useState(false);
  const share = async () => { if (busy) return; setBusy(true); try { await sharePower(c); } catch { /* resim yüklenemedi */ } setBusy(false); };
  return <WordNumSocial topic={"guc_" + c.id} onShare={() => void share()} shareBusy={busy} />;
}
