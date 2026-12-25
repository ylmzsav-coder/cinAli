import { Capacitor } from "@capacitor/core";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { formatNumber, t, uiLang, type StringKey } from "../i18n";
import { setPortraitPage } from "../display";
import { FAMOUS_SEVENS, SEVEN_GROUPS, type Seven, type SevenGroup } from "../sevens";
import { EIGHT_GROUPS, FAMOUS_EIGHTS } from "../eights";
import { ENERGY_WORDS, SEA16_WORDS, SEA17_WORDS, SEAFULL7_WORDS, SEAFULL8_WORDS, MOUNTAIN7_WORDS, MOUNTAIN8_WORDS, LIGHT_WORDS, SPACE_EXTRA_WORDS, SPACE_WORDS, digitalRoot, wordNumber } from "../strokes";
import { StrokeDemo, StrokeExtras } from "./StrokeDemo";
import { WordNumSocial } from "./WordNumSocial";
import { framedCanvas, shareCanvas, shareCard, type CardData } from "./shareCard";

/** Kayıtlı listeler: kök değeri 7 ve 8 olan bütün sözlük kelimeleri (tools/kok7.ts üretir). */
const rootCache = new Map<number, Promise<{ total: number; words: string[] }>>();
function loadRoot(root: 7 | 8) {
  let p = rootCache.get(root);
  if (!p) {
    const name = `kok${root}-tr`;
    const v = (typeof __DICT_VERSIONS__ !== "undefined" && __DICT_VERSIONS__[name]) || "";
    p = fetch(`./dict/${name}.txt${v ? `?v=${v}` : ""}`)
      .then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
      .then((text) => {
        const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
        const total = lines[0]?.startsWith("#") ? Number(lines.shift()!.slice(1)) : 0;
        return { total, words: lines };
      });
    p.catch(() => { rootCache.delete(root); });
    rootCache.set(root, p);
  }
  return p;
}

/**
 * Kök değeri 7 ya da 8 olan bütün kelimeler: en başta özel gruplar (renkli taşlar),
 * ardından harf sayısına göre başlıklı gruplar; her grupta eşit genişlikte taşlar, Türk alfabesine göre sıralı.
 */
function AllRootList({ root, specials, extra = [], onCard }: { root: 7 | 8; specials: { cls: string; words: string[] }[]; extra?: string[]; onCard: (w: string) => void }) {
  const [data, setData] = useState<{ total: number; words: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(STEP);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => { loadRoot(root).then(setData, () => setFailed(true)); }, [root]);
  // Liste aşağı kaydırıldıkça devamı dizilir (hepsi birden çizilip telefon yorulmasın)
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !data || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setShown((n) => n + STEP); }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [data, shown]);
  const special = useMemo(() => new Set(specials.flatMap((g) => g.words)), [specials]);
  // Özel gruplar en başta; ardından diğerleri en uzundan en kısaya (aynı uzunluktakiler Türk alfabesine göre)
  const rest = useMemo(() => (data ? [...new Set([...data.words, ...extra])].filter((w) => !special.has(w)) : [])
    .map((w) => ({ w, n: [...w].length }))
    .sort((a, b) => b.n - a.n || a.w.localeCompare(b.w, "tr"))
    .map((x) => x.w), [data, special, extra]);
  const lenCount = useMemo(() => {
    const m = new Map<number, number>();
    for (const w of rest) { const n = [...w].length; m.set(n, (m.get(n) ?? 0) + 1); }
    return m;
  }, [rest]);
  const groups = useMemo(() => {
    const out: { n: number; words: string[] }[] = [];
    for (const w of rest.slice(0, shown)) {
      const n = [...w].length;
      if (out[out.length - 1]?.n === n) out[out.length - 1].words.push(w);
      else out.push({ n, words: [w] });
    }
    return out;
  }, [rest, shown]);
  let k = 0;
  return (
    <section className={`wordnum-all wordnum-all-${root}`} aria-label={t(root === 7 ? "wordNumAllTitle" : "wordNumAll8Title")}>
      <h3 className="wordnum-h">{t(root === 7 ? "wordNumAllTitle" : "wordNumAll8Title")}</h3>
      {failed && <p className="muted">{t("dictError")}</p>}
      {!data && !failed && <p className="muted">{t("loadingDict")}</p>}
      {data && (
        <>
          <p className="muted small wordnum-count">{t(root === 7 ? "wordNumAllCount" : "wordNumAll8Count", { n: formatNumber(data.words.length), total: formatNumber(data.total) })}</p>
          <p className="muted small wordnum-dict-note">{t("wordNumDictNote")}</p>
          {specials.length > 0 && <div className="wordnum-chips">
            {specials.flatMap((g) => g.words.map((w) => (
              <button key={`${g.cls}-${w}`} type="button" className={`wordnum-chip ${g.cls}`} onClick={() => onCard(w)}><i>{++k}</i>{w}</button>
            )))}
          </div>}
          {groups.map((g) => (
            <div key={g.n} className="wordnum-len-group">
              <h4 className="wordnum-len-h">{t("wordNumLenGroup", { n: g.n, count: formatNumber(lenCount.get(g.n) ?? 0) })}</h4>
              {/* Eşit genişlikte taşlar: sütun genişliği o gruptaki harf sayısına göre */}
              <div className="wordnum-grid" style={{ ["--len" as string]: g.n }}>
                {g.words.map((w) => (
                  <button key={w} type="button" className="wordnum-chip" onClick={() => onCard(w)}>{w}</button>
                ))}
              </div>
            </div>
          ))}
          {shown < rest.length && <div ref={sentinel} className="wordnum-more"><button type="button" onClick={() => setShown((n) => n + STEP)}>{t("wordNumMore", { n: formatNumber(rest.length - shown) })}</button></div>}
        </>
      )}
    </section>
  );
}

/** Düğmede kelime sayısı (yeşil) ve sağda rakamlarının toplamı (9+4+4+4=21): derleme sırasında listelerden sayılır. */
function RootCount({ root }: { root: 7 | 8 }) {
  const n = typeof __ROOT_COUNTS__ !== "undefined" ? __ROOT_COUNTS__[root] : 0;
  if (!n) return null;
  const digits = [...String(n)].map(Number);
  return (
    <>
      <b className="wordnum-btn-count">{t("wordNumCountWords", { n: formatNumber(n) })}</b>
      <b className="wordnum-btn-count wordnum-btn-sum">{digits.join("+")}={digits.reduce((a, b) => a + b, 0)}</b>
    </>
  );
}

/**
 * Tablonun bir bölümünü (data-share="group" satırları ve başlık) resim olarak paylaşır:
 * tablo kopyalanır, yalnızca o satırlar bırakılır, ekran dışında çizilip PNG yapılır.
 */
function TableShare({ group, tableRef, name, title, topic }: { group: string; tableRef: React.RefObject<HTMLTableElement | null>; name: string; title: string; topic: string }) {
  const [note, setNote] = useState<"" | "shared" | "saved">("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    const src = tableRef.current;
    if (!src || busy) return;
    setBusy(true);
    const box = document.createElement("div");
    try {
      const copy = src.cloneNode(true) as HTMLTableElement;
      copy.querySelectorAll("tbody tr").forEach((r) => { if ((r as HTMLElement).dataset.share !== group) r.remove(); });
      // Kopya tablonun yanına konur (aynı CSS geçerli olsun), ekranda görünmez; çizerken yerine alınır
      box.style.cssText = `position:absolute;left:-10000px;top:0;width:${src.offsetWidth + 24}px;padding:12px;background:#124a2f;box-sizing:border-box`;
      box.append(copy);
      (src.parentElement ?? document.body).appendChild(box);
      const { toCanvas } = await import("html-to-image");
      const canvas = await toCanvas(box, { pixelRatio: 2, backgroundColor: "#124a2f", cacheBust: true, style: { position: "static", left: "0" } });
      const r = await shareCanvas(framedCanvas(canvas), name, `${title} — Word Uzay Okey\n${t("wordNumShareCta")} ${SHARE_LINK}`, t("wordNumShare"));
      if (r !== "cancel") setNote(r);
    } catch { /* resim çizilemedi */ }
    box.remove();
    setBusy(false);
  };
  return (
    <div className="ev-share table-share">
      {/* Beğen | Yorum | Paylaş (kullanıcının isteği); bu bölümün beğeni ve yorumları ayrı (topic = grup) */}
      <WordNumSocial topic={topic} onShare={() => void go()} shareBusy={busy} />
      {note === "saved" && <p className="muted small" role="status">✅ {t("wordNumCardSaved")}</p>}
    </div>
  );
}

