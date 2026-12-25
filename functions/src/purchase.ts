/**
 * Gerçek mağaza satın almaları (Google Play / App Store, RevenueCat üzerinden; kullanıcının isteği, 24.12.2026).
 *
 * Uygulama satın almayı bitirince `confirmPurchase` çağrılır. Sunucu makbuzu RevenueCat'ten (REST API, gizli anahtar
 * `REVENUECAT_SECRET_KEY`, GitHub secret → functions/.env) doğrular: işlem bu oyuncuya ait mi, ürün doğru mu.
 * Doğruysa çip kumbaraya eklenir; aynı makbuz ikinci kez çip vermez (`purchases/{işlem}` kaydı).
 * Otomatik Per tek seferlik üründür: `users/{uid}.autoPer = true` (geri yüklemede yeniden açılır, çip verilmez).
 */
import { createHash } from "node:crypto";
import { FieldValue } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { WalletDoc, applyTx, db, fail, uidOf, walletRef } from "./common";

import { AUTO_PER_ID, PRODUCT_CHIPS, findTx } from "./purchaseCore";
export { AUTO_PER_ID, PRODUCT_CHIPS, findTx };

async function rcSubscriber(uid: string): Promise<unknown> {
  const key = process.env.REVENUECAT_SECRET_KEY;
  if (!key) fail("storeSoon");
  const res = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(uid)}`, { headers: { Authorization: `Bearer ${key}` } });
  if (!res.ok) fail("receiptInvalid");
  return res.json();
}

export const confirmPurchase = onCall(async (req) => {
  const uid = uidOf(req);
  const productId = String(req.data?.productId ?? "");
  const transactionId = String(req.data?.transactionId ?? "").slice(0, 200);
  const chips = PRODUCT_CHIPS[productId];
  if ((!chips && productId !== AUTO_PER_ID) || !transactionId) fail("badRequest", {}, "invalid-argument");
  const tx = findTx(await rcSubscriber(uid), productId, transactionId);
  if (!tx) fail("receiptInvalid");
  const ref = db.collection("purchases").doc(createHash("sha1").update(`${productId}|${transactionId}`).digest("hex"));
  return db.runTransaction(async (t) => {
    const used = await t.get(ref);
    if (productId === AUTO_PER_ID) {
      // Tek seferlik ürün: başka hesaba aktarılamaz; aynı hesapta geri yükleme serbest
      if (used.exists && used.data()?.uid !== uid) fail("receiptUsed");
      if (!used.exists) t.set(ref, { uid, productId, at: FieldValue.serverTimestamp(), sandbox: !!tx.is_sandbox });
      t.set(db.collection("users").doc(uid), { autoPer: true }, { merge: true });
      return { ok: true, autoPer: true };
    }
    if (used.exists) fail("receiptUsed");
    const w = (await t.get(walletRef(uid))).data() as WalletDoc | undefined;
    if (!w) return fail("noWallet");
    t.set(ref, { uid, productId, chips, at: FieldValue.serverTimestamp(), sandbox: !!tx.is_sandbox });
    const v = applyTx(t, uid, w, chips, "satin-alma", productId);
    return { ok: true, balance: v.balance };
  });
});
