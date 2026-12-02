import { useEffect, useMemo, useRef, useState } from "react";
import { formatNumber, t, uiLang, type StringKey } from "../i18n";
import { FAMOUS_SEVENS, SEVEN_GROUPS, type SevenGroup } from "../sevens";
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { BIRD16_WORDS, BIRD17_WORDS, ENERGY_WORDS, FISH_WORDS, LAND16_WORDS, LAND17_WORDS, PLANT16_WORDS, PLANT17_WORDS, CITY7_WORDS, CITY8_WORDS, IST7_WORDS, IST8_WORDS, MAH16_WORDS, MAH17_WORDS, COUNTRY7_WORDS, COUNTRY8_WORDS, FRUIT7_WORDS, FRUIT8_WORDS, VEG7_WORDS, VEG8_WORDS, LIGHT_WORDS, SEA_WORDS, SPACE_WORDS, digitalRoot, wordNumber } from "../strokes";
import { StrokeDemo } from "./StrokeDemo";
import { WordNumSocial } from "./WordNumSocial";

/** Kayıtlı liste: kök değeri 7 olan bütün sözlük kelimeleri (tools/kok7.ts üretir). */
let sevensCache: Promise<{ total: number; words: string[] }> | null = null;
function loadSevens() {
  if (!sevensCache) {
    const v = (typeof __DICT_VERSIONS__ !== "undefined" && __DICT_VERSIONS__["kok7-tr"]) || "";
    sevensCache = fetch(`./dict/kok7-tr.txt${v ? `?v=${v}` : ""}`)
      .then((r) => (r.ok ? r.text() : Promise.reject(r.status)))
      .then((text) => {
        const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
        const total = lines[0]?.startsWith("#") ? Number(lines.shift()!.slice(1)) : 0;
        return { total, words: lines };
      });
    sevensCache.catch(() => { sevensCache = null; });
  }
  return sevensCache;
}

/** Bir kelimenin hesabı: harf taşları, toplam ve kök değeri. */
function Breakdown({ word }: { word: string }) {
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
        {r.parts.join(" + ")} = <b>{r.total}</b>
        {r.total > 9 && <> → {[...String(r.total)].join(" + ")} = <b>{digitalRoot(r.total)}</b></>}
      </p>
      <div className="wordnum-root"><small>{t("wordNumRoot")}</small><b>{r.root}</b></div>
    </>
  );
}

