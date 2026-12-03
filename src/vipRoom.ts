import { VIP_ROOM_OPEN } from "./economy/config";

/**
 * VIP Oda bu cihazda açık mı: hizmetteyse herkese; geçici olarak kapalıyken yalnızca
 * otomatik testlerde (wordokey.vipOpen). Kapalıyken menüde onun yerinde Kelime Düellosu durur.
 */
export function vipRoomOpen(): boolean {
  if (VIP_ROOM_OPEN) return true;
  try {
    return localStorage.getItem("wordokey.vipOpen") === "1";
  } catch {
    return false;
  }
}
