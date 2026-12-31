/** Çip ekonomisi sabitleri: istemci ve sunucu (functions/) aynı değerleri kullanır. */
/** Masa giriş ücreti ve birinciye ödenen çip. */
/** Word 101: giriş ücreti, birinciye ödül ve hamle süresi (saat). */
export const DUEL_ENTRY = 100;
export const DUEL_PRIZE = 200;
/** Uzay masaları (2 kişilik; Aralık 2026'da 4 → 2 kişi): giriş → kazanana ödül (giriş × 2). 500'lük masa kaldırıldı (2 masa). */
export const MATCH_STAKES: readonly { entry: number; prize: number }[] = [
  { entry: 100, prize: 200 },
  { entry: 250, prize: 500 },
];
/** Çiftetelli masaları (2 kişilik): giriş → ödül (giriş × 2). Kullanıcının isteğiyle 100 / 250 (Aralık 2026; 500'lük masa kaldırıldı, 2 masa). */
export const CIFTE_STAKES: readonly { entry: number; prize: number }[] = [
  { entry: 100, prize: 200 },
  { entry: 250, prize: 500 },
];
/** Pişti masaları (2 kişilik, Aralık 2026): giriş → kazanana ödül (giriş × 2). */
export const PISTI_STAKES: readonly { entry: number; prize: number }[] = [
  { entry: 25, prize: 50 },
];
/** Batak: 4 kişi, tek masa, giriş 100, kazanana 400 (giriş × 4, Okey gibi; 31.12.2026). */
export const BATAK_STAKES: readonly { entry: number; prize: number }[] = [
  { entry: 100, prize: 400 },
];
/** Tavla: tek masa, giriş 100, kazanana 200 (kullanıcının kararı, Aralık 2026; önce 25 → 50 idi). */
export const TAVLA_STAKES: readonly { entry: number; prize: number }[] = [
  { entry: 100, prize: 200 },
];
/**
 * Rakamlı Okey ve 101 Okey (4 kişi; Word 101 Masa 1 ve 2'nin yerine, kullanıcının isteği Aralık 2026):
 * masalar 100 / 1.000 / 5.000, kazanana giriş × 4. Hamle süresi diğer masalar gibi 38 sn.
 */
export const NUM_OKEY_STAKES: readonly { entry: number; prize: number }[] = [
  { entry: 100, prize: 400 },
  { entry: 1000, prize: 4000 },
  { entry: 5000, prize: 20000 },
];
/** Tavla hamle süresi: 57 sn (19 × 3; kullanıcının isteği, Aralık 2026). */
export const TAVLA_TURN_SECONDS = 57;
/** Oyunun masa ücretleri: Uzay (MATCH_STAKES), Çiftetelli (CIFTE_STAKES), Pişti (PISTI_STAKES) ya da Batak (BATAK_STAKES). */
export const matchStakes = (game: "uzay" | "cifte" | "pisti" | "batak") => (game === "cifte" ? CIFTE_STAKES : game === "pisti" ? PISTI_STAKES : game === "batak" ? BATAK_STAKES : MATCH_STAKES);
/** Word 101 masaları: giriş → birinciye ödül. */
export const DUEL_STAKES: readonly { entry: number; prize: number }[] = [
  { entry: 100, prize: 200 },
  { entry: 250, prize: 500 },
  { entry: 500, prize: 1000 },
];
/**
 * Word 101 Masa 2: yalnızca başarı oranı %50 ve üzeri olanlar oturur; giriş → kazanana ödül.
 * Giriş ücretleri Sosyete ile aynıdır (100 / 1.000 / 10.000); iki kişilik olduğundan ödül girişin iki katı.
 */
export const DUEL2_STAKES: readonly { entry: number; prize: number }[] = [
  { entry: 100, prize: 200 },
  { entry: 1000, prize: 2000 },
  { entry: 10000, prize: 20000 },
];
export const DUEL2_MIN_RATE = 50;
/** Word 101: masadayken her hamle için sayaç (saniye). */
export const DUEL_TURN_SECONDS = 38;
/** Uzay hamle süresi (saniye): dolarsa taş otomatik çekilir ve atılır. */
export const MATCH_TURN_SECONDS = 38;
/**
 * Ana menüdeki "Çevrimiçi" düğmesi, aynı anda çevrimiçi oyuncu sayısı ilk kez bu sayıya
 * ulaşınca görünür; o andan sonra (sayı düşse de) hep görünür kalır.
 */
export const ONLINE_SHOW_AT = 999;

