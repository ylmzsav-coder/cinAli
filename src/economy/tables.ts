import type { BotLevel } from "../game/bot";
import { CAYHANE_KUCUK_ENTRY, CAYHANE_KUCUK_PRIZE, CAYHANE_ORTA_ENTRY, CAYHANE_ORTA_PRIZE, CARLI_ENTRY, CARLI_PRIZE, CARLI_ORTA_ENTRY, CARLI_ORTA_PRIZE, CARLI_BUYUK_ENTRY, CARLI_BUYUK_PRIZE, TABLE_TURN_SECONDS, TABLE_ENTRY, TABLE_PRIZE, USTA_ENTRY, USTA_PRIZE, SOSYETE_ORTA_ENTRY, SOSYETE_ORTA_PRIZE, SOSYETE_BUYUK_ENTRY, SOSYETE_BUYUK_PRIZE, OZEL_ENTRY, OZEL_PRIZE, OZEL_USTA_ENTRY, OZEL_USTA_PRIZE, OZEL_BUYUK_ENTRY, OZEL_BUYUK_PRIZE, MATCH_TURN_SECONDS, matchStakes, DUEL_STAKES, DUEL2_STAKES, DUEL2_MIN_RATE, DUEL_TURN_SECONDS, SOSYETE_TURN_SECONDS, RAIN_CHIPS } from "./config";

/** Sosyete masalarında eli açmak için gereken puan (diğer Word Okey masalarında sınır yok: bir kelime yeter). */
export const SOSYETE_OPEN_NEED = 101;

export interface TableConfig {
  /** El açma puanı (Sosyete: SOSYETE_OPEN_NEED = 101); yoksa sınır yok (bir kelime yeter). */
  openNeed?: number;
  id: string;
  name: string;
  entry: number;
  hands: number;
  level: BotLevel;
  /** Birinciye ödenen sabit çip (yoksa pot - kasa payı). */
  prize?: number;
  /** Oyuncu sayısı (varsayılan 4). */
  players?: number;
  /** En kısa kelime (Sosyete profesyonel masa: 3, iki harfli kelime yok). */
  minWord?: number;
  /** Masaya oturmak için gereken en düşük başarı oranı (yüzde). Sosyete: 76. */
  minRate?: number;
  /** Hamle süresi (saniye); verilmezse TABLE_TURN_SECONDS (38). */
  turnSeconds?: number;
  /** Oyuncular arası serbest sohbet (küfür filtreli). Sosyete ve Fifty Cent'te ücretsiz. */
  chat?: boolean;
  /** Kimse bitiremezse hamlelerinin yarısını kendisi oynamayanın girişi iade edilmez (sohbetsiz Çarli için). */
  idleBurn?: boolean;
  /** Masadaki oyun; yoksa Word Okey. */
  game?: GameKind;
}

/** Çevrimiçi oynanan oyunlar: Word Okey, Uzay, Çiftetelli, Word 101, Pişti, Batak. */
export type GameKind = "okey" | "uzay" | "cifte" | "w101" | "pisti" | "batak";
export const gameOf = (t: TableConfig | undefined): GameKind => t?.game ?? "okey";

/** Sosyete (profesyonel masa) giriş şartı: başarı oranı en az yüzde 76. */
export const SOSYETE_MIN_RATE = 76;
/** Fifty Cent (eski adı Teke Tek) giriş şartı: başarı oranı en az yüzde 50. */
export const TEKE_TEK_MIN_RATE = 50;
/** Çarli giriş şartı: başarı oranı en az yüzde 31 (altındakiler Çayhane'de oynar). */
export const CARLI_MIN_RATE = 31;