const STEP = 600;
/** Uzay ve ışığın altındaki gruplar (sırası sabit: enerji 3., deniz 4., balık 5., kuş 16 6., kuş 17 7., kara 16 8., kara 17 9., bitki 16 10., bitki 17 11., meyve-sebze 7 12., meyve-sebze 8 13., ülke 7 14., ülke 8 15., il 7 16., il 8 17., İstanbul 7 18., İstanbul 8 19.). Yeni grup buraya eklenir. */
const EXTRA_GROUPS = [
  { cls: "wordnum-energy", noteCls: "wordnum-energy-note", icon: "⚡", title: "wordNumGroupEnergy", words: ENERGY_WORDS, note: "wordNumEnergyNote" },
  { cls: "wordnum-sea", noteCls: "", icon: "🐋", title: "wordNumGroupSea", words: SEA_WORDS, note: "" },
  { cls: "wordnum-fish", noteCls: "", icon: "🐟", title: "wordNumGroupFish", words: FISH_WORDS, note: "" },
  { cls: "wordnum-bird16", noteCls: "", icon: "🦅", title: "wordNumGroupBird16", words: BIRD16_WORDS, note: "" },
  { cls: "wordnum-bird17", noteCls: "", icon: "🦉", title: "wordNumGroupBird17", words: BIRD17_WORDS, note: "" },
  { cls: "wordnum-land16", noteCls: "", icon: "🐅", title: "wordNumGroupLand16", words: LAND16_WORDS, note: "" },
  { cls: "wordnum-land17", noteCls: "", icon: "🦫", title: "wordNumGroupLand17", words: LAND17_WORDS, note: "" },
  { cls: "wordnum-plant16", noteCls: "", icon: "🌳", title: "wordNumGroupPlant16", words: PLANT16_WORDS, note: "" },
  { cls: "wordnum-plant17", noteCls: "", icon: "🌸", title: "wordNumGroupPlant17", words: PLANT17_WORDS, note: "" },
  // Meyve ve sebze: tek tabloda üstte meyveler, altta sebzeler (ara başlıklı)
  { cls: "wordnum-produce7", noteCls: "", icon: "🍎", title: "wordNumGroupProduce7", words: [...FRUIT7_WORDS, ...VEG7_WORDS], note: "",
    parts: [{ icon: "🍎", label: "wordNumFruits", words: FRUIT7_WORDS }, { icon: "🥦", label: "wordNumVegetables", words: VEG7_WORDS }] },
  { cls: "wordnum-produce8", noteCls: "", icon: "🍇", title: "wordNumGroupProduce8", words: [...FRUIT8_WORDS, ...VEG8_WORDS], note: "",
    parts: [{ icon: "🍇", label: "wordNumFruits", words: FRUIT8_WORDS }, { icon: "🍅", label: "wordNumVegetables", words: VEG8_WORDS }] },
  { cls: "wordnum-country7", noteCls: "", icon: "🌍", title: "wordNumGroupCountry7", words: COUNTRY7_WORDS, note: "" },
  { cls: "wordnum-country8", noteCls: "", icon: "🌎", title: "wordNumGroupCountry8", words: COUNTRY8_WORDS, note: "" },
  { cls: "wordnum-city7", noteCls: "", icon: "🇹🇷", title: "wordNumGroupCity7", words: CITY7_WORDS, note: "" },
  { cls: "wordnum-city8", noteCls: "", icon: "🇹🇷", title: "wordNumGroupCity8", words: CITY8_WORDS, note: "" },
  { cls: "wordnum-ist7", noteCls: "", icon: "🌉", title: "wordNumGroupIst7", words: IST7_WORDS, note: "" },
  { cls: "wordnum-ist8", noteCls: "", icon: "🌉", title: "wordNumGroupIst8", words: IST8_WORDS, note: "" },
] as { cls: string; noteCls: string; icon: string; title: StringKey; words: string[]; note: StringKey | ""; parts?: { icon: string; label: StringKey; words: string[] }[] }[];
/** Bazı kelimelerin yanında gösterilen küçük resim (emoji). */
const WORD_EMOJI: Record<string, string> = { MELEK: "🕊️" };
const AUTHOR_IMG = `${import.meta.env.BASE_URL}yilmaz-savas.jpg`;
const SHARE_LINK = "https://ylmzsav-coder.github.io/cinAli/";

/** Paylaşılacak metin: sayfadaki bütün özel listeler (uzay, ışık, enerji; yeni eklenen gruplar da kendiliğinden girer). */
export function wordNumShareText(): string {
  const line = (w: string) => { const s = wordNumber(w); return `${w}${WORD_EMOJI[w] ? " " + WORD_EMOJI[w] : ""}: ${s.parts.join("+")} = ${s.total} → ${s.root}`; };
  const groups: [string, string[], string?][] = [
    [`🌌 ${t("wordNumGroupSpace")}`, SPACE_WORDS, t("wordNumSpaceNote")],
    [`💡 ${t("wordNumGroupLight")}`, LIGHT_WORDS],
    ...EXTRA_GROUPS.map((g) => [`${g.icon} ${t(g.title)}`, g.parts ? g.parts.flatMap((pt) => [`${pt.icon} ${t(pt.label)}`, ...pt.words]) : g.words, g.note ? t(g.note) : undefined] as [string, string[], string?]),
  ];
  return [
    `🔢 ${t("wordNumTitle")} — Word Okey`,
    t("wordNumShareIntro"),
    ...groups.map(([h, ws, note]) => ["", h, ...ws.map((w) => (/^[A-ZÇĞİÖŞÜ]+$/.test(w) ? line(w) : w)), ...(note ? [note] : [])].join("\n")),
    "",
    `${t("wordNumShareCta")} ${SHARE_LINK}`,
  ].join("\n");
}

