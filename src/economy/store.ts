/**
 * Uygulama içi satın alma ve ödüllü reklam katmanı.
 *
 * Gerçek sağlayıcılar (RevenueCat ile Google Play / App Store ödemeleri ve
 * AdMob ödüllü reklamları) mağaza hesapları açılınca buraya bağlanacak.
 * O zamana kadar:
 *  - geliştirme sunucusunda (npm run dev) TEST modu çalışır: satın alma ve
 *    reklam taklit edilir, çip verilir;
 *  - yayınlanmış sürümde mağaza ve reklam "yakında" olarak görünür.
 */

export interface ChipPack {
  /** Play Console ve App Store Connect'te aynı kimlikle oluşturulacak. */
  productId: string;
  chips: number;
  /** Gerçek fiyat mağazadan gelir; bu yalnızca test modunda gösterilir. */
  testPrice: string;
  /** Liste fiyatı (TL): indirim oranı bununla, en küçük paketin çip başı fiyatına göre hesaplanır. */
  priceTry: number;
  /** Rozet çeviri anahtarı. */
  badge?: "badge_popular" | "badge_bonus" | "badge_best";
}

export const CHIP_PACKS: ChipPack[] = [
  // Masa girişi 100 çip: 1.000 çip = 10 oyun (1.000 çip 9,90 TL)
  { productId: "wordokey_cip_1k", chips: 1_000, testPrice: "₺ 9,90", priceTry: 9.9 },
  { productId: "wordokey_cip_5k", chips: 5_000, testPrice: "₺ 39,90", priceTry: 39.9, badge: "badge_popular" },
  { productId: "wordokey_cip_15k", chips: 15_000, testPrice: "₺ 99,90", priceTry: 99.9 },
  // Büyük paketler: paket büyüdükçe çip başı fiyat düşer (1.000'lik pakete göre %39 / %43 / %50 avantaj)
  { productId: "wordokey_cip_30k", chips: 30_000, testPrice: "₺ 179,90", priceTry: 179.9 },
  { productId: "wordokey_cip_50k", chips: 50_000, testPrice: "₺ 279,90", priceTry: 279.9 },
  { productId: "wordokey_cip_100k", chips: 100_000, testPrice: "₺ 494,90", priceTry: 494.9, badge: "badge_best" },
];

/** Geliştirme sunucusu ve test yapıları (GitHub Pages, debug APK) taklit mağaza kullanır. */
export const TEST_MODE = import.meta.env.DEV || import.meta.env.VITE_TEST_STORE === "1";

export const purchasesAvailable = () => TEST_MODE;
export const adsAvailable = () => TEST_MODE;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Satın alma; başarılıysa verilecek çip miktarını döndürür. */
export async function buyPack(pack: ChipPack): Promise<number> {
  if (!TEST_MODE) throw Object.assign(new Error("storeSoon"), { code: "storeSoon" });
  await wait(600);
  return pack.chips;
}

/** Ödüllü reklam gösterir; sonuna kadar izlendiyse true. */
export async function showRewardedAd(): Promise<boolean> {
  if (!TEST_MODE) throw Object.assign(new Error("adsSoon"), { code: "adsSoon" });
  await wait(1500);
  return true;
}

/**
 * Otomatik Per: tek seferlik satın alma (tüketilmeyen ürün), sınırsız kullanım.
 * Play Console / App Store Connect'te "wordokey_otomatik_per" kimliğiyle,
 * 1 $ fiyat kademesinde oluşturulacak.
 */
export const AUTO_PER_PRODUCT = { productId: "wordokey_otomatik_per", testPrice: "1\u00a0$" };
const KEY_AUTO_PER = "wordokey.autoPer";

export function ownsAutoPer(): boolean {
  try {
    return localStorage.getItem(KEY_AUTO_PER) === "1";
  } catch {
    return false;
  }
}

/** Otomatik Per'i satın alır; başarılıysa kalıcı olarak açılır. */
export async function buyAutoPer(): Promise<void> {
  if (!TEST_MODE) throw Object.assign(new Error("storeSoon"), { code: "storeSoon" });
  await wait(600);
  try {
    localStorage.setItem(KEY_AUTO_PER, "1");
  } catch {
    /* depolama yoksa yalnızca bu oturumda açık kalır */
  }
}

/**
 * Satın alımları geri yükle (App Store zorunluluğu): mağazadaki
 * tüketilmeyen ürünleri (Otomatik Per) hesaba yeniden tanımlar. Gerçek mağaza
 * (RevenueCat) bağlanınca burası mağazadan sorgular; test modunda cihazdakini döndürür.
 */
export async function restorePurchases(): Promise<{ autoPer: boolean }> {
  if (!TEST_MODE) throw Object.assign(new Error("storeSoon"), { code: "storeSoon" });
  await wait(600);
  return { autoPer: ownsAutoPer() };
}

/** Paketin, en küçük paketin çip başı fiyatına göre yüzde kaç avantajlı olduğu (tam sayı). */
export function packSaving(p: ChipPack): number {
  const base = CHIP_PACKS[0].priceTry / CHIP_PACKS[0].chips;
  return Math.max(0, Math.round((1 - p.priceTry / p.chips / base) * 100));
}