/** Başarı oranı seviyesi: hangi masa grubunun oyuncusu olduğu ve rengi (halka göstergesi). */
export interface RateTier {
  /** Masa grubu: caylak (Çayhane), carli (Çarli), ozel2 (Fifty Cent), usta (Sosyete). */
  table: "caylak" | "carli" | "ozel2" | "usta";
  /** Bu seviyenin alt sınırı (yüzde). */
  min: number;
  color: string;
}
/** %0-30 turuncu Çayhane, %31-49 sarı Çarli, %50-75 mavi Fifty Cent, %76+ kırmızı Sosyete. */
export const RATE_TIERS: RateTier[] = [
  { table: "caylak", min: 0, color: "#ff7a1a" },
  { table: "carli", min: CARLI_MIN_RATE, color: "#f5c518" },
  { table: "ozel2", min: TEKE_TEK_MIN_RATE, color: "#1e88e5" },
  { table: "usta", min: SOSYETE_MIN_RATE, color: "#e53935" },
];
/** Oranın seviyesi ve (varsa) bir üst seviye. */
export function rateTier(rate: number): { tier: RateTier; next: RateTier | null } {
  let i = 0;
  while (i + 1 < RATE_TIERS.length && rate >= RATE_TIERS[i + 1].min) i++;
  return { tier: RATE_TIERS[i], next: RATE_TIERS[i + 1] ?? null };
}

/** Günlük çip yağmuru: başarı oranının seviyesine göre çip (Çayhane 100, Çarli 200, Fifty Cent 300, Sosyete 400). */
export function rainChipsFor(rate: number): number {
  return RAIN_CHIPS[rateTier(rate).tier.table as keyof typeof RAIN_CHIPS] ?? RAIN_CHIPS.caylak;
}

/** Masadaki kumbaranın çerçeve rengi: oyuncunun başarı oranının seviye (branş) rengi (Çarli sarı …). */
export function kumbaraBorder(rate: number): { borderColor: string; borderWidth: number } {
  return { borderColor: rateTier(rate).tier.color, borderWidth: 2 };
}

/** Başarı oranının seviye sırası: 0 Çayhane, 1 Çarli, 2 Fifty Cent, 3 Sosyete. */
export function rateTierIndex(rate: number): number {
  return RATE_TIERS.indexOf(rateTier(rate).tier);
}
/** Masa türünün seviye sırası; seviyesiz masalar için null (sınır yok). */
export function tableTierIndex(t: TableConfig): number | null {
  if (t.id.startsWith("caylak")) return 0;
  if (t.id.startsWith("carli")) return 1;
  if (t.id.startsWith("ozel")) return 2;
  if (t.id.startsWith("usta")) return 3;
  return null;
}
/** Seviye sınırı (üst sınır) bu kadar oyun tamamlandıktan sonra başlar. */
export const LEVEL_LIMIT_MIN_GAMES = 10;
/**
 * Üst sınır: oyuncu yalnızca kendi seviyesinin masasında ve bir alt grupta oynar.
 * Sosyete (%76+) oyuncusu Çarli ve Çayhane'ye, Fifty Cent (%50+) oyuncusu Çayhane'ye oturamaz.
 * Çarli (%31+) oyuncusu da Çayhane'ye oturamaz: Çayhane yalnızca Çayhane oyuncularınındır.
 */
export function rateTooHigh(t: TableConfig, rate: number, played = Number.POSITIVE_INFINITY): boolean {
  // Yeni oyuncu koruması: ilk LEVEL_LIMIT_MIN_GAMES oyunda sınır yok (1 oyun kazanıp %100 olan oyuncu
  // ucuz masalardan atılmasın)
  if (played < LEVEL_LIMIT_MIN_GAMES) return false;
  const ti = tableTierIndex(t);
  const tier = rateTierIndex(rate);
  return ti !== null && (ti < tier - 1 || (ti === 0 && tier >= 1));
}
/** Oyuncunun seviyesinde oturabileceği masa grupları (kendi ve bir alt grup), yüksekten alçağa. */
export function allowedTierTables(rate: number): RateTier["table"][] {
  const i = rateTierIndex(rate);
  // Çarli oyuncusunun alt grubu yok (Çayhane'ye oturamaz)
  return [RATE_TIERS[i].table, ...(i > 1 ? [RATE_TIERS[i - 1].table] : [])];
}

