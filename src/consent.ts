/**
 * Gizlilik Politikası ve Hizmet Şartları onayı: giriş kaydından sonra, oyuna başlamadan
 * önce bir kez sorulur. Metinler önemli ölçüde değişirse CONSENT_VERSION artırılır ve
 * herkese yeniden sorulur.
 */
const KEY = "wordokey.legalConsent";
export const CONSENT_VERSION = "2026-12-09";

export function hasConsent(): boolean {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null")?.v === CONSENT_VERSION;
  } catch {
    return false;
  }
}
export function acceptConsent() {
  try {
    localStorage.setItem(KEY, JSON.stringify({ v: CONSENT_VERSION, at: new Date().toISOString() }));
  } catch {
    /* depolama kapalı: oturum boyunca yeniden sorulmaz */
  }
}
