/**
 * Ünlü 8'ler (Ünlü 7'liler gibi): yaygın olarak bilinen, kaynaklarla doğrulanabilen sekizler.
 * Metinler Türkçe (tr) ve İngilizce (en); diğer arayüz dilleri İngilizceyi gösterir.
 */
import type { Seven, SevenGroup } from "./sevens";

export const EIGHT_GROUPS: Record<SevenGroup, { tr: string; en: string }> = {
  world: { tr: "Dünya, Gök ve Canlılar", en: "World, Sky and Living Things" },
  human: { tr: "İnsan", en: "Human" },
  turkey: { tr: "Türkiye ve Osmanlı", en: "Türkiye and the Ottomans" },
  time: { tr: "Zaman, Müzik ve Bilim", en: "Time, Music and Science" },
  faith: { tr: "İnanç ve Gelenek", en: "Faith and Tradition" },
  culture: { tr: "Kültür ve Günler", en: "Culture and Days" },
};

export const FAMOUS_EIGHTS: Seven[] = [
  // Dünya, Gök ve Canlılar
  { group: "world", icon: "🪐", tr: { title: "Güneş sisteminin 8 gezegeni", items: "Merkür, Venüs, Dünya, Mars, Jüpiter, Satürn, Uranüs, Neptün. Plüton 2006'da cüce gezegen sayıldı." }, en: { title: "8 planets of the Solar System", items: "Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus, Neptune. Pluto became a dwarf planet in 2006." } },
  { group: "world", icon: "🐙", tr: { title: "Ahtapotun 8 kolu", items: "Ahtapotun Latince adı bile \"sekiz ayak\" demektir (octopus)." }, en: { title: "8 arms of the octopus", items: "Its very name means \"eight feet\" (octopus)." } },
  { group: "world", icon: "🕷️", tr: { title: "Örümceğin 8 bacağı", items: "Örümcekler, akrepler ve keneler gibi bütün örümceksilerin 8 bacağı vardır." }, en: { title: "8 legs of the spider", items: "All arachnids, such as spiders, scorpions and ticks, have 8 legs." } },
  { group: "world", icon: "🧭", tr: { title: "Pusulanın 8 yönü", items: "Kuzey, kuzeydoğu, doğu, güneydoğu, güney, güneybatı, batı, kuzeybatı." }, en: { title: "8 points of the compass", items: "North, northeast, east, southeast, south, southwest, west, northwest." } },
  { group: "world", icon: "🛑", tr: { title: "Sekizgen DUR levhası", items: "Trafikteki DUR levhası dünyanın çoğu ülkesinde sekiz köşelidir; uzaktan biçiminden tanınsın diye." }, en: { title: "The octagonal STOP sign", items: "In most countries the STOP sign has eight sides, so it can be recognised by its shape from afar." } },
  // İnsan
  { group: "human", icon: "🦷", tr: { title: "Ağzın her çeyreğinde 8 diş", items: "Yetişkinin 32 dişi dört çeyreğe 8'er dağılır: 2 kesici, 1 köpek dişi, 2 küçük azı, 3 büyük azı (20 yaş dişi dahil)." }, en: { title: "8 teeth in each quarter of the mouth", items: "An adult's 32 teeth split into four quarters of 8: 2 incisors, 1 canine, 2 premolars, 3 molars (wisdom tooth included)." } },
  { group: "human", icon: "✋", tr: { title: "El bileğinde 8 kemik", items: "Her bilekte iki sıra hâlinde dizilmiş 8 küçük kemik vardır." }, en: { title: "8 bones in the wrist", items: "Each wrist has 8 small bones arranged in two rows." } },
  { group: "human", icon: "💀", tr: { title: "Kafatasında 8 beyin kemiği", items: "Beyni saran kafatası kısmı 8 kemikten oluşur." }, en: { title: "8 cranial bones", items: "The part of the skull that surrounds the brain is made of 8 bones." } },
  // Türkiye ve Osmanlı
  { group: "turkey", icon: "🗺️", tr: { title: "Türkiye'nin 8 kara komşusu", items: "Yunanistan, Bulgaristan, Gürcistan, Ermenistan, Azerbaycan (Nahçıvan), İran, Irak, Suriye." }, en: { title: "Türkiye's 8 land neighbours", items: "Greece, Bulgaria, Georgia, Armenia, Azerbaijan (Nakhchivan), Iran, Iraq, Syria." } },
  { group: "turkey", icon: "🌬️", tr: { title: "Rüzgâr gülünün 8 rüzgârı", items: "Yıldız (K), Poyraz (KD), Gündoğusu (D), Keşişleme (GD), Kıble (G), Lodos (GB), Günbatısı (B), Karayel (KB)." }, en: { title: "8 winds of the Turkish wind rose", items: "Yıldız (N), Poyraz (NE), Gündoğusu (E), Keşişleme (SE), Kıble (S), Lodos (SW), Günbatısı (W), Karayel (NW)." } },
  { group: "turkey", icon: "🕌", tr: { title: "Selimiye'nin 8 ayağı", items: "Mimar Sinan'ın \"ustalık eserim\" dediği Edirne Selimiye Camii'nin büyük kubbesi sekiz ayak üzerine oturur." }, en: { title: "The 8 piers of the Selimiye", items: "The great dome of the Selimiye Mosque in Edirne, which Mimar Sinan called his masterpiece, rests on eight piers." } },
  { group: "turkey", icon: "🎓", tr: { title: "Sahn-ı Seman: 8 medrese", items: "Fatih Sultan Mehmed'in İstanbul'da kurdurduğu sekiz medrese; adı \"sekiz avlu\" demektir." }, en: { title: "Sahn-ı Seman: 8 madrasas", items: "Eight madrasas founded in Istanbul by Mehmed the Conqueror; the name means \"eight courtyards\"." } },
  { group: "turkey", icon: "📜", tr: { title: "Heşt Bihişt: Sekiz Cennet", items: "İdris-i Bitlisî'nin ilk sekiz Osmanlı padişahını anlattığı ünlü tarih kitabı." }, en: { title: "Hasht Bihisht: Eight Paradises", items: "Idris Bitlisi's famous history of the first eight Ottoman sultans." } },
  // Zaman, Müzik ve Bilim
  { group: "time", icon: "🎵", tr: { title: "Oktav: 8 nota", items: "Do'dan bir üst do'ya 8 nota vardır; \"oktav\" adı da \"sekiz\"den gelir." }, en: { title: "The octave: 8 notes", items: "From do to the next do there are 8 notes; \"octave\" comes from \"eight\"." } },
  { group: "time", icon: "💾", tr: { title: "1 bayt = 8 bit", items: "Bilgisayarda bilginin temel birimi olan bayt, sekiz bitten oluşur." }, en: { title: "1 byte = 8 bits", items: "The byte, the basic unit of computer data, is made of eight bits." } },
  { group: "time", icon: "♟️", tr: { title: "Satranç: 8 × 8 = 64 kare", items: "Satranç tahtası 8 satır ve 8 sütundur; her oyuncunun 8 piyonu vardır." }, en: { title: "Chess: 8 × 8 = 64 squares", items: "The chessboard has 8 rows and 8 columns; each player has 8 pawns." } },
  { group: "time", icon: "⚛️", tr: { title: "Oktet kuralı ve oksijen", items: "Atomlar dış kabuklarında 8 elektronla kararlı olur (soy gazlar gibi). Soluduğumuz oksijenin atom numarası da 8'dir." }, en: { title: "The octet rule and oxygen", items: "Atoms are most stable with 8 outer electrons, like the noble gases. The oxygen we breathe has atomic number 8." } },
  { group: "time", icon: "🐚", tr: { title: "Fibonacci'deki tek küp: 8", items: "1, 1, 2, 3, 5, 8, 13 … dizisinde 1 dışındaki tek küp sayı 8'dir (2 × 2 × 2); bu 2006'da kanıtlandı." }, en: { title: "The only cube in Fibonacci: 8", items: "In 1, 1, 2, 3, 5, 8, 13 … the only cube other than 1 is 8 (2 × 2 × 2), proved in 2006." } },
  { group: "time", icon: "♾️", tr: { title: "Yatık sekiz: sonsuzluk", items: "Sonsuzluk işareti (∞) yan yatmış bir sekize benzer." }, en: { title: "The sideways eight: infinity", items: "The infinity sign (∞) looks like an eight lying on its side." } },
  { group: "time", icon: "⏰", tr: { title: "8 saat iş, 8 saat dinlenme, 8 saat uyku", items: "Robert Owen'ın 1817'deki bu sözü, günümüzdeki 8 saatlik iş gününün başlangıcı sayılır." }, en: { title: "8 hours work, 8 hours rest, 8 hours sleep", items: "Robert Owen's 1817 slogan is seen as the start of today's 8-hour working day." } },
  // İnanç ve Gelenek
  { group: "faith", icon: "🚪", tr: { title: "Cennetin 8 kapısı", items: "Hadislerde cennetin sekiz kapısı olduğu anlatılır; oruç tutanların gireceği kapının adı Reyyân'dır (Buhârî)." }, en: { title: "8 gates of Paradise", items: "Hadith tradition tells of eight gates of Paradise; the gate for those who fast is called Rayyan (Bukhari)." } },
  { group: "faith", icon: "👑", tr: { title: "Arşı taşıyan 8 melek", items: "Kur'an'da kıyamet günü Rabbinin arşını sekiz meleğin taşıyacağı bildirilir (Hâkka suresi, 17. ayet)." }, en: { title: "8 angels bearing the Throne", items: "The Quran says eight angels will bear the Throne on the Day of Judgement (al-Haqqah 69:17)." } },
  { group: "faith", icon: "🔢", tr: { title: "Kur'an'da 8 sayısı: 6 ayette", items: "En'am 143, Kehf 22, Kasas 27, Zümer 6, Hâkka 7 ve Hâkka 17." }, en: { title: "The number 8 in the Quran: 6 verses", items: "6:143, 18:22, 28:27, 39:6, 69:7 and 69:17." } },
  { group: "faith", icon: "🤝", tr: { title: "Kur'an'da 7 ile 8 yan yana", items: "İki ayette 7 ile 8 birlikte geçer: \"Yedi kişidirler, sekizincileri köpekleridir\" (Kehf 22) ve Âd kavmine \"yedi gece sekiz gün\" esen rüzgâr (Hâkka 7)." }, en: { title: "7 and 8 side by side in the Quran", items: "Two verses name 7 and 8 together: \"seven, and the eighth was their dog\" (18:22) and the wind on the people of Ad for \"seven nights and eight days\" (69:7)." } },
  { group: "faith", icon: "🐑", tr: { title: "Hayvanlardan sekiz eş", items: "Kur'an'da hayvanlardan sekiz eş (dört çift: koyun, keçi, deve, sığır) yaratıldığı iki kez bildirilir (En'am 143, Zümer 6)." }, en: { title: "Eight mates of livestock", items: "The Quran twice says eight mates of livestock were created (four pairs: sheep, goats, camels, cattle) (6:143, 39:6)." } },
  { group: "faith", icon: "🐐", tr: { title: "Hz. Musa'nın sekiz yılı", items: "Medyen'de evleneceği kızın babası, Hz. Musa'dan sekiz yıl (isterse on yıl) yanında çalışmasını ister (Kasas 27)." }, en: { title: "Moses' eight years", items: "In Midian, the father of his bride-to-be asks Moses to work for him eight years, or ten if he wishes (Quran 28:27)." } },
  { group: "faith", icon: "🕌", tr: { title: "Kubbetü's-Sahre: sekizgen", items: "Kudüs'teki Kubbetü's-Sahre'nin planı sekizgendir; İslam mimarisinin ayakta kalan en eski büyük yapılarındandır." }, en: { title: "Dome of the Rock: an octagon", items: "Jerusalem's Dome of the Rock has an octagonal plan; it is among the oldest surviving great works of Islamic architecture." } },
  { group: "faith", icon: "☸️", tr: { title: "Sekiz dilimli yol", items: "Budizm'de kurtuluşa giden yol sekiz adımdır; simgesi sekiz kollu Dharma çarkıdır." }, en: { title: "The Noble Eightfold Path", items: "In Buddhism the path to liberation has eight steps; its symbol is the eight-spoked Dharma wheel." } },
  { group: "faith", icon: "🕎", tr: { title: "Hanuka'nın 8 günü", items: "Yahudi geleneğindeki Işık Bayramı sekiz gün sürer; her gece bir mum daha yakılır." }, en: { title: "8 days of Hanukkah", items: "The Jewish Festival of Lights lasts eight days; one more candle is lit each night." } },
  // Kültür ve Günler
  { group: "culture", icon: "🏮", tr: { title: "Çin'de uğurlu sayı 8", items: "Çincede \"sekiz\" sözcüğü \"zenginlik\" sözcüğüne benzer. Pekin Olimpiyatları bu yüzden 08.08.2008'de saat 20.08'de açıldı." }, en: { title: "8, China's lucky number", items: "In Chinese \"eight\" sounds like \"wealth\". So the Beijing Olympics opened on 08.08.2008 at 8:08 pm." } },
  { group: "culture", icon: "💐", tr: { title: "8 Mart", items: "Dünya Kadınlar Günü." }, en: { title: "8 March", items: "International Women's Day." } },
  { group: "culture", icon: "🚣", tr: { title: "Kürekte \"sekizli\"", items: "Kürek yarışlarının en hızlı teknesi sekiz kürekçili \"sekizli\"dir (yanında bir de dümenci olur)." }, en: { title: "The rowing \"eight\"", items: "The fastest boat in rowing is the \"eight\", with eight rowers and a cox." } },
  { group: "culture", icon: "🎱", tr: { title: "Bilardoda 8 numaralı top", items: "En bilinen bilardo oyununda kazanmak için en son siyah 8 numaralı top sokulur." }, en: { title: "The 8-ball", items: "In the best-known pool game you win by potting the black 8-ball last." } },
];