/** Oyuncunun başarı oranı masanın şartını karşılıyor mu (alt sınır ve üst sınır). */
export function rateAllows(t: TableConfig, rate: number, played = Number.POSITIVE_INFINITY): boolean {
  return (!t.minRate || rate >= t.minRate) && !rateTooHigh(t, rate, played);
}

/** Başarı oranı (yüzde): kazanılan / oynanan oyun. Hiç oyun yoksa 0. */
export function ratePercent(won: number, played: number): number {
  return played > 0 ? Math.round((won / played) * 100) : 0;
}

/**
 * Akışta video paylaşımı şimdilik yalnızca Sosyete seviyesine açık: başarı oranı en az %76 ve
 * (tek oyunla %100 olmasın diye) en az 10 tamamlanmış oyun.
 */
export const VIDEO_MIN_RATE = SOSYETE_MIN_RATE;
export const VIDEO_MIN_GAMES = 10;
export function canPostVideo(won: number, played: number): boolean {
  return played >= VIDEO_MIN_GAMES && ratePercent(won, played) >= VIDEO_MIN_RATE;
}

/**
 * Bitmiş oyunun oyuncu için sonucu (başarı oranına işlenir): ıstakasını ilk bitiren
 * kazanır, diğerleri kaybeder. Deste bitip kimse bitiremediyse oyun sayılmaz (null).
 */
export function gameOutcome(state: { phase: string; lastResult: { reason: string } | null }, winners: number[], seat: number): "won" | "lost" | null {
  if (state.phase !== "gameOver" || noWinnerGame(state)) return null;
  return winners.includes(seat) ? "won" : "lost";
}

/** Sohbetli odada (Sosyete, Fifty Cent) kimse bitiremezse iade için gereken en az kendi hamle oranı (yüzde). */
export const IDLE_MIN_MANUAL_PERCENT = 50;
/**
 * Sohbetli odada iade yok mu: oyuncu sıralarının yarısından azını kendisi oynadıysa
 * (geri kalanı süre dolunca otomatik) kimse bitiremeyince girişi iade edilmez.
 */
export function idleRefundDenied(manual: number, auto: number): boolean {
  return auto > 0 && manual * 100 < (manual + auto) * IDLE_MIN_MANUAL_PERCENT;
}

/** Kasa payı: pottan düşülen oran. Çiplerin zamanla erimesini sağlar. */
export const HOUSE_CUT = 0.1;
export const PLAYERS_PER_TABLE = 4;

/**
 * Kaldırılan masalar (kullanıcının kararı, Aralık 2026): her odada en yüksek girişli masa kalktı, odalar 2 masalı.
 * Tanımları duruyor (kayıtlı oyunlar ve sunucu için); lobide, menüde ve kurallar tablosunda gösterilmez.
 */
