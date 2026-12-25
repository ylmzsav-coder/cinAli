// Satın alma: Firebase'e bağlı olmayan saf yardımcılar (testler firebase-admin kurulmadan da çalışsın)

/** Ürün → çip (istemcideki CHIP_PACKS ile aynı; tests/purchase.test.ts denetler). */
export const PRODUCT_CHIPS: Record<string, number> = {
  wordokey_cip_1k: 1_000,
  wordokey_cip_5k: 5_000,
  wordokey_cip_15k: 15_000,
  wordokey_cip_30k: 30_000,
  wordokey_cip_50k: 50_000,
  wordokey_cip_100k: 100_000,
};
export const AUTO_PER_ID = "wordokey_otomatik_per";

export interface RcTx { id?: string; store_transaction_id?: string; is_sandbox?: boolean }

/** RevenueCat'te bu oyuncunun bu ürün için yaptığı işlemi bulur (yoksa null). */
export function findTx(subscriber: unknown, productId: string, transactionId: string): RcTx | null {
  const list = ((subscriber as { subscriber?: { non_subscriptions?: Record<string, RcTx[]> } })?.subscriber?.non_subscriptions?.[productId]) ?? [];
  return list.find((x) => x.store_transaction_id === transactionId || x.id === transactionId) ?? null;
}

