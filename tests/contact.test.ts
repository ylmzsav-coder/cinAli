import { describe, expect, it } from "vitest";
import { containsContact, containsPhone, containsSocial } from "../functions/src/contact";
import { checkText } from "../src/feed";

describe("Akış: iletişim bilgisi engeli", () => {
  it("telefon numaraları engellenir", () => {
    for (const s of [
      "0532 123 45 67", "05321234567", "5321234567", "+90 532 123 45 67", "0090 532 123 4567",
      "beni ara 0 (532) 123-45-67", "532.123.45.67", "0212 345 67 89", "+49 151 2345 6789", "1234567890",
    ]) expect(containsPhone(s), s).toBe(true);
  });
  it("sosyal medya hesabı ve e-posta engellenir", () => {
    for (const s of [
      "instagram: ali_veli", "Instagram'dan yaz", "insta ali", "instadan bak", "tiktok hesabım", "Tik Tok",
      "whatsapp", "WhatsApptan yaz", "telegram", "ig: aliveli", "fb: ali", "@aliveli34", "ali@gmail.com",
      "ali (at) gmail nokta com", "facebook", "snapchat", "youtube kanalım", "discord",
    ]) expect(containsSocial(s), s).toBe(true);
  });
  it("oyun yazıları engellenmez", () => {
    for (const s of [
      "Bugün 600 çip kazandım!", "4 oyunda 4 galibiyet, %100", "KALEM kelimesi 57 puan", "Word 101 Masa 2 10.000 çip",
      "Sosyete'ye çıktım 🎉", "anında açtım", "instant win", "Saat 21:30'da düello var mı?", "2026 yılı", "ABC per'i yaptım",
      "Kim oynar? 100 - 1.000 masası", "Facelift değil, kelime",
    ]) expect(containsContact(s), s).toBe(false);
  });
  it("Akış paylaşımında ve yorumda uyarı verir", () => {
    expect(checkText("numaram 0532 123 45 67", 280)).toBe("contact");
    expect(checkText("insta: aliveli", 200)).toBe("contact");
    expect(checkText("İyi oyunlar!", 280)).toBe("ok");
  });
});

describe("Masa sohbeti: bağlantı ve iletişim bilgisi engeli", () => {
  it("uyarı döner, oyun mesajlarına dokunmaz", async () => {
    const { chatBlockNote } = await import("../src/chatFilter");
    expect(chatBlockNote("0532 123 45 67 ara")).toBeTruthy();
    expect(chatBlockNote("instagram: ali")).toBeTruthy();
    expect(chatBlockNote("www.site.com")).toBeTruthy();
    expect(chatBlockNote("İyi oyunlar, 500 çip kazandım")).toBeNull();
  });
});

describe("Oyuncu adı: telefon ve sosyal medya olamaz", () => {
  it("sunucu Misafir adı verir, normal ad kalır", async () => {
    const { cleanName } = await import("../functions/src/profanity");
    for (const n of ["05321234567", "@aliveli", "insta ali", "ig: ali", "whatsapp"]) expect(cleanName(n, "abc123", "tr"), n).toMatch(/^Misafir \d{4}$/);
    expect(cleanName("Yılmaz", "abc123", "tr")).toBe("Yılmaz");
    expect(cleanName("Ali 34", "abc123", "tr")).toBe("Ali 34");
  });
});