export const RETIRED_TABLES: ReadonlySet<string> = new Set(["caylak", "carli3", "caylakozel", "carliozel3"]);
/** Oynanabilen masalar: Çaylak 100 → 300, Usta 500 → 1.500. */
export const TABLES: TableConfig[] = [
  // Çayhane: dört kişilik, şart yok, iki harfli kelime geçerli (25 → 100, 50 → 200, 100 → 400)
  { id: "caylak25", name: "Çayhane 25", entry: CAYHANE_KUCUK_ENTRY, hands: 1, level: "kolay", prize: CAYHANE_KUCUK_PRIZE },
  { id: "caylak50", name: "Çayhane 50", entry: CAYHANE_ORTA_ENTRY, hands: 1, level: "orta", prize: CAYHANE_ORTA_PRIZE },
  { id: "caylak", name: "Çayhane", entry: TABLE_ENTRY, hands: 1, level: "orta", prize: TABLE_PRIZE },
  // Çarli: dört kişilik, başarı oranı %31+; iki harfli kelime geçerli; yazılı ve sesli sohbet (kullanıcının isteği, 23.12.2026)
  { id: "carli", name: "Çarli", entry: CARLI_ENTRY, hands: 1, level: "orta", prize: CARLI_PRIZE, minRate: CARLI_MIN_RATE, idleBurn: true, chat: true },
  { id: "carli2", name: "Çarli 250", entry: CARLI_ORTA_ENTRY, hands: 1, level: "orta", prize: CARLI_ORTA_PRIZE, minRate: CARLI_MIN_RATE, idleBurn: true, chat: true },
  { id: "carli3", name: "Çarli 500", entry: CARLI_BUYUK_ENTRY, hands: 1, level: "orta", prize: CARLI_BUYUK_PRIZE, minRate: CARLI_MIN_RATE, idleBurn: true, chat: true },
  // Sosyete: dört kişilik profesyonel masalar (100 → 400, 1.000 → 4.000, 10.000 → 40.000)
  { id: "usta", name: "Sosyete", entry: USTA_ENTRY, hands: 1, level: "orta", prize: USTA_PRIZE, minWord: 3, minRate: SOSYETE_MIN_RATE, chat: true, openNeed: SOSYETE_OPEN_NEED, turnSeconds: SOSYETE_TURN_SECONDS },
  { id: "usta2", name: "Sosyete 1000", entry: SOSYETE_ORTA_ENTRY, hands: 1, level: "usta", prize: SOSYETE_ORTA_PRIZE, minWord: 3, minRate: SOSYETE_MIN_RATE, chat: true, openNeed: SOSYETE_OPEN_NEED, turnSeconds: SOSYETE_TURN_SECONDS },
  { id: "usta5", name: "Sosyete 10000", entry: SOSYETE_BUYUK_ENTRY, hands: 1, level: "usta", prize: SOSYETE_BUYUK_PRIZE, minWord: 3, minRate: SOSYETE_MIN_RATE, chat: true, openNeed: SOSYETE_OPEN_NEED, turnSeconds: SOSYETE_TURN_SECONDS },
  // Fifty Cent: dört kişilik masalar (100 → 400, 500 → 2.000, 5.000 → 20.000); arkadaşla oyna: iki kişilik özel oda.
  // İki harfli kelime Çayhane ve Çarli masalarında geçerli; Fifty Cent ve Sosyete masalarında en az 3 harf.
  { id: "ozel2", name: "Fifty Cent", entry: OZEL_ENTRY, hands: 1, level: "orta", prize: OZEL_PRIZE, minWord: 3, minRate: TEKE_TEK_MIN_RATE, chat: true },
  { id: "ozel2u", name: "Fifty Cent 500", entry: OZEL_USTA_ENTRY, hands: 1, level: "zor", prize: OZEL_USTA_PRIZE, minWord: 3, minRate: TEKE_TEK_MIN_RATE, chat: true },
  { id: "ozel2b", name: "Fifty Cent 5000", entry: OZEL_BUYUK_ENTRY, hands: 1, level: "zor", prize: OZEL_BUYUK_PRIZE, minWord: 3, minRate: TEKE_TEK_MIN_RATE, chat: true },
];

/**
 * Sosyete Özel: Sosyete'de "Arkadaşla oyna" ile açılan iki kişilik özel oda. Yalnızca davet
 * koduyla girilir (genel listede ve rastgele eşleşmede yok). İki arkadaş oynar ve ücretsiz
 * sohbet eder: hamle süresi 60 saniye, başarı oranı şartı Sosyete ile aynı (%76).
 * Giriş Sosyete masasındaki seçimle aynı; birinciye iki girişin toplamı ödenir.
 */
