import { describe, expect, it } from "vitest";
import { AUTO_PER_PRODUCT, CHIP_PACKS } from "../src/economy/store";
import { AUTO_PER_ID, PRODUCT_CHIPS, findTx } from "../functions/src/purchaseCore";

// Gerçek mağaza: sunucudaki ürün → çip tablosu mağaza paketleriyle aynı olmalı; makbuz RevenueCat kaydında aranır
describe("mağaza satın alma doğrulaması", () => {
  it("sunucu ve istemci ürün tabloları aynı", () => {
    expect(PRODUCT_CHIPS).toEqual(Object.fromEntries(CHIP_PACKS.map((p) => [p.productId, p.chips])));
    expect(AUTO_PER_ID).toBe(AUTO_PER_PRODUCT.productId);
  });
  it("makbuz yalnızca doğru üründe ve işlem kimliğinde bulunur", () => {
    const sub = { subscriber: { non_subscriptions: { wordokey_cip_5k: [{ id: "rc1", store_transaction_id: "GPA.1234" }] } } };
    expect(findTx(sub, "wordokey_cip_5k", "GPA.1234")).not.toBeNull();
    expect(findTx(sub, "wordokey_cip_5k", "rc1")).not.toBeNull();
    expect(findTx(sub, "wordokey_cip_100k", "GPA.1234")).toBeNull();
    expect(findTx(sub, "wordokey_cip_5k", "GPA.9999")).toBeNull();
    expect(findTx({}, "wordokey_cip_5k", "GPA.1234")).toBeNull();
  });
});
