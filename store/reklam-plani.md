# Reklam ve tanıtım planı (kullanıcının isteği, 27.12.2026)

Sıra: 1) Firebase ve çevrimiçi oyun açık → 2) Play Store sayfası → 3) 2–4 hafta ücretsiz tanıtım → 4) küçük bütçeli ücretli reklam.

## Ücretsiz
- TikTok, Instagram Reels, YouTube Shorts: haftada 3–4 kısa video (senaryolar aşağıda).
- Facebook okey / tavla grupları: kural izin veriyorsa kısa tanıtım ve davet bağlantısı.
- Davet ödülü (oyunda var): arkadaşa 380, davet edene 190 çip.
- Tanıdıklardan dürüst Play yorumu.

## Ücretli
- Google Ads "Uygulama kampanyası" (Play yüklemesi için): günde birkaç yüz TL ile 1–2 hafta dene; yükleme başı
  maliyeti ve 1. / 7. gün geri dönen oyuncuyu ölç; iyi gideni büyüt, kötüsünü kapat. Güncel fiyat kampanya açılırken
  Google'ın tahmininden görülür.
- Sonra aynı yöntemle Meta (Instagram/Facebook) ve TikTok reklamları.
- Küçük okey / tavla YouTuber ve TikTok hesapları (10–50 bin takipçi): uygun ücret ya da çip hediyesi karşılığı tanıtım.

## Hangi reklamdan geldi? (ölçüm, oyunda hazır)
Her reklama ayrı bağlantı verilir; oyun ilk açılışta kaynağı kaydeder (`src/attribution.ts`):
- Web: `https://ylmzsav-coder.github.io/cinAli/?utm_source=tiktok&utm_campaign=ucak-video`
- Play: `https://play.google.com/store/apps/details?id=com.wordokey.oyun&referrer=utm_source%3Dtiktok%26utm_campaign%3Ducak-video`
  (Play yükleme kaynağı Install Referrer ile okunur.)
Firebase açılınca kaynak sunucuya da yazılır; yönetici panelinde kaynaklara göre oyuncu sayısı görülür (hatırlatma listesi).
Google Ads kampanyaları Play Console ile bağlanınca Google kendi ölçümünü de yapar.

## Kısa video senaryoları (dikey 1080 × 1920, 15–30 sn)
1. **UÇAK › UÇ › AK (15 sn):** "UÇAK kelimesini ikiye böl…" yazısı; taşlar ayrılır, UÇ ve AK çıkar; son: "Türkçenin
   güzelliği! Word Uzay Okey'de keşfet". Müzik hafif. (Hazır: `store/video/kelimelerin-gucu-tr.mp4`, özgün sentez müzikli; telifsiz.)
2. **Adının kök değeri (20 sn):** ekrana bir ad yazılır (örnek: AYŞE), harflerin kalem hareketleri sayılır, kök değeri
   çıkar. Son: "Senin adının sayısı kaç? Yorumlara yaz!" (yorum ve paylaşım getirir). (Hazır: `store/video/adinin-kok-degeri-tr.mp4`, 36 sn: ET ile nasıl sayılır, YILMAZ = 16 › 7, Uzay 6'lısı; kart: `store/gorseller/tr/tanitim-kart-7_uzay-6lisi.png`.)
3. **101 Okey'de okey değiştirme (20 sn):** masadaki okeyin yerine kırmızı 12 konur, okey ele gelir. "Bunu biliyor
   muydun?" başlığı.
4. **8 oyun tek uygulamada (15 sn):** Okey, 101, Tavla, Pişti, Batak, Word Okey, Uzay, Çiftetelli (sonunda Kelimelerin Kök Değeri) hızlı geçişle; son: "Tanış,
   sohbet et, oyna!" (⚡ çevrimiçi açılınca).
5. **Tavla son zar (15 sn):** kritik an, mars ile kazanma; "Sen olsan hangi pulu oynardın?".
6. **Günlük çip yağmuru (10 sn):** ekranda çip yağar; "Her gün ücretsiz çip".
Her videonun açıklamasına o videoya özel bağlantı (utm_campaign = video adı) konur.
