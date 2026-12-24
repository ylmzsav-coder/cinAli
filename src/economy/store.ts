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

import { Capacitor } from "@capacitor/core";
import { PRODUCT_CATEGORY } from "@revenuecat/purchases-capacitor";
import { CLOUD } from "../online/cloud";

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

/**
 * Gerçek mağaza (Google Play / App Store, RevenueCat üzerinden; kullanıcının isteği, 24.12.2026):
 * yalnızca mobil uygulamada, RevenueCat anahtarı tanımlıysa (GitHub variables `VITE_REVENUECAT_ANDROID_KEY`,
 * `VITE_REVENUECAT_IOS_KEY`) ve sunucu (Firebase) açıkken. Çipler cihazda değil sunucuda verilir: satın alma
 * bitince `confirmPurchase` makbuzu RevenueCat'ten doğrular, aynı makbuz ikinci kez çip vermez.
 */
const RC_KEY = (Capacitor.getPlatform() === "ios" ? import.meta.env.VITE_REVENUECAT_IOS_KEY : import.meta.env.VITE_REVENUECAT_ANDROID_KEY) as string | undefined;
export const REAL_STORE = Capacitor.isNativePlatform() && !!RC_KEY && CLOUD;

/** Geliştirme sunucusu ve test yapıları (GitHub Pages, debug APK) taklit mağaza kullanır (gerçek mağaza yoksa). */
export const TEST_MODE = !REAL_STORE && (import.meta.env.DEV || import.meta.env.VITE_TEST_STORE === "1");

export const purchasesAvailable = () => TEST_MODE || REAL_STORE;
export const adsAvailable = () => TEST_MODE;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const storeErr = (code: string) => Object.assign(new Error(code), { code });

let rcReady: Promise<typeof import("@revenuecat/purchases-capacitor").Purchases> | null = null;
/** RevenueCat'i bir kez kurar; hesap kimliği Firebase kimliğiyle aynıdır (sunucu doğrulaması bununla). */
function rc() {
  rcReady ??= (async () => {
    const { Purchases } = await import("@revenuecat/purchases-capacitor");
    const { currentUser } = await import("../online/cloud");
    const uid = (await currentUser()).uid;
    await Purchases.configure({ apiKey: RC_KEY!, appUserID: uid });
    return Purchases;
  })();
  rcReady.catch(() => { rcReady = null; });
  return rcReady;
}

/** Mağazadaki gerçek fiyatlar (yerel para birimiyle, ör. "₺39,99"); gerçek mağaza yoksa test fiyatları. */
export async function storePrices(): Promise<Record<string, string>> {
  if (!REAL_STORE) return Object.fromEntries([...CHIP_PACKS, AUTO_PER_PRODUCT].map((p) => [p.productId, p.testPrice]));
  const P = await rc();
  const { products } = await P.getProducts({ productIdentifiers: [...CHIP_PACKS.map((p) => p.productId), AUTO_PER_PRODUCT.productId], type: PRODUCT_CATEGORY.NON_SUBSCRIPTION });
  return Object.fromEntries(products.map((p) => [p.identifier, p.priceString]));
}

/** Mağazadan satın alır; işlem kimliğini döndürür. Oyuncu vazgeçerse "purchaseCancelled". */
async function realBuy(productId: string): Promise<string> {
  const P = await rc();
  const { products } = await P.getProducts({ productIdentifiers: [productId], type: PRODUCT_CATEGORY.NON_SUBSCRIPTION });
  if (!products[0]) throw storeErr("storeSoon");
  try {
    const r = await P.purchaseStoreProduct({ product: products[0] });
    return r.transaction.transactionIdentifier;
  } catch (e) {
    if ((e as { userCancelled?: boolean | null; code?: unknown }).userCancelled || String((e as { code?: unknown }).code) === "1") throw storeErr("purchaseCancelled");
    throw e;
  }
}

/** Satın alma; test modunda verilecek çip miktarını, gerçek mağazada sunucunun verdiği çipi döndürür. */
export async function buyPack(pack: ChipPack): Promise<{ chips: number; transactionId?: string }> {
  if (REAL_STORE) return { chips: pack.chips, transactionId: await realBuy(pack.productId) };
  if (!TEST_MODE) throw storeErr("storeSoon");
  await wait(600);
  return { chips: pack.chips };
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
  if (REAL_STORE) {
    const transactionId = await realBuy(AUTO_PER_PRODUCT.productId);
    const { call } = await import("../online/cloud");
    await call("confirmPurchase", { productId: AUTO_PER_PRODUCT.productId, transactionId });
  } else {
    if (!TEST_MODE) throw storeErr("storeSoon");
    await wait(600);
  }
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
  if (REAL_STORE) {
    const P = await rc();
    const { customerInfo } = await P.restorePurchases();
    const tx = customerInfo.nonSubscriptionTransactions.find((x) => x.productIdentifier === AUTO_PER_PRODUCT.productId);
    if (!tx) return { autoPer: ownsAutoPer() };
    const { call } = await import("../online/cloud");
    await call("confirmPurchase", { productId: AUTO_PER_PRODUCT.productId, transactionId: tx.transactionIdentifier, restore: true });
    try { localStorage.setItem(KEY_AUTO_PER, "1"); } catch { /* yalnızca bu oturum */ }
    return { autoPer: true };
  }
  if (!TEST_MODE) throw storeErr("storeSoon");
  await wait(600);
  return { autoPer: ownsAutoPer() };
}

/** Paketin, en küçük paketin çip başı fiyatına göre yüzde kaç avantajlı olduğu (tam sayı). */
export function packSaving(p: ChipPack): number {
  const base = CHIP_PACKS[0].priceTry / CHIP_PACKS[0].chips;
  return Math.max(0, Math.round((1 - p.priceTry / p.chips / base) * 100));
}
