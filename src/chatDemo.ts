import { CLOUD } from "./online/cloud";

/**
 * Bilgisayara karşı oyunda sohbet yoktur: karşıda okuyacak kimse olmaz (yayın öncesi denetim, 02.01.2027). Çevrimiçi masada
 * (chat kanalı varken) açılır. Testler ve deneme için cihazda açılabilir: localStorage "wordokey.chatDemo" = "1".
 */
export const chatDemo = (): boolean => { try { return localStorage.getItem("wordokey.chatDemo") === "1"; } catch { return false; } };

/** Odada sohbet var mı: sunucu açıksa oda kuralı geçerli, değilse masa bilgisayara karşıdır. */
export const roomHasChat = (): boolean => CLOUD || chatDemo();
