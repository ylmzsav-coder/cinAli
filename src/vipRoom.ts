import { VIP_ROOM_OPEN } from "./economy/config";
import { isOwner } from "./economy/wallet";

/**
 * VIP Oda bu cihazda açık mı: hizmetteyse herkese; geçici olarak kapalıyken yalnızca
 * sahip modunda (deneme için) ve otomatik testlerde (wordokey.vipOpen) açılır.
 */
export function vipRoomOpen(): boolean {
  if (VIP_ROOM_OPEN || isOwner()) return true;
  try {
    return localStorage.getItem("wordokey.vipOpen") === "1";
  } catch {
    return false;
  }
}