export const SOSYETE_PRIVATE_TABLES: TableConfig[] = [
  { id: "ustaozel", name: "Sosyete Özel", entry: USTA_ENTRY, hands: 1, level: "orta", prize: USTA_ENTRY * 2, players: 2, minWord: 3, minRate: SOSYETE_MIN_RATE, chat: true, openNeed: SOSYETE_OPEN_NEED, turnSeconds: SOSYETE_TURN_SECONDS },
  { id: "ustaozel2", name: "Sosyete Özel 1000", entry: SOSYETE_ORTA_ENTRY, hands: 1, level: "usta", prize: SOSYETE_ORTA_ENTRY * 2, players: 2, minWord: 3, minRate: SOSYETE_MIN_RATE, chat: true, openNeed: SOSYETE_OPEN_NEED, turnSeconds: SOSYETE_TURN_SECONDS },
  { id: "ustaozel5", name: "Sosyete Özel 10000", entry: SOSYETE_BUYUK_ENTRY, hands: 1, level: "usta", prize: SOSYETE_BUYUK_ENTRY * 2, players: 2, minWord: 3, minRate: SOSYETE_MIN_RATE, chat: true, openNeed: SOSYETE_OPEN_NEED, turnSeconds: SOSYETE_TURN_SECONDS },
];

/**
 * Çayhane ve Çarli'de "Arkadaşla oyna" ile açılan iki kişilik özel odalar: masanın kuralları
 * (giriş, kelime uzunluğu, başarı oranı şartı) aynıdır; yalnızca davet koduyla girilir ve
 * birinciye iki girişin toplamı ödenir.
 */
const friendRoom = (baseId: string, id: string): TableConfig => {
  const b = TABLES.find((x) => x.id === baseId)!;
  return { ...b, id, name: `${b.name} Özel`, players: 2, prize: b.entry * 2 };
};
export const ROOM_PRIVATE_TABLES: TableConfig[] = [
  friendRoom("caylak25", "caylakozel25"),
  friendRoom("caylak50", "caylakozel50"),
  friendRoom("caylak", "caylakozel"),
  friendRoom("carli", "carliozel"),
  friendRoom("carli2", "carliozel2"),
  friendRoom("carli3", "carliozel3"),
  friendRoom("ozel2", "ozel2ozel"),
  friendRoom("ozel2u", "ozel2uozel"),
  friendRoom("ozel2b", "ozel2bozel"),
];

/** Sosyete masasının (usta, usta2, usta5) arkadaşlarla oynanan iki kişilik özel odası. */
export function sosyetePrivateOf(t: TableConfig): TableConfig {
  return SOSYETE_PRIVATE_TABLES.find((x) => x.entry === t.entry) ?? SOSYETE_PRIVATE_TABLES[0];
}

/** Masanın arkadaşla oynanan iki kişilik özel odası (Sosyete, Çayhane, Çarli, Fifty Cent). */
export function privateOf(t: TableConfig): TableConfig {
  if (t.id.startsWith("usta")) return sosyetePrivateOf(t);
  const m = /^(caylak|carli)(.*)$/.exec(t.id);
  if (m) return ROOM_PRIVATE_TABLES.find((x) => x.id === `${m[1]}ozel${m[2]}`) ?? t;
  if (/^ozel2[ub]?$/.test(t.id)) return ROOM_PRIVATE_TABLES.find((x) => x.id === `${t.id}ozel`) ?? t;
  return t;
}

/**
 * Arkadaşla oynanabilen masalar: Fifty Cent, Sosyete, Çayhane ve Çarli'nin iki kişilik özel odaları.
 * Arkadaş da masanın başarı oranı şartını karşılamalıdır.
 */
export function friendsAllowed(t: TableConfig | undefined): boolean {
  return !!t && ((!!t.game && (t.players === 2 || t.game === "batak")) || [...SOSYETE_PRIVATE_TABLES, ...ROOM_PRIVATE_TABLES].some((x) => x.id === t.id));
}

