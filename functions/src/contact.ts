/**
 * İletişim bilgisi engeli (Akış paylaşımları ve yorumları): telefon numarası, sosyal medya /
 * mesajlaşma hesabı ve e-posta paylaşılamaz (kullanıcının isteğiyle; Topluluk Kuralları 5. madde).
 * İstemci (src/feed.ts) ve sunucu (feed.ts) aynı denetimi kullanır.
 */

/** Ayırıcılar: boşluk, nokta, tire, eğik çizgi, parantez, alt çizgi. */
const SEP = "[\\s.\\-–/()_]*";
const D = "\\d";

/** Türkiye cep (5xx xxx xx xx, başında 0 / +90 olabilir) ve sabit hat (0 2xx … / +90 2xx …). */
const TR_MOBILE = new RegExp(`(?:(?:\\+|00)?${SEP}9${SEP}0${SEP}|0${SEP})?5${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}(?!${D})`);
const TR_LAND = new RegExp(`(?:(?:\\+|00)${SEP}9${SEP}0${SEP}|0${SEP})[2-4]${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}${SEP}${D}(?!${D})`);
/** Uluslararası: + ile başlayan en az 9 rakam. */
const INTL = new RegExp(`\\+${SEP}${D}(?:${SEP}${D}){8,}`);
/** Ayırıcısız 10 ve daha uzun rakam dizisi. */
const LONG_DIGITS = /\d{10,}/;

/** Sosyal medya ve mesajlaşma uygulamaları (kelime başında; ekli hâlleri de: instagram'dan, whatsapptan). */
const SOCIAL = new RegExp(
  "(?:^|[^\\p{L}\\p{N}])(" +
    [
      "instagram", "instgram", "insta(?=$|[^\\p{L}]|da|dan|ya|m\\b|ma)", "tik\\s?tok", "twitter", "facebook",
      "snapchat", "telegram", "whats\\s?app", "watsap", "vatsap", "wp\\s?(?:no|num)", "youtube", "discord",
      "twitch", "linkedin", "onlyfans", "skype", "viber", "bip\\s?(?:no|num)", "messenger",
    ].join("|") +
    ")",
  "iu",
);
/** Kısaltmalar yalnızca iki nokta ya da @ ile: "ig: kullanici", "fb: ad", "tt @ad". */
const SHORT = /(?:^|[^\p{L}\p{N}])(ig|fb|tt|yt|dc|tg)\s*[:@]/iu;
/** Kullanıcı adı (@kullanici) ve e-posta (ad@site, ad (at) site). */
const HANDLE = /(^|[^\p{L}\p{N}])@[\p{L}\p{N}._]{2,}/u;
const EMAIL = /[\p{L}\p{N}._%+-]+\s*(?:@|\(at\)|\[at\])\s*[\p{L}\p{N}-]+\s*(?:\.|nokta|dot)\s*[a-z]{2,}/iu;
/** Gizlenmiş adres: "instagram nokta com", "site dot com". */
const DOT_WORD = /(?:nokta|dot)\s*(?:com|net|org|tr)\b/i;

/** Yazıda telefon numarası var mı (rakamlar boşluk, nokta, tire ile ayrılmış olsa da). */
export function containsPhone(text: string): boolean {
  const s = text.normalize("NFKC");
  return TR_MOBILE.test(s) || TR_LAND.test(s) || INTL.test(s) || LONG_DIGITS.test(s);
}

/** Yazıda sosyal medya / mesajlaşma hesabı ya da e-posta var mı. */
export function containsSocial(text: string): boolean {
  const s = text.normalize("NFKC");
  return SOCIAL.test(s) || SHORT.test(s) || HANDLE.test(s) || EMAIL.test(s) || DOT_WORD.test(s);
}

/** Telefon, sosyal medya hesabı ya da e-posta (Akış'ta paylaşılamaz). */
export function containsContact(text: string): boolean {
  return containsPhone(text) || containsSocial(text);
}