/** "Biliyor muydunuz?" kartı: EV kelimesi kendi resmini çizer (E yatar → zemin ve duvarlar, V takla atar → çatı). */
function EvCard() {
  // E'nin orta çizgisi %25 kısa (kullanıcının isteği): E'de, yatık E'de (duvarlar) ve evin kapısında aynı oran
  const g = { stroke: "#222", strokeWidth: 7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  // Paylaş: kartın ekran görüntüsü (PNG) paylaşılır; yazı panoya da kopyalanır (kullanıcının isteği)
  const ref = useRef<HTMLElement>(null);
  const [note, setNote] = useState<"" | "shared" | "saved">("");
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (!ref.current || busy) return;
    setBusy(true);
    try {
      const { toCanvas } = await import("html-to-image");
      const canvas = await toCanvas(ref.current, { pixelRatio: 2, backgroundColor: "#124a2f", cacheBust: true });
      const text = [`💡 ${t("evCardTitle")}`, t("evCardText"), t("evCardNote"), "", `${t("wordNumShareCta")} ${SHARE_LINK}`].join("\n");
      const r = await shareCanvas(framedCanvas(canvas), "ev-karti.png", text, t("wordNumShare"));
      if (r !== "cancel") setNote(r);
    } catch { /* resim çizilemedi */ }
    setBusy(false);
  };
  return (
    <>
    <section ref={ref} className="ev-card" aria-label={t("evCardTitle")}>
      {/* Başlık en üstte, soldan sağa tek satır (kullanıcının isteği) */}
      <h3 className="wordnum-h ev-title">💡 {t("evCardTitle")}</h3>
      <div className="ev-figs" aria-hidden>
        <svg viewBox="0 0 120 100" className="ev-fig"><g {...g}><line x1="16" y1="12" x2="16" y2="88" /><line x1="16" y1="12" x2="50" y2="12" /><line x1="16" y1="50" x2="37" y2="50" /><line x1="16" y1="88" x2="50" y2="88" /><line x1="68" y1="12" x2="88" y2="88" /><line x1="108" y1="12" x2="88" y2="88" /></g></svg>
        <span className="ev-arrow ev-arrow-to">→</span>
        <svg viewBox="0 0 100 70" className="ev-fig"><g {...g}><line x1="10" y1="60" x2="90" y2="60" /><line x1="10" y1="60" x2="10" y2="14" /><line x1="50" y1="60" x2="50" y2="31.5" /><line x1="90" y1="60" x2="90" y2="14" /></g></svg>
        <span className="ev-arrow ev-plus">+</span>
        <svg viewBox="0 0 100 70" className="ev-fig"><g {...g}><line x1="10" y1="60" x2="50" y2="14" /><line x1="90" y1="60" x2="50" y2="14" /></g></svg>
        <span className="ev-arrow ev-arrow-to">→</span>
        <svg viewBox="0 0 150 120" className="ev-fig ev-house"><g {...g}><line x1="10" y1="56" x2="75" y2="10" stroke="#c62828" /><line x1="140" y1="56" x2="75" y2="10" stroke="#c62828" /><line x1="10" y1="110" x2="140" y2="110" /><line x1="10" y1="110" x2="10" y2="56" /><line x1="75" y1="110" x2="75" y2="82" /><line x1="140" y1="110" x2="140" y2="56" /></g></svg>
        <span className="ev-arrow ev-arrow-to">→</span>
        {/* Bitmiş ev: aynı çizgiler, daha kalın; kırmızı çatı, kahverengi duvar ve temel, ortada kapı (kullanıcının isteği) */}
        <svg viewBox="0 0 150 120" className="ev-fig ev-house">
          {/* Minik siyah baca: çatının sağında, alt ucu çatının arkasında */}
          <rect x="104" y="16" width="11" height="22" fill="#212121" />
          <g strokeLinecap="round" strokeLinejoin="round" fill="none" strokeWidth="11">
            <polyline points="10,56 75,10 140,56" stroke="#c62828" />
            <polyline points="10,56 10,110 140,110 140,56" stroke="#6d4c41" />
          </g>
          <rect x="63" y="76" width="24" height="34" rx="2" fill="#8d6e63" stroke="#4e342e" strokeWidth="4" />
          <circle cx="81" cy="94" r="2.6" fill="#ffd54f" />
        </svg>
      </div>
      <div className="ev-text">
        <p>{t("evCardText")}</p>
      </div>
      {/* Dip not: en altta, soldan sağa tam satır (kullanıcının isteği) */}
      <p className="ev-note">{t("evCardNote")}</p>
    </section>
    {/* Beğen | Yorum | Paylaş (kullanıcının isteği); kartın beğeni ve yorumları ayrı */}
    <div className="ev-share">
      <WordNumSocial topic="ev" onShare={() => void share()} shareBusy={busy} shareIcon={<svg viewBox="0 0 100 120" className="ev-share-house" aria-hidden><rect x="0" y="0" width="100" height="120" rx="14" fill="#fbf6e8" /><g {...g}><line x1="16" y1="54" x2="50" y2="16" stroke="#c62828" /><line x1="84" y1="54" x2="50" y2="16" stroke="#c62828" /><line x1="16" y1="104" x2="84" y2="104" /><line x1="16" y1="104" x2="16" y2="54" /><line x1="50" y1="104" x2="50" y2="85" /><line x1="84" y1="104" x2="84" y2="54" /></g></svg>} />
      {note === "saved" && <p className="muted small" role="status">✅ {t("wordNumCardSaved")}</p>}
    </div>
    </>
  );
}

/** "Biliyor muydunuz?" kartı (EV kartı gibi): 34 deniz → 3 + 4 = 7 → 7 takla atar, 4 olur → 7 ile 4 yan yana: 74 (taranan deniz sayısı). Denizler tablosunun altında (kullanıcının isteği). */
function Seven7({ flip = false, className = "" }: { flip?: boolean; className?: string }) {
  // Üst çizgi, çapraz ve ortadaki kısa çizgi; ters çevrilince (180°) el yazısı 4 olur
  return (
    <svg viewBox="0 0 60 80" className={`sea74-svg ${flip ? "sea74-four-svg" : "sea74-seven-svg"} ${className}`} aria-hidden>
      <g transform={flip ? "rotate(180 30 40)" : undefined} fill="none" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" stroke="currentColor">
        <path d="M10 11 L50 11 L18 71" />
        <line x1="22" y1="37" x2="45" y2="46" />
      </g>
    </svg>
  );
}

/** Ortası çizgili el yazısı 4 (öğretmenin çizimi): sol çizgi, alt yatay ve onu kesen dikey çizgi. */
function Four4() {
  return (
    <svg viewBox="0 0 60 80" className="sea74-svg sea74-four-svg sea74-four4" aria-hidden>
      <g fill="none" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" stroke="currentColor">
        <path d="M30 8 L12 56 L54 56" />
        <line x1="38" y1="34" x2="40" y2="74" />
      </g>
    </svg>
  );
}