/** Özel masa (davet kodlu) kurulabilen türler: yalnızca arkadaşla oynanabilen masalar. */
export function privateTableById(id: string | undefined): TableConfig | undefined {
  const t = TABLES.find((x) => x.id === id) ?? SOSYETE_PRIVATE_TABLES.find((x) => x.id === id) ?? ROOM_PRIVATE_TABLES.find((x) => x.id === id) ?? MATCH_TABLES.find((x) => x.id === id) ?? DUEL_TABLES.find((x) => x.id === id);
  return friendsAllowed(t) ? t : undefined;
}

/** Masanın hamle süresi (saniye): bütün masalarda 60 (Sosyete Özel dahil). */
export function turnSecondsFor(t: TableConfig): number {
  return t.turnSeconds ?? TABLE_TURN_SECONDS;
}

/** Sohbetli masa ya da Çarli: kimse bitiremezse boşta kalan oyuncunun girişi yanar. */
// Çiftetelli, Uzay, Pişti ve Batak sohbetli ama ödeme kuralı değişmez (boşta kalanın girişi yanmaz)
export const isChatType = (type: string | undefined) => { const tb = tableById(type); return !!((tb?.chat && tb.game !== "cifte" && tb.game !== "uzay" && tb.game !== "pisti" && tb.game !== "batak") || tb?.idleBurn); };
/** Serbest yazılı sohbet olan masa: Sosyete, Fifty Cent, Çarli (özel odaları dahil), Word 101 Masa 1-2, Çiftetelli ve Uzay. Çayhane'de yok. */
export const isTextChatType = (type: string | undefined) => !!tableById(type)?.chat || !!type?.startsWith("w101_");
/**
 * Sesli sohbet olan masa: Sosyete (4 kişilik ve 2 kişilik özel oda), Fifty Cent (masalar ve özel odaları; Aralık 2026),
 * Çarli (masalar ve özel odaları; 23.12.2026), Word 101 Masa 2, Çiftetelli ve Uzay.
 * firestore.rules'taki liste ile aynı: usta, usta2, usta5, ustaozel, ustaozel2, ustaozel5, ozel2*, carli*, w101b_*, cifte*, uzay*.
 */
export const isVoiceType = (type: string | undefined) => { const tb = privateTableById(type) ?? tableById(type); return !!tb && (tb.id.startsWith("usta") || /^ozel2[ub]?(ozel)?$/.test(tb.id) || tb.id.startsWith("w101b_") || tb.id.startsWith("carli") || tb.game === "cifte" || tb.game === "uzay"); };

/**
 * Uzay ve Çiftetelli masaları: oyunun masası (uzay100/250/500 … ve cifte100/250/500 …, ikisi de 2 kişilik, ödül giriş × 2) ve
 * arkadaşla oynanan 2 kişilik özel oda (uzayozel100 …, ödül giriş × 2). Başarı oranı şartı yok.
 */
export const MATCH_SEATS = { uzay: 2, cifte: 2, pisti: 2, batak: 4 } as const;
/** Çipli masa oyunları (Uzay, Çiftetelli, Pişti 2 kişilik; Batak 4 kişilik, arkadaş odası da 4 kişilik ve ödül giriş × 4). */
export type MatchKind = keyof typeof MATCH_SEATS;
export const isMatchKind = (g: string | undefined): g is MatchKind => g === "uzay" || g === "cifte" || g === "pisti" || g === "batak";
export const MATCH_TABLES: TableConfig[] = (["uzay", "cifte", "pisti", "batak"] as const).flatMap((g) =>
  matchStakes(g).flatMap((x): TableConfig[] => [
    { id: `${g}${x.entry}`, name: `${g} ${x.entry}`, entry: x.entry, hands: 1, level: "orta", prize: MATCH_SEATS[g] === 2 ? x.entry * 2 : x.prize, players: MATCH_SEATS[g], game: g, turnSeconds: MATCH_TURN_SECONDS, chat: true },
    { id: `${g}ozel${x.entry}`, name: `${g} özel ${x.entry}`, entry: x.entry, hands: 1, level: "orta", prize: x.entry * MATCH_SEATS[g], players: MATCH_SEATS[g], game: g, turnSeconds: MATCH_TURN_SECONDS, chat: true },
  ]),
);
/** Uzay / Çiftetelli masası: giriş ve tür (friend: arkadaşla oynanan özel oda) göre. */
export function matchTable(game: MatchKind, entry: number, friend = false): TableConfig | undefined {
  return MATCH_TABLES.find((x) => x.game === game && x.entry === entry && x.id.startsWith(`${game}ozel`) === friend);
}
/**
 * Word 101 masaları (2 kişilik): Masa 1 (w101_100 …, bilgisayar orta) ve sohbetli, %50 şartlı Masa 2
 * (w101b_100 …; bilgisayar 100'lük masada zor, diğerlerinde usta).
 * Rakip aranır, bulunamazsa bilgisayar oturur; arkadaşla aynı masa davet koduyla açılır.
 */
