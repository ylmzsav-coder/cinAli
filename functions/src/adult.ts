/**
 * +18 / müstehcen içerik için yazı denetimi (Akış paylaşımları ve yorumları). Küfür listesinin yakalamadığı
 * cinsel içerik sözcükleri; yanlış alarmı azaltmak için kök yerine çoğunlukla tam sözcük kullanılır
 * ("seksen" = 80, "sexta" = cuma, "Nudel" = erişte, "çıplak gözle" gibi sözcükler engellenmez).
 */
const WORDS = new Set([
  // tr
  "seks", "seksi", "sekse", "seksin", "seksle", "seksten", "seksüel", "sekssel", "sevişme", "sevişmek", "sevişelim", "eskort", "jigolo",
  // en
  "sex", "sexy", "sexual", "sexually", "sexting", "nude", "nudes", "naked", "horny", "boobs", "tits", "milf", "hentai", "onlyfans", "nsfw", "xxx", "escort",
  // de, fr, es, it, pt
  "nackt", "nackte", "sexe", "sexuel", "sexuelle", "sexuell", "sexo", "sexual", "desnuda", "desnudo", "desnudas", "nuda", "nudo",
]);
const STEMS = ["porno", "porn", "erotik", "erotic", "erótic", "érotique", "erotisch", "erotic", "müstehcen", "mustehcen", "pornograf", "striptiz", "striptease", "fetiş", "fetish"];
const AGE = /(^|[^\p{L}\p{N}])(\+\s?18|18\s?\+)(?![\p{N}])/u;

const norm = (s: string) => s.toLocaleLowerCase("tr").replace(/[İ]/g, "i");
const plain = (s: string) => s.replace(/ı/g, "i").normalize("NFD").replace(/\p{M}/gu, "");

export function containsAdult(text: string): boolean {
  if (AGE.test(text)) return true;
  const toks = norm(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  for (const tok of toks) {
    const vs = [tok, plain(tok), tok.replace(/(.)\1+/g, "$1")];
    if (vs.some((v) => WORDS.has(v) || WORDS.has(plain(v)))) return true;
    if (vs.some((v) => STEMS.some((st) => v.startsWith(st) || v.startsWith(plain(st))))) return true;
  }
  return false;
}