/** Dalgalanan Türk bayrağı (özgün SVG; ölçüler bayrak kanunundaki oranlara göre): gönder, al bayrak, ay ve yıldız, kumaş kıvrımı. */
function TurkFlag() {
  // Yıldızın beş köşesi: merkez (583.3, 400), dış yarıçap 100, bir köşesi aya (sola) bakar
  const star = Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 100 : 38.2;
    return `${(583.3 + r * Math.cos(a)).toFixed(1)},${(400 + r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
  return (
    <svg viewBox="-80 -60 1320 1300" className="ata19-flag" role="img" aria-label="Türk bayrağı">
      <defs>
        <linearGradient id="ata19-fold" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0.18" />
          <stop offset="0.22" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.45" stopColor="#000" stopOpacity="0.16" />
          <stop offset="0.7" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="1" stopColor="#000" stopOpacity="0.2" />
        </linearGradient>
      </defs>
      <rect x="-60" y="-40" width="40" height="1260" rx="18" fill="#8d6e63" />
      <circle cx="-40" cy="-40" r="34" fill="#ffd54f" />
      <g className="ata19-cloth">
        <rect x="-20" y="0" width="1200" height="800" fill="#e30a17" />
        <circle cx="405" cy="400" r="200" fill="#fff" />
        <circle cx="455" cy="400" r="160" fill="#e30a17" />
        <polygon points={star} fill="#fff" />
        <rect x="-20" y="0" width="1200" height="800" fill="url(#ata19-fold)" />
      </g>
    </svg>
  );
}

/** "19'un sırları" kartı: internette doğrulanan 19 bilgileri (Metonik döngü, sihirli altıgen, Go, 1729 …). */
function Secrets19Card() {
  const rows: [string, string, StringKey][] = [
    ["🌙", "19 ≈ 235", "sec19Metonic"],
    ["⬡", "1…19 → 38", "sec19Hexagon"],
    ["⚫", "19×19 = 361", "sec19Go"],
    ["🚕", "19×91 = 1729", "sec19Taxi"],
    ["➗", "1/19", "sec19Period"],
    ["🔢", "19", "sec19Waring"],
    ["🧪", "K = 19", "sec19Potassium"],
    ["☄️", "76 = 19×4", "sec19Halley"],
    ["📖", "19:19", "sec19Maryam"],
    ["✍️", "19", "sec19Besmele"],
  ];
  return (
    <section className="ev-card sea74-card sec19-card" aria-label={t("sec19Title")}>
      <h3 className="wordnum-h ev-title">🔢 {t("sec19Title")}</h3>
      <ul className="sec19-list">
        {rows.map(([icon, big, key]) => (
          <li key={key}><span className="sec19-icon" aria-hidden>{icon}</span><b className="sec19-big">{big}</b><span className="sec19-text">{t(key)}</span></li>
        ))}
      </ul>
      <p className="ev-note">{t("sec19Note")}</p>
    </section>
  );
}

/** "Biliyor muydunuz?" kartı: Atatürk ve 19 (19 Mayıs 1919, 38 = 19 × 2, 57 = 19 × 3, 19 yıl, MUSTAFA = 19 hareket). */
function Ataturk19Card() {
  const tiles: [string, StringKey][] = [
    ["19.05.1919", "ata19Cap1"],
    ["38 = 19×2", "ata19Cap2"],
    ["57 = 19×3", "ata19Cap3"],
    ["1919 → 1938", "ata19Cap4"],
    [`MUSTAFA = ${wordNumber("MUSTAFA").total}`, "ata19Cap5"],
    // Çanakkale ve Rumi takvim (kullanıcının eklediği bilgiler)
    ["19. Tümen", "ata19Cap6"],
    ["57. Alay = 19×3", "ata19Cap7"],
    ["1+2+9+7 = 19", "ata19Cap8"],
  ];
  // Harf sayısı tam 19 olan sözler (boşluklar sayılmaz)
  const phrases = ["MUSTAFA KEMAL ATATÜRK", "NE MUTLU TÜRKÜM DİYENE", "İSTİKBAL GÖKLERDEDİR"];
  return (
    <section className="ev-card sea74-card ata19-card" aria-label={t("ata19Title")}>
      <h3 className="wordnum-h ev-title">🇹🇷 {t("ata19Title")}</h3>
      {/* Atatürk portresi (1932, kamu malı; public/ataturk/LISANS.txt) ve dalgalanan Türk bayrağı (özgün SVG) */}
      <div className="ata19-head">
        <img className="ata19-photo" src={`${import.meta.env.BASE_URL}ataturk/ataturk-1932.jpg`} alt={t("ata19PhotoAlt")} loading="lazy" />
        <TurkFlag />
      </div>
      <div className="ev-figs sea74-figs ata19-figs" aria-hidden>
        {tiles.map(([big, cap]) => (
          <span key={cap} className="sea74-tile ata19-tile"><b>{big}</b><small>{t(cap)}</small></span>
        ))}
      </div>
      <ul className="ata19-phrases">
        {phrases.map((ph) => (
          <li key={ph}><b>{ph}</b><span className="ata19-count">{t("ata19Letters", { n: [...ph].filter((c) => c !== " ").length })}</span></li>
        ))}
      </ul>
      <div className="ev-text">
        <p>{t("ata19Text")}</p>
      </div>
      <p className="ev-note">{t("ata19Note")}</p>
    </section>
  );
}

function Sea74Card() {
  // Paylaş düğmesi kullanıcının isteğiyle kaldırıldı
  return (
    <>
    <section className="ev-card sea74-card" aria-label={t("sea74Title")}>
      <h3 className="wordnum-h ev-title">🌊 {t("sea74Title")}</h3>
      <div className="ev-figs sea74-figs" aria-hidden>
        <span className="sea74-tile">34</span>
        <span className="ev-arrow">→</span>
        <span className="sea74-tile sea74-sum">3+4=<Seven7 className="sea74-sum7" /></span>
        <span className="ev-arrow">→</span>
        {/* Ortası çizgili 7 (öğretmenin çizimi) takla atar (180° döner) ve 4 olur (kullanıcının isteği) */}
        <span className="sea74-tile sea74-svgtile"><Seven7 className="sea74-anim" /></span>
        <span className="ev-arrow">→</span>
        <span className="sea74-tile sea74-big sea74-svgtile"><Seven7 /><Seven7 flip /><Four4 /></span>
        {/* En sağda 74: göbek çizgili kırmızı 7 ve mavi 4 (kullanıcının isteği) */}
        <span className="ev-arrow">=</span>
        <span className="sea74-tile sea74-big sea74-svgtile sea74-final"><Seven7 /><Four4 /></span>
      </div>
      <div className="ev-text">
        <p>{t("sea74Text")}</p>
      </div>
      <p className="ev-note">{t("sea74Note")}</p>
    </section>
    </>
  );
}

/** "Biliyor muydunuz?" kartı: SU — S su yatağı (dere, kuş bakışı yılan gibi), U bardak; karlı dağlardan eriyen suyla inen dere. */
/** ET kartı: E sağa takla atınca üç ayaklı masa, üstünde sığır butu; T iki tarafı balta (öğretmenin fikri, özgün SVG). */
function EtCard() {
  const g = { stroke: "#222", strokeWidth: 6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  const ref = useRef<HTMLElement>(null);
  const [note, setNote] = useState<"" | "shared" | "saved">("");
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (!ref.current || busy) return;
    setBusy(true);
    try {
      const { toCanvas } = await import("html-to-image");
      const canvas = await toCanvas(ref.current, { pixelRatio: 2, backgroundColor: "#124a2f", cacheBust: true });
      const text = [`🥩 ${t("etCardTitle")}`, t("etCardText"), "", `${t("wordNumShareCta")} ${SHARE_LINK}`].join("\n");
      const r = await shareCanvas(framedCanvas(canvas), "et-karti.png", text, t("wordNumShare"));
      if (r !== "cancel") setNote(r);
    } catch { /* resim çizilemedi */ }
    setBusy(false);
  };
  // İki tarafı balta: ortada sap, üstte iki yana açılan ağızlar
  const axe = (x: number, y: number, s: number) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 -5 L0 58" stroke="#6d4c41" strokeWidth="6" strokeLinecap="round" />
      {/* Ağızlar T'nin üst çizgisi gibi yatay ve düz; yalnızca kesen uçları biraz geniş */}
      <path d="M-3 -3 L-17 -3 L-21 -6 L-21 9 L-17 6 L-3 6 Z" fill="#b0bec5" stroke="#455a64" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M3 -3 L17 -3 L21 -6 L21 9 L17 6 L3 6 Z" fill="#b0bec5" stroke="#455a64" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M-4 -5 L4 -5 L4 8 L-4 8 Z" fill="#455a64" />
    </g>
  );
  return (
    <>
    <section ref={ref} className="ev-card oto-card et-card" aria-label={t("etCardTitle")}>
      <h3 className="wordnum-h ev-title">🥩 {t("etCardTitle")}</h3>
      <div className="ev-figs oto-figs" aria-hidden>
        {/* 1) E T */}
        <svg viewBox="0 0 110 80" className="ev-fig"><g {...g}><path d="M44 12 L14 12 L14 68 L44 68 M14 40 L38 40" /><path d="M62 12 L98 12 M80 12 L80 68" /></g></svg>
        <span className="ev-arrow">→</span>
        {/* 2) E sağa takla atar: sırtı üstte, kolları aşağıda; masa */}
        <svg viewBox="0 0 90 80" className="ev-fig"><g {...g}><path d="M12 22 L78 22 M12 22 L12 66 M45 22 L45 66 M78 22 L78 66" /></g></svg>
        <span className="ev-arrow">+</span>
        {/* 3) T iki tarafı balta olur */}
        <svg viewBox="0 0 60 80" className="ev-fig">{axe(30, 18, 0.95)}</svg>
        <span className="ev-arrow">→</span>
        {/* 4) Üç ayaklı masa, üstünde sığır butu; yanında balta */}
        <svg viewBox="0 0 200 140" className="ev-fig et-big">
          <rect x="0" y="0" width="200" height="140" fill="#fff8e1" />
          {/* Masadaki et: 🥩 (kullanıcının seçtiği emoji); tablanın arkasından başlar, her telefonda masaya yaslanır */}
          <text x="89" y="82" textAnchor="middle" dominantBaseline="text-after-edge" fontSize="38" transform="rotate(24 89 74)">🥩</text>
          {/* Masa: üst tabla ve üç ayak (E'nin iki kenarı ve orta kolu), ayaklar aynı hizada */}
          <path d="M30 80 L30 128 M89 80 L89 128 M148 80 L148 128" stroke="#5d4037" strokeWidth="7" strokeLinecap="round" />
          <rect x="20" y="72" width="138" height="12" rx="2" fill="#8d6e63" stroke="#4e342e" strokeWidth="3" />
          {/* Balta üstten ete inmek üzere: ağzı etin üstünde, sapı yukarıda; yanında hareket çizgileri */}
          <g transform="translate(92 18) rotate(258)">{axe(0, 0, 0.72)}</g>
          <path d="M74 6 Q64 16 68 30 M64 2 Q52 16 58 32" stroke="#90a4ae" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="5 4" />
        </svg>
      </div>
      <div className="ev-text">
        <p>{t("etCardText")}</p>
      </div>
    </section>
    <div className="ev-share">
      <WordNumSocial topic="et" onShare={() => void share()} shareBusy={busy} shareIcon={<span aria-hidden>🥩</span>} />
      {note === "saved" && <p className="muted small" role="status">✅ {t("wordNumCardSaved")}</p>}
    </div>
    </>
  );
}

function SuCard() {
  const g = { stroke: "#222", strokeWidth: 6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  const river = "M146 58 C126 68 126 80 146 88 S166 104 146 112 S126 128 146 140";
  const ref = useRef<HTMLElement>(null);
  const [note, setNote] = useState<"" | "shared" | "saved">("");
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (!ref.current || busy) return;
    setBusy(true);
    try {
      const { toCanvas } = await import("html-to-image");
      const canvas = await toCanvas(ref.current, { pixelRatio: 2, backgroundColor: "#124a2f", cacheBust: true });
      const text = [`💧 ${t("suCardTitle")}`, t("suCardText"), "", `${t("wordNumShareCta")} ${SHARE_LINK}`].join("\n");
      const r = await shareCanvas(framedCanvas(canvas), "su-karti.png", text, t("wordNumShare"));
      if (r !== "cancel") setNote(r);
    } catch { /* resim çizilemedi */ }
    setBusy(false);
  };
  return (
    <>
    <section ref={ref} className="ev-card oto-card su-card" aria-label={t("suCardTitle")}>
      <h3 className="wordnum-h ev-title">💧 {t("suCardTitle")}</h3>
      <div className="ev-figs oto-figs" aria-hidden>
        {/* 1) S U */}
        <svg viewBox="0 0 110 80" className="ev-fig"><g {...g}><path d="M42 20 C38 12 14 10 14 24 C14 38 44 38 44 54 C44 70 18 70 12 60" /><path d="M62 14 L62 66 L98 66 L98 14" /></g></svg>
        <span className="ev-arrow">→</span>
        {/* 2) S = dere (yılan gibi kıvrılan su yatağı) */}
        <svg viewBox="0 0 60 80" className="ev-fig"><path d="M40 8 C14 14 14 28 30 36 S46 56 22 72" stroke="#1565c0" strokeWidth="11" fill="none" strokeLinecap="round" /><path d="M40 8 C14 14 14 28 30 36 S46 56 22 72" stroke="#90caf9" strokeWidth="4" fill="none" strokeLinecap="round" /></svg>
        <span className="ev-arrow">+</span>
        {/* 3) U = bardak (içinde su) */}
        <svg viewBox="0 0 60 80" className="ev-fig"><path d="M14 40 L17 70 L43 70 L46 40 Z" fill="#64b5f6" /><g {...g}><path d="M12 10 L17 70 L43 70 L48 10" /></g></svg>
        <span className="ev-arrow">→</span>
        {/* 4) Karlı dağlardan eriyen karla inen dere */}
        <svg viewBox="0 0 200 140" className="ev-fig su-big">
          <rect x="0" y="0" width="200" height="75" fill="#e3f2fd" />
          <rect x="0" y="75" width="200" height="65" fill="#c5e1a5" />
          <polygon points="0,75 45,10 90,75" fill="#8d8d8d" />
          <polygon points="60,75 110,6 160,75" fill="#757575" />
          <polygon points="135,75 172,14 209,75" fill="#8d8d8d" />
          <polygon points="45,10 29.8,32 35,38 40,31 45,39 50,31 55,38 60.2,32" fill="#fff" />
          <polygon points="110,6 92.6,30 98,37 103,30 108,38 113,30 118,37 122,30 127.4,30" fill="#fff" />
          <polygon points="172,14 159.9,34 165,40 170,33 175,40 180,33 184.1,34" fill="#fff" />
          {/* Eriyen kardan inen ince sular */}
          <path d="M120 34 Q132 46 146 58" stroke="#42a5f5" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M166 40 Q156 50 146 58" stroke="#42a5f5" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d={river} stroke="#1565c0" strokeWidth="11" fill="none" strokeLinecap="round" />
          <path d={river} stroke="#90caf9" strokeWidth="4" fill="none" strokeLinecap="round" />
        </svg>
      </div>
      <div className="ev-text">
        <p>{t("suCardText")}</p>
      </div>
    </section>
    <div className="ev-share">
      <WordNumSocial topic="su" onShare={() => void share()} shareBusy={busy} shareIcon={<span aria-hidden>💧</span>} />
      {note === "saved" && <p className="muted small" role="status">✅ {t("wordNumCardSaved")}</p>}
    </div>
    </>
  );
}

/** "Biliyor muydunuz?" kartı: OTO kelimesi kendi resmini çizer (iki O tekerlek, ortadaki T dingil; öğretmenin çizimi). */
function OtoCard() {
  const g = { stroke: "#222", strokeWidth: 7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  // Paylaş: EV kartındaki gibi kartın ekran görüntüsü (PNG) paylaşılır (kullanıcının isteği)
  const ref = useRef<HTMLElement>(null);
  const [note, setNote] = useState<"" | "shared" | "saved">("");
  const [busy, setBusy] = useState(false);
  const share = async () => {
    if (!ref.current || busy) return;
    setBusy(true);
    try {
      const { toCanvas } = await import("html-to-image");
      const canvas = await toCanvas(ref.current, { pixelRatio: 2, backgroundColor: "#124a2f", cacheBust: true });
      const text = [`🚗 ${t("otoCardTitle")}`, t("otoCardText"), "", `${t("wordNumShareCta")} ${SHARE_LINK}`].join("\n");
      const r = await shareCanvas(framedCanvas(canvas), "oto-karti.png", text, t("wordNumShare"));
      if (r !== "cancel") setNote(r);
    } catch { /* resim çizilemedi */ }
    setBusy(false);
  };
  return (
    <>
    <section ref={ref} className="ev-card oto-card" aria-label={t("otoCardTitle")}>
      <h3 className="wordnum-h ev-title">🚗 {t("otoCardTitle")}</h3>
      <div className="ev-figs oto-figs" aria-hidden>
        {/* 1) O T O: büyük T (kullanıcının isteği) */}
        <svg viewBox="0 0 160 70" className="ev-fig"><g {...g}><circle cx="28" cy="38" r="18" /><line x1="62" y1="16" x2="98" y2="16" /><line x1="80" y1="16" x2="80" y2="58" /><circle cx="132" cy="38" r="18" /></g></svg>
        <span className="ev-arrow">→</span>
        {/* 2) T takla atar: ters T (⊥) iki O'nun arasında */}
        <svg viewBox="0 0 160 70" className="ev-fig"><g {...g}><circle cx="28" cy="38" r="18" /><line x1="62" y1="56" x2="98" y2="56" stroke="#c62828" /><line x1="80" y1="14" x2="80" y2="56" stroke="#c62828" /><circle cx="132" cy="38" r="18" /></g></svg>
        <span className="ev-arrow">→</span>
        {/* 3) Ters T'nin yatay çizgisi tekerleklerin (O) içine, ortasına kadar girer */}
        <svg viewBox="0 0 160 110" className="ev-fig oto-big"><g {...g}><circle cx="30" cy="62" r="22" /><circle cx="30" cy="62" r="5" fill="#222" /><circle cx="130" cy="62" r="22" /><circle cx="130" cy="62" r="5" fill="#222" /><line x1="30" y1="62" x2="130" y2="62" stroke="#c62828" /><line x1="80" y1="10" x2="80" y2="62" stroke="#c62828" /></g></svg>
        <span className="ev-arrow">→</span>
        {/* 4) At arabası arkadan: iki tekerlek (O), dingil ters duran büyük T (⊥, haç değil; yatay çizgi tekerleklere girer; kullanıcının isteği) */}
        <svg viewBox="0 0 160 120" className="ev-fig oto-big oto-cart">
          <line x1="80" y1="8" x2="80" y2="80" stroke="#c62828" strokeWidth="13" strokeLinecap="round" />
          {/* Dingil tekerleklerin arkasında kalır: kırmızı kahverengi tekerleklerin üstüne gelmez (kullanıcının isteği) */}
          <line x1="24" y1="80" x2="136" y2="80" stroke="#c62828" strokeWidth="13" strokeLinecap="round" />
          <rect x="8" y="42" width="18" height="76" rx="8" fill="#6d4c41" stroke="#222" strokeWidth="4" />
          <rect x="134" y="42" width="18" height="76" rx="8" fill="#6d4c41" stroke="#222" strokeWidth="4" />
          <circle cx="17" cy="80" r="4" fill="#c62828" />
          <circle cx="143" cy="80" r="4" fill="#c62828" />
        </svg>
        <span className="ev-arrow">→</span>
        {/* 5) Tam araba (üstten): iki OTO = 4 tekerlek; önde mavi T, arkada kırmızı ⊥, dikey çizgiler birleşip şase olur (kullanıcının isteği) */}
        <svg viewBox="0 0 160 184" className="ev-fig oto-big oto-car4">
          <line x1="24" y1="36" x2="136" y2="36" stroke="#1565c0" strokeWidth="13" strokeLinecap="round" />
          <line x1="80" y1="36" x2="80" y2="92" stroke="#1565c0" strokeWidth="13" strokeLinecap="round" />
          <line x1="80" y1="92" x2="80" y2="148" stroke="#c62828" strokeWidth="13" strokeLinecap="round" />
          <line x1="24" y1="148" x2="136" y2="148" stroke="#c62828" strokeWidth="13" strokeLinecap="round" />
          <rect x="8" y="8" width="18" height="56" rx="8" fill="#6d4c41" stroke="#222" strokeWidth="4" /><rect x="134" y="8" width="18" height="56" rx="8" fill="#6d4c41" stroke="#222" strokeWidth="4" /><rect x="8" y="120" width="18" height="56" rx="8" fill="#6d4c41" stroke="#222" strokeWidth="4" /><rect x="134" y="120" width="18" height="56" rx="8" fill="#6d4c41" stroke="#222" strokeWidth="4" />
          <circle cx="17" cy="36" r="4" fill="#1565c0" /><circle cx="143" cy="36" r="4" fill="#1565c0" />
          <circle cx="17" cy="148" r="4" fill="#c62828" /><circle cx="143" cy="148" r="4" fill="#c62828" />
        </svg>
      </div>
      <div className="ev-text">
        <p>{t("otoCardText")}</p>
      </div>
    </section>
    <div className="ev-share">
      <WordNumSocial topic="oto" onShare={() => void share()} shareBusy={busy} shareIcon={<span aria-hidden>🚗</span>} />
      {note === "saved" && <p className="muted small" role="status">✅ {t("wordNumCardSaved")}</p>}
    </div>
    </>
  );
}

/** 19 kartları (Atatürk ve 19, 19'un sırları) gösterilsin mi: şimdilik kapalı (kullanıcının isteği). */
const SHOW_19_CARDS = false as boolean;

/** Bir kelimenin hesabı: harf taşları, toplam ve kök değeri. */
/** Ara adımlar yazı olarak: " → 3 + 7 = 10 → 1 + 0 = 1". */
function stepsText(n: number): string {
  let out = "";
  while (n > 9) { const next = [...String(n)].reduce((a, d) => a + Number(d), 0); out += ` → ${[...String(n)].join(" + ")} = ${next}`; n = next; }
  return out;
}

/** Sonucu paylaş: ekrandaki kart resim olarak paylaşılır; yazı da panoya kopyalanır (Facebook hazır yazıyı almaz). */
function ResultShare({ text, card }: { text: string; card: Omit<CardData, "totalLabel" | "rootLabel" | "footer"> }) {
  const [note, setNote] = useState<"" | "shared" | "saved">("");
  const go = async () => {
    const r = await shareCard({ ...card, totalLabel: t("wordNumTotal"), rootLabel: t("wordNumRoot"), footer: "Word Uzay Okey · ylmzsav-coder.github.io/cinAli" }, text, t("wordNumShare"));
    if (r !== "cancel") setNote(r);
  };
  return (
    <div className="wordnum-result-share">
      <button type="button" className="wordnum-share-btn" onClick={() => void go()}>📤 {t("wordNumShare")}</button>
      {note === "saved" && <p className="muted small" role="status">✅ {t("wordNumCardSaved")}</p>}
    </div>
  );
}

function resultShareText(title: string, word: string, line: string, total: number, root: number): string {
  return [`🔢 ${title} — Word Uzay Okey`, `${word}: ${line} = ${total}${stepsText(total)}`, `${t("wordNumTotal")}: ${total} · ${t("wordNumRoot")}: ${root}`, "", `${t("wordNumShareCta")} ${SHARE_LINK}`].join("\n");
}

/** Tek basamağa inene dek her adım: 37 → 3 + 7 = 10 → 1 + 0 = 1. */
function RootSteps({ n }: { n: number }) {
  const steps: [number, number][] = [];
  while (n > 9) { const next = [...String(n)].reduce((a, d) => a + Number(d), 0); steps.push([n, next]); n = next; }
  return <>{steps.map(([from, to], i) => <span key={i} className="wordnum-step"> → {[...String(from)].join(" + ")} = <b>{to}</b></span>)}</>;
}

/** Sayaç: toplam ve kök değeri yan yana, sayılar kırmızı. */
function RootCounter({ total, root }: { total: number; root: number }) {
  return (
    <div className="wordnum-counter">
      <div className="wordnum-total"><small>{t("wordNumTotal")}</small><b>{total}</b></div>
      <div className="wordnum-root"><small>{t("wordNumRoot")}</small><b>{root}</b></div>
    </div>
  );
}

function Breakdown({ word, share = false }: { word: string; share?: boolean }) {
  const r = wordNumber(word);
  if (!r.letters.length) return null;
  return (
    <>
      <div className="wordnum-letters">
        {r.letters.map((l, i) => (
          <span key={i} className="wordnum-tile"><b>{l}</b><small>{r.parts[i]}</small></span>
        ))}
      </div>
      <p className="wordnum-sum">
        {r.parts.join(" + ")} = <b>{r.total}</b><RootSteps n={r.total} />
      </p>
      <RootCounter total={r.total} root={r.root} />
      {share && <ResultShare text={resultShareText(t("wordNumTitle"), r.letters.join(""), r.parts.join(" + "), r.total, r.root)}
        card={{ title: `🔢 ${t("wordNumTitle")}`, letters: r.letters, subs: r.parts, line: `${r.parts.join(" + ")} = ${r.total}${stepsText(r.total)}`, total: r.total, root: r.root }} />}
    </>
  );
}

const STEP = 600;
/** Uzay ve ışığın altındaki gruplar (sırası sabit: enerji, denizler, okyanuslar; deniz, balık, kanatlı, kara, ülke ve İstanbul mahalleleri listeleri kullanıcı isteğiyle kaldırıldı). Yeni grup buraya eklenir. */
/** Kelimeleri kalem hareketi toplamına göre sıralar (eşitlerde ilk sıra korunur). */
const byTotal = (words: string[]) => [...words].sort((a, b) => wordNumber(a).total - wordNumber(b).total);
const EXTRA_GROUPS = [
  { cls: "wordnum-energy", noteCls: "wordnum-energy-note", icon: "⚡", title: "wordNumGroupEnergy", words: ENERGY_WORDS, note: "wordNumEnergyNote" },
  // Denizler: yalın adı ("Denizi" olmadan) tam 16 (kök 7) ve tam 17 (kök 8) olanlar; okyanusların hemen üstünde; okyanuslar en altta (kullanıcının isteği)
  { cls: "wordnum-sea-table", noteCls: "", icon: "⛵", title: "wordNumSeaTitle", words: [...SEA16_WORDS, ...SEA17_WORDS, ...SEAFULL7_WORDS, ...SEAFULL8_WORDS], note: "wordNumSeaNote",
    // Yalın adlar ve "… Denizi" adları tek listede: yediler ve sekizler (kullanıcının isteği)
    // Toplama göre küçükten büyüğe (8, 17, 26, 35…): aynı toplamlar alt alta (kullanıcının isteği)
    parts: [{ icon: "7️⃣", label: "wordNumSea16", words: byTotal([...SEA16_WORDS, ...SEAFULL7_WORDS]) }, { icon: "8️⃣", label: "wordNumSea17", words: byTotal([...SEA17_WORDS, ...SEAFULL8_WORDS]) }] },
  // Okyanuslar tablosu kaldırıldı (kullanıcının isteği, 25.12.2026)
  // Dağlar: grupların en sonunda (kullanıcının isteği: sayfanın en altına)
  { cls: "wordnum-mountain-table", noteCls: "", icon: "⛰️", title: "wordNumMountainTitle", words: [...MOUNTAIN7_WORDS, ...MOUNTAIN8_WORDS], note: "wordNumMountainNote",
    parts: [{ icon: "7️⃣", label: "wordNumMountain7", words: MOUNTAIN7_WORDS }, { icon: "8️⃣", label: "wordNumMountain8", words: MOUNTAIN8_WORDS }] },
] as { cls: string; noteCls: string; icon: string; title: StringKey; words: string[]; note: StringKey | ""; parts?: { icon: string; label: StringKey; words: string[] }[] }[];
/** Bazı kelimelerin yanında gösterilen küçük resim (emoji). */
const WORD_EMOJI: Record<string, string> = { MELEK: "🕊️" };
/** Hazırlayanın kısa otobiyografisi (kullanıcı yazacak; boşken "yakında" görünür). Depo herkese açık: doğum tarihi / yeri gibi kişisel bilgi yazılmaz. */
const AUTHOR_BIO: string[] = [
  "Merhaba, ben Yılmaz. İstanbul'da yaşıyorum.",
  "İnşaat sektöründe faaliyet gösteriyorum. Bu sektöre 2013 yılında bir inşaat şirketinde şantiye şefi olarak başladım. Kısa sürede müdür oldum; firma sahibi şirketten bir dönem uzak kalmak zorunda kalınca şirketi ben yönettim, inşaatları tek başıma yürütmeye başladım ve böylece müteahhitliğe yükseldim. Sonra kendi şirketimi kurdum; bugün de inşaat sektöründe çalışmaya devam ediyorum.",
  "2017 yılında UZAY kelimesinin içinde UZA-Y (UZA) kelimesini fark ettim. Uzay, yani evren, sürekli genişliyor, uzuyor. O andan sonra bütün kelimeleri incelemeye başladım ve araştırmalarım hâlâ sürüyor. Benim gözümde kelimeler, içlerinde sakladıkları kelimelerle kendilerini anlatıyor. Örneğin YARATMA kelimesinde ARA, ATMA ve TAM saklı: TAM, ARA, ATMA. Kelime kendi içinde, kendi anlamıyla ilgili bize bir mesaj veriyor. Bunun gibi yüzlerce kelime var. Çizgi hesabını kimseden öğrenmedim, kendim tespit ettim. Kelimeler üzerine farklı çalışmalarım da var; ilerleyen zamanda paylaşacağım.",
  "Okey'i sayılar yerine harflerle, kelimelerle oynama fikri uzun zamandır fikrimdeydi. Bilgisayar mühendisi kuzenime anlattığımda \"Oyunu yapay zekâya anlat, o kursun\" dedi; rahat bir yol bulunca hemen işe koyuldum. Böylece Word Uzay Okey doğdu.",
  "Oyunda dört kategori var. Çayhane'den Sosyete'ye uzanan bu yükseliş serüvenine herkesin katılmasını istiyorum. İlkokulda hep yanımızda olan Cin Ali, şimdi oyunda da yanımızda. En çok istediğim, Cin Ali'nin herkesin ıstakasında olması; o yanımızda olunca daha güçlü oluruz. İnsanların değişik bir oyunla buluşmasını ve kelimelerin gizemlerini fark etmelerini istiyorum. Kök sayfasını da bu yüzden kurdum.",
];
const AUTHOR_IMG = `${import.meta.env.BASE_URL}yilmaz-savas.jpg`;
const SHARE_LINK = "https://ylmzsav-coder.github.io/cinAli/";

const SPACE = new Set([...SPACE_WORDS, ...SPACE_EXTRA_WORDS]);
/** Bütün yediler / sekizler listesinin başındaki renkli taşlar. */
// En başta ayrı kutu yok: uzay altılısı, ışık 12'lisi ve enerji üçlüsü diğer kelimeler gibi
// beyaz taşlarda, kendi harf sayısının grubunda yer alır (sözlükte olmasalar da listeye eklenir).
const SPECIAL7: { cls: string; words: string[] }[] = [];
const SPECIAL8: { cls: string; words: string[] }[] = [];
const EXTRA7 = [...SPACE_WORDS, ...LIGHT_WORDS];
const EXTRA8 = ENERGY_WORDS;

/** Kelimelerin Kök Değeri: harflerin kalem hareketleri toplanır, rakamları tek basamağa indirilir. */
export function WordNumber({ onBack }: { onBack: () => void }) {
  // Profilim gibi dikey açılır (kullanıcının isteği, 25.12.2026); çıkınca yatay oyun ekranına döner
  useEffect(() => { void setPortraitPage(true); return () => { void setPortraitPage(false); }; }, []);
  const [word, setWord] = useState("");
  const [bioOpen, setBioOpen] = useState(false);
  const [power, setPower] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState(0);
  // Bütün yediler / sekizler listesi
  const [allOpen, setAllOpen] = useState(false);
  const [all8Open, setAll8Open] = useState(false);
  const [famousOpen, setFamousOpen] = useState(false);
  const [famous8Open, setFamous8Open] = useState(false);
  const tableRef = useRef<HTMLTableElement>(null);
  const [card, setCard] = useState<string | null>(null);
  // Sayfa en üstten açılır (menüde aşağı kaydırılmış olsa bile)
  useEffect(() => { window.scrollTo(0, 0); }, []);
  // Tablodan kelime seçilince sonuç görünür olsun
  useEffect(() => { if (picked) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [picked]);
  // Klavye açılınca yazı kutusu klavyenin altında kalmasın: sayfanın altına boşluk eklenir ve kutu ekranın üstüne kaydırılır
  // (tam ekranda telefon sayfayı küçültmez, klavye sayfanın üstüne açılır)
  const inputRef = useRef<HTMLInputElement>(null);
  // Fotoğraf sütununun üstü "Çizgi sayısal hesabı" kartının üstüyle aynı hizada (kullanıcının isteği)
  const topRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLElement>(null);
  const [authorTop, setAuthorTop] = useState(0);
  useLayoutEffect(() => {
    const top = topRef.current, box = boxRef.current;
    if (!top || !box || typeof ResizeObserver === "undefined") return;
    const fit = () => {
      const side = window.matchMedia("(min-width: 561px)").matches;
      setAuthorTop(side ? Math.max(0, Math.round(box.getBoundingClientRect().top - top.getBoundingClientRect().top)) : 0);
      // Kartın altı TikTok düğmesinin altıyla aynı hizada: kart ve sağ sütun aynı boy (kullanıcının isteği)
      const tt = top.querySelector(".wordnum-tt-btn");
      box.style.minHeight = side && tt ? `${Math.round(tt.getBoundingClientRect().bottom - box.getBoundingClientRect().top)}px` : "";
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(top);
    return () => ro.disconnect();
  }, []);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!typing) return;
    const lift = () => inputRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    const timers = [80, 350, 700].map((ms) => window.setTimeout(lift, ms));
    window.visualViewport?.addEventListener("resize", lift);
    return () => { timers.forEach(clearTimeout); window.visualViewport?.removeEventListener("resize", lift); };
  }, [typing]);
  const hasResult = wordNumber(word).letters.length > 0;
  if (power) return <WordPower onBack={() => { setPower(false); window.scrollTo(0, 0); }} />;
  return (
    <div className={`page wordnum-page${typing ? " wordnum-typing" : ""}`}>
      {/* En üstte: Akış'taki gibi bombeli çerçevede başlık, sağ üst köşede kırmızı çıkış (ana menüye; Geri düğmesi
          ve 1 2 3 4 kutusu kaldırıldı — kullanıcının isteği, 25.12.2026) */}
      <div className="wordnum-hero-row">
        {/* Geri yerine başlığın sol köşesinde ✕ (profil penceresindeki gibi; kullanıcının isteği, 25.12.2026) */}
        <button type="button" className="wordnum-x" onClick={onBack} aria-label={t("close")} title={t("close")}>✕</button>
        <h1 className="wordnum-title feed-hero wordnum-hero"><span className="feed-hero-brand">{t("wordNumTitle").toLocaleUpperCase(uiLang())}</span></h1>
      </div>
      {/* Üst bölüm: solda çizgi hesabı, sağda sayfayı hazırlayanın fotoğrafı ve adı */}
      <header className="wordnum-top" ref={topRef}>
        <div className="wordnum-top-text">
          {/* Adının kader sayısı: sayfanın en üstünde, başlığın altında; çizgi hesabı kutu içinde */}
          <section className="wordnum-stroke-box" ref={boxRef}>
          {/* Yatay ekranda Geri: "Çizgi sayısal hesabı" yazısının yanında (kullanıcının isteği, 25.12.2026); dikeyde Otobiyografi'nin üstünde */}
          <div className="wordnum-stroke-head">
            <h3 className="wordnum-h">✏️ {t("wordNumStrokeTitle")}</h3>
          </div>
          <input ref={inputRef} className="wordnum-input" value={word} maxLength={24} autoCapitalize="characters" spellCheck={false}
            enterKeyHint="done" placeholder={t("wordNumPlaceholder")} aria-label={t("wordNumPlaceholder")}
            onChange={(e) => setWord(e.target.value)} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
          {hasResult && (
            <div className="wordnum-result" aria-live="polite" ref={resultRef}>
              <Breakdown word={word} share />
            </div>
          )}
          {/* "Büyük harfle yazılış sayılır…" açıklaması kaldırıldı: ET örneğinde açıklama var (kullanıcının isteği) */}
          {/* Nasıl sayılır? Örnek: ET — çizgi sayısal hesabı kartının içinde, tek kart (kullanıcının isteği) */}
          <div className="stroke-demo-top stroke-demo-in"><StrokeDemo compact /></div>
          </section>
        </div>
        <figure className="wordnum-author" style={authorTop ? { marginTop: authorTop } : undefined}>
          {/* Geri: Facebook düğmesinin sol üstünde, ana menüye (kullanıcının isteği, 25.12.2026; sağ üstteki çıkış kaldırıldı) */}
          <img src={AUTHOR_IMG} alt={t("wordNumAuthor")} width={172} height={117} />
          {/* "Hazırlayan:" beyaz, ad mavi */}
          <figcaption>{(() => {
            const full = t("wordNumAuthor"), name = "Yılmaz Savaş", i = full.indexOf(name);
            return i < 0 ? full : <><span className="author-label">{full.slice(0, i)}</span><span className="author-name">{name}</span>{full.slice(i + name.length)}</>;
          })()}</figcaption>
          {/* Geri: Otobiyografi düğmesinin hemen üstünde, ana menüye (kullanıcının isteği, 25.12.2026) */}
          {/* Otobiyografi: Facebook düğmesinin üstünde (kullanıcının isteği, 25.12.2026) */}
          <button type="button" className="login-btn wordnum-fb-btn wordnum-bio-btn" onClick={() => setBioOpen(true)}>
            <span className="login-ico" aria-hidden>📖</span><span className="login-text">{t("wordNumBio")}</span>
          </button>
          {/* Facebook, Twitter, TikTok kaldırıldı; yerinde "Kelimelerin Gücü" (kullanıcının isteği, 25.12.2026) */}
          <div className="wordnum-hero-row wordnum-power-row">
            {/* Ana menüdeki Kelimelerin Kök Değeri düğmesinin aynısı: parlak siyah, solda √ (kullanıcının isteği, 25.12.2026) */}
            <button type="button" className="login-btn login-email wordnum-power-btn" onClick={() => { setPower(true); window.scrollTo(0, 0); }}>
              <span className="login-ico" aria-hidden>√</span><span className="login-text">{t("wordPowerBtn").toLocaleUpperCase(uiLang())}</span>
            </button>
          </div>
        </figure>
      </header>
      {/* Çizgi çalışması: G, P, B, Ü — çizgi sayısal hesabı kartının altında (Harf sayısal hesabıyla yer değişti; kullanıcının isteği) */}
      <StrokeExtras />
      {/* Harf sayısal hesabı kaldırıldı (kullanıcının isteği, 25.12.2026) */}
      <EvCard />
      {/* SU kartı: EV kartının altında (kullanıcının isteği; öğretmenin çizimi) */}
      <SuCard />
      {/* OTO kartı: SU kartının altında (kullanıcının isteği, OTO ile SU yer değişti) */}
      <OtoCard />
      {/* ET kartı: OTO kartının altında (kullanıcının isteği; öğretmenin fikri) */}
      <EtCard />
      {/* Uzay ve ışık tablosunun üstünde: özel sayılar kutusu */}
      <section className="wordnum-special"><p className="wordnum-h">{t("wordNumSpecial")}</p></section>
      <h3 className="wordnum-h">🌌💡 {t("wordNumSpace")}</h3>
      <table ref={tableRef} className="wordnum-table">
        <thead>
          <tr><th>{t("wordNumWord")}</th><th>{t("wordNumStrokes")}</th><th>{t("wordNumTotal")}</th><th>{t("wordNumRoot")}</th></tr>
        </thead>
        <tbody>
          {([["space", SPACE_WORDS], ["light", LIGHT_WORDS]] as const).map(([g, list]) => [
            <tr key={g} className={`wordnum-group ${g}`} data-share={g}><td colSpan={4}>{g === "space" ? `🌌 ${t("wordNumGroupSpace")}` : `💡 ${t("wordNumGroupLight")}`}</td></tr>,
            ...list.map((w) => {
              const s = wordNumber(w);
              return (
                <tr key={`${g}-${w}`} data-share={g} onClick={() => { setWord(w); setPicked((n) => n + 1); }}>
                  <td><b>{w}</b></td><td>{s.parts.join("+")}</td><td>{s.total}</td><td><b className="wordnum-seven">{s.root}</b> ✅</td>
                </tr>
              );
            }),
            // Uzay altılısının ihtimal notu: kendi grubunun hemen altında
            ...(g === "space" ? [<tr key="space-note" className="wordnum-note-row" data-share="space"><td colSpan={4} className="muted small wordnum-space-note">{t("wordNumSpaceNote")}</td></tr>] : []),
            // KARA DELİK: altılının altında ayrı satır (toplamı 25, kök değeri yine 7)
            ...(g === "space" ? SPACE_EXTRA_WORDS.map((w) => {
              const s = wordNumber(w);
              return (
                <tr key={`space-extra-${w}`} className="wordnum-space-extra" data-share="space" onClick={() => { setWord(w); setPicked((n) => n + 1); }}>
                  <td><b>{w}</b></td><td>{s.parts.join("+")}</td><td>{s.total}</td><td><b className="wordnum-seven">{s.root}</b> ✅</td>
                </tr>
              );
            }) : []),
            // Uzay 7'lisinin altında Paylaş: tablonun bu bölümünün ekran görüntüsü paylaşılır (kullanıcının isteği)
            ...(g === "space" ? [<tr key="space-share" className="wordnum-share-row"><td colSpan={4}><TableShare group="space" topic="uzay" tableRef={tableRef} name="uzay-7lisi.png" title={t("wordNumGroupSpace")} /></td></tr>] : []),
          ])}
        </tbody>
      </table>
      {EXTRA_GROUPS.map((g) => (
        <div key={g.cls}>
          <h3 className="wordnum-h">{g.icon} {t(g.title)}</h3>
          <table className={`wordnum-table wordnum-extra ${g.cls}`}>
            <thead>
              <tr><th>{t("wordNumWord")}</th><th>{t("wordNumStrokes")}</th><th>{t("wordNumTotal")}</th><th>{t("wordNumRoot")}</th></tr>
            </thead>
            <tbody>
              {(g.parts ?? [{ icon: "", label: null, words: g.words }]).map((pt) => [
                // Ara başlık (meyveler / sebzeler)
                ...(pt.label ? [<tr key={`${g.cls}-h-${pt.label}`} className="wordnum-group"><td colSpan={4}>{pt.icon} {t(pt.label, { n: pt.words.length })}</td></tr>] : []),
                ...pt.words.map((w) => {
                  const s = wordNumber(w);
                  return (
                    <tr key={`${g.cls}-${w}`} onClick={() => { setWord(w); setPicked((n) => n + 1); }}>
                      <td><b>{w}</b>{WORD_EMOJI[w] ? <span className="wordnum-word-emoji" aria-hidden> {WORD_EMOJI[w]}</span> : null}</td><td>{s.parts.join("+")}</td><td>{s.total}</td><td><b className="wordnum-seven">{s.root}</b> ✅</td>
                    </tr>
                  );
                }),
              ])}
            </tbody>
          </table>
          {g.note && <p className={`muted small wordnum-group-note ${g.noteCls}`}>{t(g.note)}</p>}
          {g.cls === "wordnum-sea-table" && <Sea74Card />}
          {/* "Atatürk ve 19" ve "19'un sırları" kartları şimdilik sayfadan kaldırıldı (kullanıcının isteği, 22.12.2026;
              "ileride bakarız"): bileşenler (Ataturk19Card, Secrets19Card) ve çevirileri duruyor, geri koymak için bu iki satır yeter. */}
          {SHOW_19_CARDS && g.cls === "wordnum-mountain-table" && <Ataturk19Card />}
          {SHOW_19_CARDS && g.cls === "wordnum-mountain-table" && <Secrets19Card />}
        </div>
      ))}
      {/* Beğen | Yorum: Ünlü 7'lilerin üstünde, bu bölümün en üst sırasında (kullanıcının isteği, 25.12.2026) */}
      <WordNumSocial />
      {/* Ünlü 7'liler: sayfanın altında, kök 7 ve kök 8 düğmelerinin en üstünde (kullanıcının isteği) */}
      <button type="button" className="big wordnum-famous-btn" aria-expanded={famousOpen} onClick={() => setFamousOpen((o) => !o)}>
        {famousOpen ? `✖ ${t("wordNumHide")}` : `⭐ ${t("famousSevens")}`}
      </button>
      {famousOpen && <FamousSevens />}
      {/* Ünlü 8'ler: Ünlü 7'lilerin altında (kullanıcının isteği) */}
      <button type="button" className="big wordnum-famous-btn wordnum-famous8-btn" aria-expanded={famous8Open} onClick={() => setFamous8Open((o) => !o)}>
        {famous8Open ? `✖ ${t("wordNumHide")}` : `🌟 ${t("famousEights")}`}
      </button>
      {famous8Open && <FamousSevens list={FAMOUS_EIGHTS} groupNames={EIGHT_GROUPS} title={t("famousEights")} icon="🌟" />}
      <button type="button" className="big wordnum-all-btn" aria-expanded={allOpen} onClick={() => setAllOpen((o) => !o)}>
        {allOpen ? `✖ ${t("wordNumHide")}` : <><span className="wordnum-btn-label">{t("wordNumAll")}</span><RootCount root={7} /></>}
      </button>
      <button type="button" className="big wordnum-all8-btn" aria-expanded={all8Open} onClick={() => setAll8Open((o) => !o)}>
        {all8Open ? `✖ ${t("wordNumHide")}` : <><span className="wordnum-btn-label">{t("wordNumAll8")}</span><RootCount root={8} /></>}
      </button>
      {allOpen && <AllRootList root={7} specials={SPECIAL7} extra={EXTRA7} onCard={setCard} />}
      {all8Open && <AllRootList root={8} specials={SPECIAL8} extra={EXTRA8} onCard={setCard} />}
      {/* Kuruluş tarihi: sayfanın en altında */}
      {typeof __ROOT_COUNTS__ !== "undefined" && __ROOT_COUNTS__.all ? (
        <p className="wordnum-dict-total">📖 {t("wordNumDictTotal", { n: formatNumber(__ROOT_COUNTS__.all) })}</p>
      ) : null}
      <p className="wordnum-founded">{t("wordNumFounded")}</p>
      {bioOpen && (
        <div className="modal-bg" onClick={() => setBioOpen(false)}>
          <div className="modal wordnum-bio" role="dialog" aria-label={t("wordNumBio")} onClick={(e) => e.stopPropagation()}>
            <h3 className="wordnum-h">📖 {t("wordNumBio")}</h3>
            <img src={AUTHOR_IMG} alt="" className="wordnum-bio-img" />
            <h4 className="wordnum-bio-name">Yılmaz Savaş</h4>
            {AUTHOR_BIO.length ? AUTHOR_BIO.map((x, i) => <p key={i}>{x}</p>) : <p className="muted">{t("wordNumBioSoon")}</p>}
            <div className="modal-actions"><button type="button" className="primary" onClick={() => setBioOpen(false)}>{t("close")}</button></div>
          </div>
        </div>
      )}
      {card && (
        <div className="modal-bg" onClick={() => setCard(null)}>
          <div className={`modal wordnum-card${SPACE.has(card) ? " space" : ""}`} role="dialog" aria-label={card} onClick={(e) => e.stopPropagation()}>
            <div className="wordnum-result"><Breakdown word={card} /></div>
            <div className="modal-actions"><button type="button" className="primary" onClick={() => setCard(null)}>{t("close")}</button></div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Ünlü 7'liler: konularına göre gruplu kartlar. */
function FamousSevens({ list = FAMOUS_SEVENS, groupNames = SEVEN_GROUPS, title = t("famousSevens"), icon = "⭐" }: { list?: Seven[]; groupNames?: Record<SevenGroup, { tr: string; en: string }>; title?: string; icon?: string }) {
  const lang = uiLang() === "tr" ? "tr" : "en";
  const groups = Object.keys(groupNames) as SevenGroup[];
  return (
    <section className="famous7" aria-label={title}>
      <h3 className="wordnum-h">{icon} {title} <small className="muted">({list.length})</small></h3>
      {groups.map((g) => (
        <div key={g} className="famous7-group">
          <h4>{groupNames[g][lang]}</h4>
          <div className="famous7-cards">
            {/* Uzundan kısaya: benzer boydaki kartlar yan yana gelir, boşluk kalmaz */}
            {list.filter((s) => s.group === g)
              .map((s, i) => ({ s, i, len: s[lang].title.length + s[lang].items.length }))
              .sort((a, b) => b.len - a.len || a.i - b.i)
              .map(({ s }) => (
              <article key={s.en.title} className="famous7-card">
                <span className="famous7-icon" aria-hidden>{s.icon}</span>
                <div><b>{s[lang].title}</b><p>{s[lang].items}</p></div>
              </article>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

/** Türk alfabesi (29 harf): harfin sırası 1'den 29'a. */
const TR_ALPHABET = "ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ";
/** Harf sırası hesabı: her harfin alfabedeki sırası yazılır, sayıların rakamları tek tek toplanır, tek basamağa indirilir. */
export function alphaNumber(word: string) {
  const letters = [...word.toLocaleUpperCase("tr")].filter((c) => TR_ALPHABET.includes(c));
  const nums = letters.map((c) => TR_ALPHABET.indexOf(c) + 1);
  const digits = nums.flatMap((n) => [...String(n)].map(Number));
  const total = digits.reduce((a, b) => a + b, 0);
  return { letters, nums, digits, total, root: digitalRoot(total) };
}


/**
 * Kelimelerin Gücü sayfası (kullanıcının isteği, 25.12.2026): hazırlayanın paylaştığı kartlar; her kartın altında
 * Beğen | Yorum | Paylaş. Kartlar uygulamaya gömülü değil, web'den çekilir (kullanıcının isteği): public/power/cards.json
 * (yeni kart en üste) ve resimleri GitHub Pages'te durur; yeni kart Pages yayınından birkaç dakika sonra
 * web'de ve Play'deki bütün uygulamalarda görünür (mağaza güncellemesi gerekmez). İnternet yoksa son görülen liste.
 * id: küçük harf/rakam/tire (sunucuda beğeni/yorum konusu "guc_<id>").
 */
type PowerCard = { id: string; title: string; img: string };
const POWER_BASE = Capacitor.isNativePlatform() ? SHARE_LINK : new URL(".", document.baseURI).href;
const POWER_CACHE = "wordokey.powerCards";
const POWER_FALLBACK: PowerCard[] = [{ id: "uzay", title: "UZAY › UZA-Y › UZA", img: "power/uzay.jpg" }];
const powerImg = (c: PowerCard) => new URL(c.img, POWER_BASE).href;
function cachedPower(): PowerCard[] {
  try { const v = JSON.parse(localStorage.getItem(POWER_CACHE) || "null"); if (Array.isArray(v)) return v as PowerCard[]; } catch { /* yok */ }
  return POWER_FALLBACK;
}

function WordPower({ onBack }: { onBack: () => void }) {
  const [busy, setBusy] = useState(false);
  const [cards, setCards] = useState<PowerCard[]>(cachedPower);
  useEffect(() => {
    let live = true;
    fetch(new URL("power/cards.json?t=" + Date.now(), POWER_BASE).href, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((v: unknown) => {
        if (!Array.isArray(v)) return;
        const list = v.filter((c): c is PowerCard => !!c && typeof c.id === "string" && /^[a-z0-9-]{1,32}$/.test(c.id) && typeof c.title === "string" && typeof c.img === "string");
        if (!live) return;
        setCards(list);
        try { localStorage.setItem(POWER_CACHE, JSON.stringify(list)); } catch { /* dolu */ }
      })
      .catch(() => { /* internet yok: son görülen liste */ });
    return () => { live = false; };
  }, []);
  // Paylaş: kartın resmi tuvale çizilip ortak paylaşım yoluyla gönderilir (Android: Capacitor Share, web: navigator.share)
  const share = async (c: PowerCard) => {
    if (busy) return;
    setBusy(true);
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = powerImg(c);
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
      canvas.getContext("2d")!.drawImage(img, 0, 0);
      const text = [`✨ ${t("wordPowerTitle")}: ${c.title}`, "", `${t("wordNumShareCta")} ${SHARE_LINK}`].join("\n");
      await shareCanvas(canvas, `kelimelerin-gucu-${c.id}.png`, text, t("wordNumShare"));
    } catch { /* resim yüklenemedi */ }
    setBusy(false);
  };
  return (
    <div className="page wordnum-page wordpower-page">
      <div className="wordnum-hero-row">
        {/* Geri yerine başlığın sol köşesinde ✕ (profil penceresindeki gibi; kullanıcının isteği, 25.12.2026) */}
        <button type="button" className="wordnum-x" onClick={onBack} aria-label={t("close")} title={t("close")}>✕</button>
        <h1 className="wordnum-title feed-hero wordnum-hero"><span className="feed-hero-brand">{t("wordPowerTitle").toLocaleUpperCase(uiLang())}</span></h1>
      </div>
      {cards.length === 0 ? (
        <section className="ev-card wordpower-empty"><p>🗂️ {t("wordPowerSoon")}</p></section>
      ) : cards.map((c) => (
        <section key={c.id} className="ev-card wordpower-card" aria-label={c.title}>
          <h3 className="wordnum-h">{c.title}</h3>
          <img src={powerImg(c)} alt={c.title} className="wordpower-img" crossOrigin="anonymous" />
          <WordNumSocial topic={"guc_" + c.id} onShare={() => void share(c)} shareBusy={busy} />
        </section>
      ))}
    </div>
  );
}