export const DUEL_TABLES: TableConfig[] = [
  ...DUEL_STAKES.map((x): TableConfig => ({ id: `w101_${x.entry}`, name: `Word 101 ${x.entry}`, entry: x.entry, hands: 1, level: "orta", prize: x.prize, players: 2, game: "w101", turnSeconds: DUEL_TURN_SECONDS })),
  ...DUEL2_STAKES.map((x): TableConfig => ({ id: `w101b_${x.entry}`, name: `Word 101 Masa 2 ${x.entry}`, entry: x.entry, hands: 1, level: x.entry === DUEL2_STAKES[0].entry ? "zor" : "usta", prize: x.prize, players: 2, minWord: 3, minRate: DUEL2_MIN_RATE, chat: true, game: "w101", turnSeconds: DUEL_TURN_SECONDS })),
];
/** Word 101 masası: giriş ve masa (1 ya da 2). */
export function duelTable(entry: number, second = false): TableConfig | undefined {
  return DUEL_TABLES.find((x) => x.entry === entry && x.id.startsWith(second ? "w101b_" : "w101_"));
}
/** Yeni oturulabilen (rastgele eşleşmeli) masalar: Word Okey masaları, 4 kişilik oyun masaları ve Word 101. */
export const joinableTableById = (id: string | undefined) => TABLES.find((x) => x.id === id) ?? MATCH_TABLES.find((x) => x.id === id && !x.id.includes("ozel")) ?? DUEL_TABLES.find((x) => x.id === id);

/** Eski masalar: yalnızca önceki sürümde başlamış oyunların ödemesi için. */
const LEGACY_TABLES: TableConfig[] = [
  { id: "sampiyon", name: "Şampiyon", entry: 10_000, hands: 5, level: "zor" },
];

export function tableById(id: string | undefined): TableConfig | undefined {
  return TABLES.find((t) => t.id === id) ?? SOSYETE_PRIVATE_TABLES.find((t) => t.id === id) ?? ROOM_PRIVATE_TABLES.find((t) => t.id === id) ?? MATCH_TABLES.find((t) => t.id === id) ?? DUEL_TABLES.find((t) => t.id === id) ?? LEGACY_TABLES.find((t) => t.id === id);
}

/** Birinciye ödenen tutar. */
export function winnerPrize(t: TableConfig): number {
  return t.prize ?? Math.floor(t.entry * (t.players ?? PLAYERS_PER_TABLE) * (1 - HOUSE_CUT));
}

/**
 * Oyun sonunda oyuncuya ödenecek çip.
 * Kazanan, ıstakasındaki taşları ilk bitiren oyuncudur (winners: gameWinners); ödülü o alır.
 * Puan sıralaması ödülü belirlemez. Oyuncunun yaptığı her Renk Bitirme için giriş ücreti
 * kadar ikramiye eklenir.
 */
export function payout(t: TableConfig, winners: number[], me: number, colorWins: number, bonus = 0): number {
  const prize = winners.includes(me) ? Math.floor(winnerPrize(t) / winners.length) : 0;
  return prize + colorWins * t.entry + bonus;
}