/** Telefonda paylaşım menüsü (WhatsApp, Instagram …); olmazsa panoya kopyalar. */
async function shareText(text: string): Promise<"shared" | "copied" | "cancel"> {
  try {
    if (Capacitor.isNativePlatform()) { await Share.share({ title: "Word Okey", text, dialogTitle: t("wordNumShare") }); return "shared"; }
    if (navigator.share) { await navigator.share({ title: "Word Okey", text }); return "shared"; }
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "cancel";
  }
}
const SPACE = new Set(SPACE_WORDS);
const SPECIAL = new Set([...SPACE_WORDS, ...LIGHT_WORDS]);

/** Kelimelerin Kök Değeri: harflerin kalem hareketleri toplanır, rakamları tek basamağa indirilir. */
export function WordNumber({ onBack }: { onBack: () => void }) {
  const [word, setWord] = useState("");
  const resultRef = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState(0);
  // Bütün yediler listesi
  const [allOpen, setAllOpen] = useState(false);
  const [famousOpen, setFamousOpen] = useState(false);
  const [mahOpen, setMahOpen] = useState(false);
  const [sevens, setSevens] = useState<{ total: number; words: string[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(STEP);
  const [card, setCard] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  // Sayfa en üstten açılır (menüde aşağı kaydırılmış olsa bile)
  useEffect(() => { window.scrollTo(0, 0); }, []);
  // Tablodan kelime seçilince sonuç görünür olsun
  useEffect(() => { if (picked) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [picked]);
  useEffect(() => {
    if (!allOpen || sevens) return;
    setFailed(false);
    loadSevens().then(setSevens, () => setFailed(true));
  }, [allOpen, sevens]);
  // Liste aşağı kaydırıldıkça devamı dizilir (hepsi birden çizilip telefon yorulmasın)
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !sevens || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setShown((n) => n + STEP); }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [sevens, shown]);
  // Uzay altılısı en başta sabit (ayrı renkte); ardından diğer yediler en uzundan en kısaya
  // (aynı uzunluktakiler Türk alfabesine göre sıralı)
  const rest = useMemo(() => (sevens ? sevens.words.filter((w) => !SPECIAL.has(w)) : [])
    .map((w) => ({ w, n: [...w].length }))
    .sort((a, b) => b.n - a.n || a.w.localeCompare(b.w, "tr"))
    .map((x) => x.w), [sevens]);
  // Harf sayısına göre kaç kelime var (grup başlıklarında)
  const lenCount = useMemo(() => {
    const m = new Map<number, number>();
    for (const w of rest) { const n = [...w].length; m.set(n, (m.get(n) ?? 0) + 1); }
    return m;
  }, [rest]);
  // Ekranda gösterilen kısım, harf sayısına göre gruplar halinde (her grup kendi eşit sütunlarında)
  const groups = useMemo(() => {
    const out: { n: number; words: string[] }[] = [];
    for (const w of rest.slice(0, shown)) {
      const n = [...w].length;
      if (out[out.length - 1]?.n === n) out[out.length - 1].words.push(w);
      else out.push({ n, words: [w] });
    }
    return out;
  }, [rest, shown]);
  // Klavye açılınca yazı kutusu klavyenin altında kalmasın: sayfanın altına boşluk eklenir ve kutu ekranın üstüne kaydırılır
  // (tam ekranda telefon sayfayı küçültmez, klavye sayfanın üstüne açılır)
  const inputRef = useRef<HTMLInputElement>(null);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!typing) return;
    const lift = () => inputRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    const timers = [80, 350, 700].map((ms) => window.setTimeout(lift, ms));
    window.visualViewport?.addEventListener("resize", lift);
    return () => { timers.forEach(clearTimeout); window.visualViewport?.removeEventListener("resize", lift); };
  }, [typing]);
  const [copied, setCopied] = useState(false);
  const share = async () => { if ((await shareText(wordNumShareText())) === "copied") setCopied(true); };
  const hasResult = wordNumber(word).letters.length > 0;
  return (
    <div className={`page wordnum-page${typing ? " wordnum-typing" : ""}`}>
      {/* Üst bölüm: solda başlık, sağda sayfayı hazırlayanın fotoğrafı ve adı */}
      <header className="wordnum-top">
        <div className="wordnum-top-text">
          <div className="page-head">
            <button type="button" className="link" onClick={onBack}>{t("back")}</button>
          </div>
          <h1 className="wordnum-title">
            {/* 1 2 / 3 4 kutusu: her rakam ayrı renk (simgedeki ABC gibi) */}
            <span className="wordnum-logo" aria-hidden><b className="d1">1</b><b className="d2">2</b><b className="d3">3</b><b className="d4">4</b></span>
            {t("wordNumTitle")}
          </h1>
          {/* Adının kader sayısı: sayfanın en üstünde, başlığın altında */}
          <input ref={inputRef} className="wordnum-input" value={word} maxLength={24} autoCapitalize="characters" spellCheck={false}
            enterKeyHint="done" placeholder={t("wordNumPlaceholder")} aria-label={t("wordNumPlaceholder")}
            onChange={(e) => setWord(e.target.value)} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)}
            onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />
          {hasResult && (
            <div className="wordnum-result" aria-live="polite" ref={resultRef}>
              <Breakdown word={word} />
            </div>
          )}
          <p className="muted small wordnum-note">{t("wordNumNote")}</p>
        </div>
        <figure className="wordnum-author">
          <img src={AUTHOR_IMG} alt={t("wordNumAuthor")} width={172} height={117} />
          {/* "Hazırlayan:" beyaz, ad mavi */}
          <figcaption>{(() => {
            const full = t("wordNumAuthor"), name = "Yılmaz Savaş", i = full.indexOf(name);
            return i < 0 ? full : <><span className="author-label">{full.slice(0, i)}</span><span className="author-name">{name}</span>{full.slice(i + name.length)}</>;
          })()}</figcaption>
        </figure>
      </header>
      {/* Nasıl sayılır: en üstte ve küçük — sayfaya giren hesabın harf sırası değil, kalem hareketi olduğunu hemen görsün */}
      <div className="stroke-demo-top"><StrokeDemo compact /></div>
      <h3 className="wordnum-h">🌌💡 {t("wordNumSpace")}</h3>
      <table className="wordnum-table">
        <thead>
          <tr><th>{t("wordNumWord")}</th><th>{t("wordNumStrokes")}</th><th>{t("wordNumTotal")}</th><th>{t("wordNumRoot")}</th></tr>
        </thead>
        <tbody>
          {([["space", SPACE_WORDS], ["light", LIGHT_WORDS]] as const).map(([g, list]) => [
            <tr key={g} className={`wordnum-group ${g}`}><td colSpan={4}>{g === "space" ? `🌌 ${t("wordNumGroupSpace")}` : `💡 ${t("wordNumGroupLight")}`}</td></tr>,
            ...list.map((w) => {
              const s = wordNumber(w);
              return (
                <tr key={`${g}-${w}`} onClick={() => { setWord(w); setPicked((n) => n + 1); }}>
                  <td><b>{w}</b></td><td>{s.parts.join("+")}</td><td>{s.total}</td><td><b className="wordnum-seven">{s.root}</b> ✅</td>
                </tr>
              );
            }),
            // Uzay altılısının ihtimal notu: kendi grubunun hemen altında
            ...(g === "space" ? [<tr key="space-note" className="wordnum-note-row"><td colSpan={4} className="muted small wordnum-space-note">{t("wordNumSpaceNote")}</td></tr>] : []),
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
                ...(pt.label ? [<tr key={`${g.cls}-h-${pt.label}`} className="wordnum-group"><td colSpan={4}>{pt.icon} {t(pt.label)}</td></tr>] : []),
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
        </div>
      ))}
      <WordNumSocial onShare={() => void share()} />
      {copied && <p className="muted small wordnum-copied" role="status">✅ {t("copied")}</p>}
      <button type="button" className="big wordnum-all-btn" aria-expanded={allOpen} onClick={() => setAllOpen((o) => !o)}>
        {allOpen ? `✖ ${t("wordNumHide")}` : `7️⃣ ${t("wordNumAll")}`}
      </button>
      <button type="button" className="big wordnum-famous-btn" aria-expanded={famousOpen} onClick={() => setFamousOpen((o) => !o)}>
        {famousOpen ? `✖ ${t("wordNumHide")}` : `⭐ ${t("famousSevens")}`}
      </button>
      {famousOpen && <FamousSevens />}
      {/* İstanbul mahalleleri: ayrı bölüm (düğmeyle açılır) */}
      <button type="button" className="big wordnum-mah-btn" aria-expanded={mahOpen} onClick={() => setMahOpen((o) => !o)}>
        {mahOpen ? `✖ ${t("wordNumHide")}` : `🏘️ ${t("wordNumMahTitle")}`}
      </button>
      {mahOpen && (
        <section className="wordnum-mah" aria-label={t("wordNumMahTitle")}>
          <h3 className="wordnum-h">🏘️ {t("wordNumMahTitle")}</h3>
          <table className="wordnum-table wordnum-extra wordnum-mah-table">
            <thead>
              <tr><th>{t("wordNumWord")}</th><th>{t("wordNumStrokes")}</th><th>{t("wordNumTotal")}</th><th>{t("wordNumRoot")}</th></tr>
            </thead>
            <tbody>
              {([["wordNumMah16", MAH16_WORDS], ["wordNumMah17", MAH17_WORDS]] as const).map(([label, words]) => [
                <tr key={label} className="wordnum-group"><td colSpan={4}>{t(label, { n: words.length })}</td></tr>,
                ...words.map((w) => {
                  const s = wordNumber(w);
                  return (
                    <tr key={`mah-${w}`} onClick={() => { setWord(w); setPicked((n) => n + 1); }}>
                      <td><b>{w}</b></td><td>{s.parts.join("+")}</td><td>{s.total}</td><td><b className="wordnum-seven">{s.root}</b> ✅</td>
                    </tr>
                  );
                }),
              ])}
            </tbody>
          </table>
        </section>
      )}
      {allOpen && (
        <section className="wordnum-all" aria-label={t("wordNumAllTitle")}>
          <h3 className="wordnum-h">{t("wordNumAllTitle")}</h3>
          {failed && <p className="muted">{t("dictError")}</p>}
          {!sevens && !failed && <p className="muted">{t("loadingDict")}</p>}
          {sevens && (
            <>
              <p className="muted small wordnum-count">{t("wordNumAllCount", { n: formatNumber(sevens.words.length), total: formatNumber(sevens.total) })}</p>
              <div className="wordnum-chips">
                {SPACE_WORDS.map((w, i) => (
                  <button key={w} type="button" className="wordnum-chip space" onClick={() => setCard(w)}><i>{i + 1}</i>{w}</button>
                ))}
                {LIGHT_WORDS.map((w, i) => (
                  <button key={`l-${w}`} type="button" className="wordnum-chip light" onClick={() => setCard(w)}><i>{SPACE_WORDS.length + i + 1}</i>{w}</button>
                ))}
              </div>
              {groups.map((g) => (
                <div key={g.n} className="wordnum-len-group">
                  <h4 className="wordnum-len-h">{t("wordNumLenGroup", { n: g.n, count: formatNumber(lenCount.get(g.n) ?? 0) })}</h4>
                  {/* Eşit genişlikte taşlar: sütun genişliği o gruptaki harf sayısına göre */}
                  <div className="wordnum-grid" style={{ ["--len" as string]: g.n }}>
                    {g.words.map((w) => (
                      <button key={w} type="button" className="wordnum-chip" onClick={() => setCard(w)}>{w}</button>
                    ))}
                  </div>
                </div>
              ))}
              {shown < rest.length && <div ref={sentinel} className="wordnum-more"><button type="button" onClick={() => setShown((n) => n + STEP)}>{t("wordNumMore", { n: formatNumber(rest.length - shown) })}</button></div>}
            </>
          )}
        </section>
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
function FamousSevens() {
  const lang = uiLang() === "tr" ? "tr" : "en";
  const groups = Object.keys(SEVEN_GROUPS) as SevenGroup[];
  return (
    <section className="famous7" aria-label={t("famousSevens")}>
      <h3 className="wordnum-h">⭐ {t("famousSevens")} <small className="muted">({FAMOUS_SEVENS.length})</small></h3>
      {groups.map((g) => (
        <div key={g} className="famous7-group">
          <h4>{SEVEN_GROUPS[g][lang]}</h4>
          <div className="famous7-cards">
            {/* Uzundan kısaya: benzer boydaki kartlar yan yana gelir, boşluk kalmaz */}
            {FAMOUS_SEVENS.filter((s) => s.group === g)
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
