/**
 * Masa sohbeti: bağlantı, telefon numarası, sosyal medya / mesajlaşma hesabı ve e-posta gönderilemez
 * (sunucu da aynı denetimi yapar: functions/src/chat.ts). Engellenirse gösterilecek uyarı döner.
 */
import { containsLink } from "../functions/src/profanity";
import { containsContact } from "../functions/src/contact";
import { tk } from "./i18n";

export function chatBlockNote(text: string): string | null {
  if (containsLink(text)) return tk("err.noLinks");
  if (containsContact(text)) return tk("err.noContact");
  return null;
}
