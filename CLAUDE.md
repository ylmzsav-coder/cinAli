# Word Okey (Cin Ali) — çalışma notları

Bu dosya her yeni oturumun başında okunur.

## Çalışma kuralları
- Kullanıcıya her zaman **Türkçe** cevap ver.
- Her değişiklikten sonra `main` dalına commit ve push yap, ardından linkleri ver:
  - Web: https://ylmzsav-coder.github.io/cinAli/
  - APK: https://github.com/ylmzsav-coder/cinAli/actions/runs/<çalışma-no> (Artifacts)
- Hız için: küçük değişikliklerde yalnızca ilgili testleri çalıştır (tüm E2E parçaları yalnızca büyük
  değişikliklerde: oyun kuralları, yeni oyun, ortak ekranlar). Push'tan sonra GitHub derlemesini bekleme;
  linkleri hemen ver (APK linki için çalışma numarasını `gh run list --commit <sha>` ile al), hata çıkarsa
  sonraki mesajda bildir.
- **Oturum başında test durumu (kullanıcının isteği, 23.12.2026):** her oturumun ilk cevabından önce GitHub'daki son
  "Otomatik testler" ve "Yayınla (GitHub Pages)" çalışmalarına bak (`gh api "repos/ylmzsav-coder/cinAli/actions/runs?per_page=20"`; Pages yayını bozulursa web eski sürümde kalır, 24–25.12.2026'da böyle oldu); başarısızsa
  kullanıcıya söyle ve düzelt (kullanıcı hata e-postalarını gözden kaçırabilir).
  İlk cevabın başında tek satır "🌙 Gece denetimi: …" yaz (kullanıcının isteği, 24.12.2026): gece görevi
  (her gece 03:17, `trig_012rVqH9vFSbQy7B1dNXUnMu`, oturum `session_012A7XBqkYGDTfNKmXgAzNNy`) sonucunu o oturuma yazar;
  `list_events` (kinds: assistant) ile oradaki son "Günlük test denetimi" cevabını oku, okunamazsa GitHub'daki son test sonucunu yaz.
- Bu depo **herkese açıktır**: kişisel bilgi (doğum tarihi, doğum yeri, e-posta parolası vb.) ve kullanıcının kişisel inanç notları depoya yazılmaz. Gizli bilgiler yalnızca GitHub secrets'ta durur.
- Telifli görsel kullanılmaz; simgeler özgün SVG olarak çizilir.
  İstisna (kullanıcının onayı, Aralık 2026): Pişti kâğıt yüzleri kamu malı (CC0) klasik destedir —
  Dmitry Fomin, "English pattern playing cards deck", Wikimedia Commons (`public/cards/`, lisans notu `LISANS.txt`).
  Atatürk portresi (1932, kamu malı; Wikimedia Commons "Ataturk1930s.jpg", `public/ataturk/`, lisans notu `LISANS.txt`;
  kullanıcının isteği, Aralık 2026) Kök sayfasındaki "Atatürk ve 19" kartında (kart ve "19'un sırları" 22.12.2026'da
  şimdilik gizlendi: `SHOW_19_CARDS = false`, `src/ui/WordNumber.tsx`).
  Yalnızca lisansı açıkça CC0 / kamu malı olan görsel bu yolla eklenir.
- APK'yı kullanıcının kuzeni indirir; sormadan herkese açık sürüm (release) oluşturulmaz.
- **Word 101 sayı düzeni (19'un katları) korunur:** deste 76 taş (74 harf + 2 joker = 19 × 4), herkese 19 taş
  dağıtılır (19 × 1), dağıtımdan sonra destede 38 taş (19 × 2; ilk başlayan da oyuna taş çekerek başlar),
  hamle süresi 38 saniye (19 × 2; kullanıcının isteğiyle tüm masalarda 57 → 38). Bu sayılar ve destedeki harf adetleri kullanıcının onayı olmadan değiştirilmez;
  deste önerilerinde taş eklemek yerine harf değiştirme (toplam 76 kalacak şekilde) önerilir.
- **Word 101 destesinde C vardır (2 taş):** kullanıcının isteğiyle eklendi (Aralık 2026); 29 harfin hepsi destede.
  Karşılığında V, Ş, Z birer azaltıldı ve F 2'ye çıktı (alfabe per'i ABCÇDEF için A–F'den en az 2'şer taş).
- **Alfabe per'i:** yalnızca A ile başlayan sıralı harfler (ABC … ABCÇDEF), en az 3, en çok 7 taş; ortadan başlayan
  dizi (EFGĞHIİ) per değildir. Word Okey destesinde F 1 → 4, K 8 → 5 yapıldı (FFF/FFFF per'i için; toplam 104).
- **Bilgisayar kendi sistemiyle oynar (kullanıcının kararı, Aralık 2026):** yalnızca kelimelerle oynar; aynı harf (KKK)
  ve alfabe (ABC) per'lerini kendisi kurmaz, uzatmaz, bunlara öncelik verilmez. Bu per'ler yalnızca oyuncular içindir.
- **Hediye çip (kullanıcının kararı, Aralık 2026):** 10 oyundan önce eski destek (bakiye 25'in altına düşünce 12 saat
  sonra 100 çip); 10 oyundan sonra yalnızca günlük çip yağmuru (bakiye 100'ün altında, günde bir kez: Sosyete 400,
  Fifty Cent 300, Çarli 200, Çayhane 100). İkisi birlikte verilmez.
- **Pişti ve başarı oranı listesi (kullanıcının kararı, Aralık 2026):** Pişti tek masa (giriş 25, kazanana 50), yalnızca
  yazılı sohbet. Pişti oyunları profile, başarı oranına ve kazanılan çipe işlenir; ama profilinde **en çok oynadığı oyun
  Pişti** olan oyuncu "Başarı oranı en yüksekler" listesine giremez (`src/favorite.ts`, sunucuda `users.byGame`).
- **Tavla ve başarı oranı listesi (kullanıcının kararı, Aralık 2026):** tek masa (giriş 100, kazanana 200; önce 25 → 50 idi),
  yalnızca yazılı sohbet. Tavla oyunları profile, başarı oranına ve kazanılan çipe işlenir; Tavla oyuncuları
  "Başarı oranı en yüksekler" listesine **girebilir** (kullanıcının isteği, 21.12.2026; önce giremiyordu, `rateListAllowed`,
  `src/favorite.ts`). "En çok çip kazananlar" listesinde oyun sınırı yok. Ana menüde
  Pişti'nin yanında (Kelimelerin Kök Değeri sol sütuna, liderlik düğmelerinin altına uzun şerit olarak taşındı).
  Şimdilik cihazda bilgisayara karşı oynanır (`src/tavla/engine.ts`).
  Tavla hamle süresi 57 sn (19 × 3; kullanıcının isteği, `TAVLA_TURN_SECONDS`); diğer masalar 38 sn.
- **Rakibin hamlesi izlenebilir olmalı (kullanıcının isteği, 02.01.2027):** Tavla'da rakip pulu bir kez hafifçe kalkıp yavaşça kayar (yanıp sönmez, beklemez);
  kalktığı yerde kesik daire, gelen pulda sarı halka kalır (`BOT_MS`, `LIFT_MS`, `SLIDE_MS`, `src/ui/Tavla.tsx`). Çift atınca da iki zar görünür (dört değil). Kırılan pul ortaya fırlar, çubuk kırmızı yanar, "KIRIK" yazar; ne yapılacağı ipucunda söylenir. Tavla sesleri (zar, pul, kırma, toplama) ElevenLabs ile üretildi (`public/audio/tavla-*.m4a`, `tavlaSound`, `src/feedback.ts`); API anahtarı depoya yazılmaz.
  Oyun bitince yeni oyun kendiliğinden başlamaz (sayaç yok), yalnızca "Tekrar oyna" ile (bütün oyunlar).
  Pul, zarların toplamıyla tek seferde oynatılabilir (4-3'te 7 hane; çiftte 4 zara kadar; ara haneler kurala uygunsa; `reach`, `moveTo`, `src/tavla/engine.ts`).
  Okey ve 101 Okey'de bilgisayar 1 sn'de çeker, 1,5 sn'de atar; son atılan taş sarı çerçevelidir (`just-thrown`, `src/ui/NumOkey.tsx`). Bu süreler kısaltılmaz.
- **Okey ve 101 Okey (kullanıcının kararı, Aralık 2026):** ana menüde Word 101 Masa 1 ve Masa 2 düğmelerinin yerinde
  rakamlı (bildiğimiz) Okey ve 101 Okey; 4 kişi, masalar 100 / 1.000 / 5.000, kazanana giriş × 4, hamle 38 sn, yazılı ve sesli sohbet.
  Masada karşıdaki oyuncu üst çubukta ortada; sohbet ve mikrofon sağda, çıkışın yanında.
  Arkadaşa oyun isteği listesinde son eklenen oyunlar da var (Pişti, Tavla, Batak, Okey, 101 Okey).
  101 Okey'de okey değiştirme var: açmış oyuncu masadaki okeyin yerine geçtiği taşı koyup okeyi alır; taş pere sürüklenerek de işlenir (kullanıcının isteği, 26.12.2026; `swapOkey`, `layOnto`). Okey ıstakası 2 × 13 = 26 yuva; 101 Okey ıstakası 2 × 15 = 30 yuva (21 taş için; kullanıcının isteği, 24.12.2026). Şimdilik cihazda bilgisayarlara karşı
  (`src/okey/engine.ts`, `src/ui/NumOkey.tsx`). Word 101 kodu duruyor; menü düğmeleri ve arkadaşa oyun isteği kaldırıldı,
  sunucu yeni Word 101 masası açmaz, Word 101 testleri silindi (kullanıcının kararı, 24.12.2026).
- **Odalarda 2 masa (kullanıcının kararı, Aralık 2026):** Çayhane, Çarli, Uzay ve Çiftetelli'de en yüksek girişli masa
  kaldırıldı: Çayhane 25 / 50, Çarli 100 / 250, Uzay 100 / 250, Çiftetelli 100 / 250. Kaldırılan Word Okey masalarının
  tanımları kayıtlı oyunlar için duruyor (`RETIRED_TABLES`, `src/economy/tables.ts`); lobide ve kurallar tablosunda gösterilmez.
- **Çarli sohbet (kullanıcının isteği, 23.12.2026):** Çarli masaları ve özel odaları da yazılı + sesli sohbetli (`chat: true`,
  `isVoiceType`, `firestore.rules`); Çayhane'de serbest sohbet yok.
- **Fifty Cent sesli sohbet (Aralık 2026):** Fifty Cent masaları ve özel odaları yazılı + sesli sohbetli
  (`isVoiceType` ve `firestore.rules` listesi aynı tutulur). Sesli sohbet simgesi her yerde 🎤 emojisi (`src/ui/MicIcon.tsx`).
- **Yaş kuralları (kullanıcının kararı, 25.12.2026):** 15 yaş altı oyuna giremez; 18 yaş altı sohbete katılamaz ve akışta
  yorum yazamaz (Akış ve Kök sayfası), ama paylaşır ve beğenir (`src/age.ts`, `Feed.tsx`, `WordNumSocial.tsx`; sunucuda `feedComment`, `wordNumComment` → `commentAdultOnly`).
- **Kelimelerin Gücü kartları (kullanıcının isteği, 25.12.2026):** Kök sayfasındaki "Kelimelerin Gücü" sayfasında kullanıcının
  kartları; kartlar uygulamaya gömülü değil, web'den çekilir: `public/power/cards.json` (yeni kart en üste: id, title, img, date = paylaşım tarihi YYYY-AA-GG; her kartta tarih olur, kullanıcının isteği 26.12.2026) ve
  resim `public/power/<id>.jpg` (1080 × 1350, özgün tasarım). Pages yayınından sonra web'de ve APK'da mağaza güncellemesi olmadan görünür. Kartlar Ana Akış'ta da görünür (Yılmaz Savaş adıyla, Beğen | Yorum | Paylaş; beğeni/yorum Gücü sayfasıyla ortak; `src/ui/powerCards.tsx`); kendi paylaşımında "İstek at" yerine Paylaş (kullanıcının isteği, 26.12.2026). O FM kartı her zaman en üstte, en büyük numarayla durur; yeni kartlar onun altına eklenir (`pinTop`, kullanıcının isteği, 31.12.2026). En üstte sabit kartlar, bu sırayla: O FM, İLLERİN MEŞHURLARI, UZAY 13'lüsü, AUDİ 10'u, IŞIĞIN 7 RENGİ, LÜKS 5'lisi; kart eklense de silinse de yerleri değişmez (`PINNED_TOP`, `pinTop`; kullanıcının isteği, 01.01.2027; önce UZAY 74 numaradaydı). Yeni kartlar bu altısının altına eklenir. Kartlar numaralı: resmin sağ üst köşesinde kırmızı yuvarlakta beyaz rakam, en alttaki kart 1, yukarı doğru artar (kullanıcının isteği, 28.12.2026; sayfadaki sıra = `cards.json` sırası). Kartların alt yazısı "Kelimelerin Gücü sayfası · Word Uzay Okey · Yılmaz Savaş" (yeni kartlar da böyle; kullanıcının isteği, 29.12.2026). Kartların üstündeki "√ KELİMELERİN GÜCÜ" logosu çim yeşili zemin, turuncu yazı (tüm kartlar ve yeni kartlar; nefti yeşil koyu kaldı; kullanıcının isteği, 30.12.2026). Gücü sayfasında resme dokununca tam ekran büyür (kullanıcının isteği, 29.12.2026). Kök sayfasındaki Kelimelerin Gücü düğmesinin sağında kıpırdayan kırmızı ok var, yazısı beyazdan kırmızıya yanıp söner (İzle kazan gibi); düğme olduğu belli olsun (29.12.2026). Ana menüdeki Kelimelerin Kök Değeri düğmesi sade: ok yok, yazı yanıp sönmez (fazla parlıyordu; kullanıcının isteği, 30.12.2026).
- **Kart harf stili (kullanıcının isteği, 31.12.2026):** Kelimelerin Gücü kartlarında (eski ve yeni) "Nasıl hesaplanır?" bölümü Kök sayfasındaki
  çizimle aynı stildedir: hareketler ayrık ve her biri ayrı renkte, çizgilerin üstünde numara yok (kullanıcının isteği, 01.01.2027; 33 kartta silindi), altında harf ve kırmızı sayı ("D = 2"). Renkli çizimin yanında ayrıca büyük siyah harf olmaz (kullanıcının isteği, 01.01.2027; UZAY 13'lüsü'nden silindi). Yeni kart
  hazırlarken `tools/power-kart/harfler.mjs` (`harfSvg`) kullanılır; hazır resme uygulamak için `tools/power-kart/nasil.mjs`; listeden kelime çıkınca/eklenince kart `tools/power-kart/liste.mjs` ile baştan çizilir. Resim değişince dosya adındaki sürüm artırılır.
- **Kart satır numaraları (kullanıcının isteği, 01.01.2027):** Kelimelerin Gücü kartlarında soldaki sıra numarası sütunu UZAY 13'LÜSÜ'ndeki gibi **yeşil zemin üstüne beyaz rakam**dır (ince açık kenarlı yeşil yuvarlak). Bütün kartlar böyle yapıldı; yeni kartlar da bu düzende hazırlanır (`tools/power-kart/liste.mjs` varsayılanı). İstisna: UZAY 13'lüsü kartı 02.01.2027'de kullanıcının isteğiyle beyaz yuvarlak, siyah rakam; satırlar çok koyu zemin, hesap turuncu; dip not (baş harfler, SONSUZLUK) silindi, altına "Bu hesap yapay zekâ (Claude) tarafından bilgisayarla yapılmıştır: (1/9)¹²" yazıldı. AUDİ 10'u kartında da (02.01.2027) 1–9 beyaz yuvarlak siyah rakam, 10 kırmızı yuvarlak beyaz rakam.
- **Kart başlığında kesme işaretinden sonrası küçük harf (kullanıcının isteği, 01.01.2027):** TELE 4'ü, UZAY 13'lüsü, DENİZ 19'u, KARTOPU 7'si (4'Ü değil). Kartın resmindeki başlık ve `cards.json` başlığı böyle; yeni kartlar da (`liste.mjs`'te `baslik[1]` küçük harfle yazılır).
- **Kart satır hesabı (kullanıcının isteği, 01.01.2027):** toplamı 10'u geçmeyen kelimelerde doğrudan "= 9" yazılmaz; harflerin çizgi sayıları yazılır: "= 3 + 3 + 2 + 1 =" ⑨ (bütün kartlar ve yeni kartlar; `liste.mjs` varsayılanı). Toplam 10'dan büyükse ara adım da yazılır: "= 17 › 1 + 7 =" ⑧, "= 17 › ⑧" olmaz.
- **Kök sayısı 1'den 10'a kadardır (kullanıcının kararı, 31.12.2026; önce 1–9 idi):** toplamı 10, 19, 28, 37 … olan kelimeler **10**'da kalır, 1'e inmez
  (19 → 1 + 9 = 10). Uygulama (`digitalRoot`, `src/strokes.ts`), kartlar ve kart araçları bu kurala uyar.
- **Batak (kullanıcının isteği, 31.12.2026):** ana menüde Kelimelerin Kök Değeri şeridi ikiye bölündü: solda Batak (Tavla'nın altında, akçaağaç yüzey; Tavla, Pişti ve Batak düğmelerinin dış kenarı Okey düğmesi gibi çıtalı: Tavla ve Pişti koyu yeşil, Batak siyah; 01.01.2027: önce Tavla kırmızı, Pişti mavi idi),
  sağda Kök Değeri (küçük harf yazı). Batak ihaleli ve tekli: 4 kişi, 13'er kâğıt, ihale en az 4 (herkes pas derse dağıtan 4 alır),
  ihaleyi alan kozu seçer; renk izleme ve yükseltme zorunlu, renk yoksa koz zorunlu, koz açılmadan kozla başlanmaz. Sayı: ihaleyi alan
  çıkarırsa aldığı el, batarsa −ihale; diğerleri aldığı el. 4 el oynanır. Tek masa giriş 100, kazanana 400 (`BATAK_STAKES`), hamle 38 sn,
  yazılı sohbet. Karşıdaki oyuncu üst çubukta, Koz ile Sohbet'in ortasında; eldeki kâğıtlar büyük ve geniş (ekran yüksekliğinin %30'u), yerdeki kâğıtlar %22 ve birbirini kapatmayacak kadar açık. Biten elde kazanan kâğıt parlar, kâğıtlar eli alan oyuncuya uçar, yanında "+1" ve altta "… eli aldı" yazar (kullanıcının isteği, 02.01.2027; `TRICK_SHOW_MS`). Kâğıt Pişti'deki gibi parmakla ortaya sürüklenerek ya da iki dokunuşla atılır (kullanıcının isteği, 31.12.2026). Kurallar sayfasında maddesi ve masa satırı var; arkadaşa oyun isteğinde seçilir. Çevrimiçi masası hazır (kullanıcının isteği, 31.12.2026; Pişti gibi: `src/batak/view.ts`, `functions/src/games.ts`; masalar `batak100` ve
  4 kişilik arkadaş odası `batakozel100`, boş koltuklara bilgisayar oturur; bekleyen oyun (36 saat) yok); Firebase açılana kadar cihazda
  bilgisayarlara karşı oynanır (`src/batak/engine.ts`, `src/ui/Batak.tsx`). Toplam 8 oyun (Word Okey, Okey, 101 Okey,
  Tavla, Pişti, Batak, Uzay, Çiftetelli; Kelimelerin Kök Değeri oyun sayılmaz; kullanıcının sayımı, 31.12.2026).
- Firebase sunucu ayarları henüz girilmedi: "Firebase'e yayınla" adımı başarılı görünse de atlanır, çevrimiçi oyun kapalıdır.

- **Yayın öncesi düzeltmeler (kullanıcının isteği, 02.01.2027; yukarıdaki eski kararlarla çelişirse bu madde geçerlidir):**
  Ana menüde 8 oyun aynı düzende düğmedir (simge + ad, `GameIcon`, `src/ui/GameIcon.tsx`; ıstaka ve kâğıt çizimli eski düğmeler kalktı); Word Okey tek düğme,
  Çayhane / Çarli / Fifty Cent / Sosyete onun içindeki oda seçiminde. Hiçbir oyunda yeni oyun kendiliğinden başlamaz (9 sn sayaç kalktı), yalnızca "Tekrar oyna" ile;
  oyun sonu düğmeleri her oyunda "Tekrar oyna" ve "Ana menü". Çıkış tek düğme ("Teslim ol" kalktı); oyun içinde "Satın al" yok.
  Bilgisayar oyuncunun adının yanında robot simgesi (`BotTag`) durur. Sunucu kapalıyken sohbet, mikrofon, Facebook ve e-posta girişi gösterilmez
  (açılınca kendiliğinden gelir; denemek için `wordokey.chatDemo` = "1"); sohbet kuralları oyuna girişte değil, sohbet ilk açılınca sorulur.
  Her oyunun resimli rehberi vardır (`GameGuide`), ilk girişte bir kez açılır. Okey ve 101 Okey'de Seri/Çift diz ıstakanın yanında, deste sağda "At"ın yanında, gösterge ile okey taşı adıyla yan yana;
  Okey'de bitirme taşı ortadaki alana bırakılır. Batak'ta tek gösterge ("2 / 4 el"). Uzay ve Çiftetelli'de gezegen adları Türkçe, dizilen taş yeşil çerçeveli, joker iki oyunda da YILDIRIM.
  Kâğıt oyunlarının sesleri `public/audio/kagit-*.m4a`; kazanma ve kaybetme müziği bütün oyunlarda aynı (`useEndMusic`). Hitap "sen".
  Ekran boyutları: her ekran 568 × 320 telefondan 1920 × 950 bilgisayara kadar denendi. 1000 × 600 ve üstünde kök yazı boyutu büyür (`src/styles.css` sonundaki
  "Ekran boyutları" bölümü); yeni ölçüler px yerine rem ile yazılır ki bilgisayarda da büyüsün.

## Firebase kurulunca yapılacaklar ve diğer hatırlatmalar (hatırlatma listesi)
Kullanıcının isteği (Aralık 2026): her oturumun ilk cevabında bu listeyi kısaca hatırlat. Kullanıcı bir maddeyi
yaptığını söyleyince o maddeyi listeden sil (commit + push). Liste boşalınca bu bölümü tamamen kaldır; hatırlatma biter.
1. (Kullanıcı) Firebase projesini kur ve Blaze (kullandıkça öde) planına geçir; Cloud Functions için gerekli.
2. (Kullanıcı) GitHub'a gir: secret `FIREBASE_SERVICE_ACCOUNT`, Android için `GOOGLE_SERVICES_JSON`; variables
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`,
   `VITE_FIREBASE_STORAGE_BUCKET` (README "Sunucu (Firebase)" bölümü).
3. (Claude) Davet ödülünü sunucuya taşı: davet eden her arkadaş için yalnızca bir kez, arkadaş gerçekten oyuna
   girince 190 çip alsın (arkadaşa verilen 380'in yarısı; kullanıcının isteği, 26.12.2026) (şimdi paylaşınca günde bir kez alıyor). Dikkat: Firebase açılınca cihazdaki davet ödülleri
   tamamen kapanır (`inviteRewardsOn = !CLOUD`, `src/invite.ts`); sunucu sürümü yazılmadan davet ödülü verilmez.
4. (Claude) Bütün oyunlar çevrimiçi olacak (kullanıcının kararı, Aralık 2026). Şimdilik yalnızca cihazda
   bilgisayara karşı oynananlar (Tavla, Okey, 101 Okey; Batak 31.12.2026'da bağlandı) başta olmak üzere her oyunu sunucuya bağla; hangilerinin
   eksik olduğunu kodda denetle.
5. (Claude) Sunucu testlerini (`npm run test:server`) ve çevrimiçi E2E testlerini çalıştır, çıkan hataları düzelt.
6. (Kullanıcı, kuzeni yardım edecek) Web adresi `worduzayokey.github.io` olacak (kullanıcının seçimi, 21.12.2026; Firebase'den
   bağımsız). Kuzen GitHub'da ücretsiz "worduzayokey" organizasyonunu açacak (https://github.com/account/organizations/new?plan=free,
   "My personal account"). Sonra (Claude): Claude GitHub uygulamasını organizasyona kurdur, depoyu organizasyona taşıt ve adını
   `worduzayokey.github.io` yaptır; koddaki adresleri (paylaşım bağlantısı, vite `base`, bu dosyadaki linkler) güncelle;
   eski `ylmzsav-coder.github.io/cinAli` adresine yeni adrese yönlendiren sayfa koy.
7. (Kullanıcı) Play Store / tanıtım: reklam videoları hazır (21.12.2026): 8 oyunu tanıtan 51 sn'lik film (31.12.2026: Batak ve Kök Değeri sahnesi eklendi; 29.12.2026: profil sahnesinden sonra Kelimelerin Gücü reklam kartı eklendi; kartta O FM, ARKADAŞ, Tehlikeli ATÇI'lar, AV = SU, UZAY 6'LISI; dört tanıtım kartının logosu WORD UZAY OKEY oldu), yatay
   (`WordUzayOkey-reklam-h.mp4`) ve dikey (`WordUzayOkey-reklam-v.mp4`); sohbette gönderildi, depoda yok.
   Google Play için 4 tanıtım kartı da hazır (25.12.2026; 1080 × 1920, `WordUzayOkey-kart-1…4.png`; sohbette gönderildi,
   depoda yok): 1) 8 oyun tek uygulamada + "TANIŞ, SOHBET ET, OYNA!", 2) yeni insanlarla tanış, sohbet et, 3) profilden
   paylaş, takipçini artır, 4) her gün ücretsiz çip yağmuru. Film ve kartlar Play Store sayfasına yüklenecek (madde 10).
   Dikkat: 2. ve 3. kart çevrimiçi özellikleri anlatıyor; Firebase açılmadan yüklenmesin (Google yanıltıcı sayabilir).
   Kullanıcı paylaşacak. Web adresi değişince (madde 6) videodaki adres de güncellenip yeniden üretilmeli.
8. (Kullanıcı + Claude) "Şifremi unuttum" hazır (24.12.2026; e-posta giriş panelinde, `resetPassword`, `src/online/cloud.ts`),
   Firebase kurulunca kendiliğinden çalışır. Aktifleştirmek için: Firebase konsolu → Authentication → Sign-in method'da
   "E-posta/Şifre" açılsın; Templates → Password reset şablonunda gönderen adı "Word Uzay Okey" ve dil Türkçe yapılsın.
   Sonra (Claude) gerçek bir e-postayla deneyip bağlantının geldiğini doğrula.
9. (Claude) Hata bildirimi hazır (24.12.2026): beklenmeyen hatalar cihazda bekler, Firebase açılınca `reportCrash`
   ile sunucuya gider; yönetici paneli → "🐞 Hatalar" sekmesinde görünür (`src/crash.ts`, `functions/src/crash.ts`).
   Firebase kurulunca: bir deneme hatasıyla sekmede göründüğünü doğrula; sunucu testine `reportCrash` ekle.
10. (Kullanıcı + Claude) Mağaza ödemesi kodu bağlı (24.12.2026; RevenueCat + Google Play, `src/economy/store.ts`,
   sunucuda makbuz doğrulaması `functions/src/purchase.ts`). Gerçek satış için Firebase açık olmalı (madde 1–2), sonra:
   a) (Kullanıcı) Google Play Console geliştirici hesabı (bir kez 25 $), uygulamayı oluştur, "Ödeme profili" aç.
   b) (Kullanıcı + Claude) Play'e imzalı sürüm (AAB) yükle (önce "Dahili test"); Claude imzalama ayarlarını hazırlar.
   c) (Kullanıcı) Play Console → Ürünler → Uygulama içi ürünler: `wordokey_cip_1k`, `_5k`, `_15k`, `_30k`, `_50k`,
      `_100k` (tüketilebilir) ve `wordokey_otomatik_per` (tek seferlik); fiyatları gir.
   d) (Kullanıcı) revenuecat.com'da ücretsiz hesap, Android uygulaması ekle, Play hizmet hesabını bağla, ürünleri içe aktar.
   e) (Kullanıcı) GitHub: variable `VITE_REVENUECAT_ANDROID_KEY` (RevenueCat "Public SDK key"), secret
      `REVENUECAT_SECRET_KEY` (RevenueCat "Secret key").
   f) (Claude) Dahili testte deneme kartıyla satın al; çipin geldiğini, aynı makbuzun ikinci kez çip vermediğini doğrula.
11. (Claude) Play Store aşamasında (madde 10 ile birlikte; kullanıcının isteği, 26.12.2026):
   a) Canlı güncelleme (OTA): uygulamanın ekran kodu (web paketi) GitHub Pages'ten iner; ekran hataları mağaza
      incelemesini beklemeden birkaç dakikada herkese ulaşır (Google Play kuralına uygun: uygulamanın amacı değişmez;
      yeni izin, ödeme sistemi gibi büyük değişiklikler yine mağaza güncellemesiyle). Bozuk paket gelirse eski sürüme dönsün.
   b) "Yeni sürüm var, güncelle" uyarısı (Play In-App Updates); ciddi hatada eski sürümü engelleyen zorunlu güncelleme
      (sunucuda en düşük sürüm numarası).
12. (Kullanıcı + Claude) Reklam ve tanıtım hazır (27.12.2026, 31.12.2026: 8 oyuna güncellendi; plan ve video senaryoları `store/reklam-plani.md`):
   Play metni güncel 8 oyunla (`store/google-play-tr.md`; diğer 6 dil de 31.12.2026'da güncellendi, `store/google-play-*.md`),
   yeni tanıtım kartları (`store/gorseller/tr/tanitim-kart-5…7`), 8 oyunlu Play ekran görüntüleri ve afiş (`store/gorseller/{tr,en}/ekran-1…8`, `tanitim-afisi-1024x500.png`; 31.12.2026), dikey videolar (`store/video/kelimelerin-gucu-tr.mp4` 15 sn, `adinin-kok-degeri-tr.mp4` 36 sn),
   reklam ölçümü (`src/attribution.ts`: web'de utm_*, APK'da Play Install Referrer; ilk açılışta bir kez kaydedilir).
   Sıra: Firebase açık → Play yüklemesi → 2–4 hafta ücretsiz tanıtım → küçük bütçeli Google Ads uygulama kampanyası.
   Firebase kurulunca (Claude): kaynağı sunucuya yaz (`getSource()`), yönetici panelinde kaynaklara göre oyuncu sayısı göster.

## Kelimelerin Gücü (ders defteri)
Kullanıcı (Yılmaz Savaş; mesleği müteahhit, öğretmen değil — kendisi düzeltti, 25.12.2026) ile kelime ve harf dersleri yapıyoruz. Derslerin tamamı
**"Kelimelerin Gücü"** adlı defterde (PDF, `Kelimelerin-Gucu.pdf`) toplanır (kullanıcının kararı, 02.01.2027; önce "Cin Ali Ders Defteri" idi). Defter bu (herkese açık) depoda yer almaz; kullanıcının gizli
deposunda durur: `ylmzsav-coder/cin-ali-defter` (01.01.2027'den beri; talimatlar oradaki CLAUDE.md'de).

- Kullanıcı ders, sohbet ya da "defter" deyince: `add_repo` ile o gizli depoyu ekle, güncel PDF'i oradan aç;
  kullanıcıdan PDF yüklemesini isteme. Defterin içeriği bu depoya hiçbir zaman kopyalanmaz.
- Fikir ve kelime sohbetlerinin sonunda "Deftere ekleyeyim mi?" diye sor; evet denince sohbeti karşılıklı diyalog
  olarak ekle, güncel PDF'i kullanıcıya gönder ve gizli depoya commit + push yap.
- Ders sohbetlerinde dürüst ol: rastlantı ile kanıtı ayır, ama kullanıcının yorumlarına saygı göster.
- Kalem hareketi sayıları oyundaki tabloyla aynıdır: `src/strokes.ts` (B = 3, U = 3, Ü = 5, G = 2 …).
  Kök değeri 7 olan kelimeler: `public/dict/kok7-tr.txt` (`npx tsx tools/kok7.ts` ile yeniden üretilir).