/** Hamle süresi (saniye): tüm masalarda 38 sn (19 × 2). */
export const TABLE_TURN_SECONDS = 38;
/** Sosyete (profesyonel masa ve özel odaları): hamle süresi 38 sn (19 × 2). */
export const SOSYETE_TURN_SECONDS = 38;
/** Çayhane (4 kişi, şart yok): 25 → 100, 50 → 200, 100 → 400. */
export const CAYHANE_KUCUK_ENTRY = 25;
export const CAYHANE_KUCUK_PRIZE = 100;
export const CAYHANE_ORTA_ENTRY = 50;
export const CAYHANE_ORTA_PRIZE = 200;
export const TABLE_ENTRY = 100;
export const TABLE_PRIZE = 400;
/** Çarli (4 kişi, başarı oranı %31+): 100 → 400, 250 → 1.000, 500 → 2.000 (kullanıcının isteğiyle). */
export const CARLI_ENTRY = 100;
export const CARLI_PRIZE = 400;
export const CARLI_ORTA_ENTRY = 250;
export const CARLI_ORTA_PRIZE = 1_000;
export const CARLI_BUYUK_ENTRY = 500;
export const CARLI_BUYUK_PRIZE = 2_000;
/** Sosyete (ilk masa): giriş ve birinciye ödül. */
export const USTA_ENTRY = 100;
export const USTA_PRIZE = 400;
/** Sosyete büyük masalar: 1.000 → 4.000, 10.000 → 40.000 */
export const SOSYETE_ORTA_ENTRY = 1_000;
export const SOSYETE_ORTA_PRIZE = 4_000;
export const SOSYETE_BUYUK_ENTRY = 10_000;
export const SOSYETE_BUYUK_PRIZE = 40_000;
/** Fifty Cent (Aralık 2026'da kullanıcının isteğiyle 2 → 4 kişilik): giriş ve birinciye ödül (giriş × 4, Sosyete gibi). */
export const OZEL_ENTRY = 100;
export const OZEL_PRIZE = 400;
/** Fifty Cent orta giriş: giriş 500, birinciye 2.000. */
export const OZEL_USTA_ENTRY = 500;
export const OZEL_USTA_PRIZE = 2_000;
/** Fifty Cent en yüksek giriş: giriş 5.000, birinciye 20.000. */
export const OZEL_BUYUK_ENTRY = 5_000;
export const OZEL_BUYUK_PRIZE = 20_000;
/** Yeni oyuncuya hoş geldin hediyesi: 999 çip = 25'lik masada 39 oyun (Çayhane ve Pişti; Tavla girişi 100 olduğu için çıkarıldı; kullanıcının isteği). */
export const WELCOME_CHIPS = 999;
export const WELCOME_GAMES = Math.floor(WELCOME_CHIPS / CAYHANE_KUCUK_ENTRY);
export const DAILY_BONUS = 100;
/**
 * Ücretsiz destek: çipi biten (en küçük masanın girişi 25'in altına düşen) oyuncunun kumbarasına
 * 12 saat sonra 100 çip otomatik yüklenir: Çayhane'nin 25'lik masasında 4 oyun hakkı.
 */
export const REFILL_CHIPS = 100;
export const REFILL_HOURS = 12;
export const REFILL_BELOW = CAYHANE_KUCUK_ENTRY;
export const REFILL_MS = REFILL_HOURS * 3_600_000;
/** Bakiyeye göre "çipi bitti" zamanını günceller (yeterliyse null, yeni bittiyse şimdi). */
export const nextBrokeSince = (balance: number, prev: number | null | undefined, now = Date.now()): number | null =>
  balance >= REFILL_BELOW ? null : prev ?? now;
/**
 * Günlük çip yağmuru: bakiyesi 100 çipin altına düşen ve en az 10 oyun tamamlamış oyuncuya günde bir kez,
 * başarı oranı seviyesine göre hediye çip (Sosyete 400, Fifty Cent 300, Çarli 200, Çayhane 100).
 * 10 oyundan önce eski destek (12 saat sonra 100 çip) geçerlidir; 10 oyundan sonra yalnızca yağmur.
 */
export const RAIN_BELOW = 100;
export const RAIN_MIN_GAMES = 10;
export const RAIN_CHIPS = { caylak: 100, carli: 200, ozel2: 300, usta: 400 } as const;
export const AD_REWARD = 50;
export const AD_DAILY_LIMIT = 5;

export type TxReason = "hosgeldin" | "gunluk" | "reklam" | "satin-alma" | "masa-giris" | "masa-odul" | "iade" | "destek" | "el-bonus" | "hediye-gonder" | "hediye-cip" | "davet" | "profil-bakan" | "cip-yagmuru";

/** Profiline bakanlar: gizli bir ziyaretçinin adını ve fotoğrafını açmanın bedeli (çip). */
export const PROFILE_VIEW_PRICE = 100;

/**
 * Arkadaşını davet et (19 düzeni): davet linkiyle gelen yeni oyuncuya hoş geldin hediyesine ek 380 çip (19 × 20);
 * davet eden oyuncu bunun yarısını alır: günde bir kez 190 çip (19 × 10; kullanıcının isteği, 26.12.2026; önce 380 idi).
 */
export const INVITE_FRIEND_BONUS = 380;
export const INVITE_SHARE_REWARD = INVITE_FRIEND_BONUS / 2;

/** UTC gününe göre anahtar (günlük ödül ve reklam sınırı için). */
export const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);

/** Liderlik tabloları: her listede gösterilen oyuncu sayısı (en fazla 19). */
export const LEADER_SIZE = 19;
/**
 * "Başarı oranı en yüksekler" listesine girmek için tamamlanmış en az oyun sayısı
 * (1 oyun kazanıp %100 ile listeye yazılıp bir daha oynamayan oyuncu listeyi tutmasın).
 */
export const LEADER_MIN_GAMES = 100;