/** En çok puan bonusu: masa ödülünün yarısı (%50). */
export const TOP_SCORER_BONUS_RATE = 0.5;

interface BonusState {
  phase: string;
  duel?: unknown;
  players: { opened: boolean }[];
  lastResult: { reason: string; laidPoints?: number[] } | null;
}

/**
 * En çok puanı yapan(lar): oyun biri bitirerek sona erdiyse, eli açmış oyuncular arasında
 * yere en çok puan koyan(lar). Bitiren de olabilir. Eşitlikte bonus paylaşılır.
 */
export function topScorers(state: BonusState): number[] {
  const r = state.lastResult;
  if (state.phase !== "gameOver" || state.duel || !r || r.reason !== "finished" || !r.laidPoints) return [];
  const pts = r.laidPoints.map((v, i) => (state.players[i]?.opened && v > 0 ? v : 0));
  const max = Math.max(0, ...pts);
  if (max <= 0) return [];
  return pts.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0);
}

/** Bonusun toplamı (Word Okey masaları: Çayhane, Çarli, Fifty Cent, Sosyete); diğer oyunlarda 0. */
export function topScorerBonusTotal(t: TableConfig | undefined): number {
  if (!t || t.game) return 0;
  return Math.floor(winnerPrize(t) * TOP_SCORER_BONUS_RATE);
}

/** Oyuncunun alacağı en çok puan bonusu. */
export function topScorerBonus(t: TableConfig | undefined, state: BonusState, me: number): number {
  const top = topScorers(state);
  if (!top.includes(me)) return 0;
  return Math.floor(topScorerBonusTotal(t) / top.length);
}

export { formatNumber as formatChips } from "../i18n";

/**
 * Kimse bitiremedi (deste bitti): çipli masada kaybeden yoktur, ödül verilmez.
 * Giriş ücreti yeni oyunda kullanılır; oyuncu masadan çıkarsa kesintisiz iade edilir.
 */
export function noWinnerGame(state: { phase: string; lastResult: { reason: string } | null }): boolean {
  return state.phase === "gameOver" && state.lastResult?.reason === "deckEmpty";
}

/**
 * Oyun isteği yalnızca aynı seviyedeki (başarı oranı kategorisi: Çayhane, Çarli,
 * Fifty Cent, Sosyete) arkadaşa gönderilebilir.
 */
export const sameTier = (a: number, b: number) => rateTierIndex(a) === rateTierIndex(b);

/** Seviyeye göre arkadaşla oynanan iki kişilik özel oda (en düşük girişli masası). */
const TIER_FRIEND_TABLE = ["caylak25", "carli", "ozel2", "usta"];
export function friendTableForRate(rate: number): TableConfig {
  return privateOf(tableById(TIER_FRIEND_TABLE[rateTierIndex(rate)])!);
}

/** Profildeki arkadaş listesinden oyun isteği gönderilebilen oyunlar. */
// Word 101 oyun isteğinden de kaldırıldı (kullanıcının kararı, 24.12.2026)
export const GAME_REQUEST_GAMES = ["okey", "uzay", "cifte", "pisti", "tavla", "batak", "numokey", "okey101"] as const;
export type GameRequestGame = (typeof GAME_REQUEST_GAMES)[number];
/** Çevrimiçi masası olan oyunlar (diğerleri bilgisayara karşı oynanır; istek "yakında"). */
export const ONLINE_GAMES: readonly GameRequestGame[] = ["okey", "uzay", "cifte", "pisti", "batak"];
/**
 * Son eklenen oyunlar (Tavla, Okey, 101 Okey; kullanıcının isteği Aralık 2026): istek listesinde seçilir,
 * seçince o oyunun "Arkadaşla oyna" bekleme masası açılır (çevrimiçi masaları gelene kadar arkadaş gelmezse bilgisayar oturur).
 */
export const LOCAL_REQUEST_GAMES: readonly GameRequestGame[] = ["tavla", "numokey", "okey101"];
