/**
 * İlk oyun eğitimi: masanın üstünde bir parmak, önce desteden taş çekip ıstakaya
 * koymayı, sonra ıstakadan bir taşı sağdaki "At" yerine bırakmayı gösterir.
 * Konumlar gerçek masadaki öğelerden (deste, ıstaka, atma yeri) okunur.
 */
import { useEffect, useRef, useState } from "react";
import { t } from "../i18n";

const SEEN_KEY = "wordokey.tutorialSeen";
const FORCE_KEY = "wordokey.tutorialForce";
/** Pratik (çipsiz) masaya ilk girişte, başka masada görülmüş olsa da eğitim bir kez daha gösterilir. */
const PRACTICE_SEEN_KEY = "wordokey.tutorialPracticeSeen";
let seenKeys = [SEEN_KEY];

/** Eğitim gösterilsin mi: ilk oyunda ve Pratik masasına ilk girişte bir kez (otomatik testlerde gösterilmez). */
export function shouldShowTutorial(practice = false): boolean {
  try {
    seenKeys = practice ? [SEEN_KEY, PRACTICE_SEEN_KEY] : [SEEN_KEY];
    if (localStorage.getItem(FORCE_KEY)) return true;
    if (typeof navigator !== "undefined" && navigator.webdriver) return false;
    return !localStorage.getItem(practice ? PRACTICE_SEEN_KEY : SEEN_KEY);
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    for (const k of seenKeys) localStorage.setItem(k, "1");
    localStorage.removeItem(FORCE_KEY);
  } catch {
    /* depolama kapalı */
  }
}

type Pt = { x: number; y: number };
const center = (el: Element | null): Pt | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
};

/** Bir döngüde: 0–3.2 sn taş çekme, 3.2–6.6 sn taş atma, sonra kısa bekleme. */
const LOOP = 7.4;
const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
const lerp = (a: Pt, b: Pt, k: number): Pt => ({ x: a.x + (b.x - a.x) * ease(k), y: a.y + (b.y - a.y) * ease(k) });
const seg = (t: number, a: number, b: number) => (t - a) / (b - a);

export function Tutorial({ onDone }: { onDone: () => void }) {
  const fingerRef = useRef<HTMLDivElement>(null);
  const tileRef = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState<0 | 1>(0);

  useEffect(() => {
    let raf = 0;
    let pts: { deck: Pt; slot: Pt; tile: Pt; drop: Pt } | null = null;
    let lastLoop = -1;
    const start = performance.now();
    const measure = () => {
      const deck = center(document.querySelector(".game .deck")) ?? center(document.querySelector(".game .take"));
      const tiles = [...document.querySelectorAll(".game .okey-rack .rack-slot")];
      const filled = tiles.filter((s) => s.querySelector(".rack-tile"));
      const last = filled[filled.length - 1];
      const after = last ? tiles[tiles.indexOf(last) + 1] : tiles[0];
      const slot = center(after && !after.querySelector(".rack-tile") ? after : tiles.find((s) => !s.querySelector(".rack-tile")) ?? null);
      const tileEl = filled[Math.min(2, filled.length - 1)]?.querySelector(".rack-tile") ?? null;
      const tile = center(tileEl);
      const drop = center(document.querySelector(".game .rack-discard"));
      // Taş görünümü ıstakadaki gerçek bir taştan kopyalanır
      if (tileEl && tileRef.current) {
        tileRef.current.innerHTML = tileEl.innerHTML;
        // Istakadaki taş boyu bir CSS değişkeninden gelir; kopyaya ölçülen genişlik verilir
        const inner = tileEl.querySelector(".tile") ?? tileEl;
        tileRef.current.style.setProperty("--tile-w", `${inner.getBoundingClientRect().width}px`);
      }
      pts = deck && slot && tile && drop ? { deck, slot, tile, drop } : null;
    };
    const frame = (now: number) => {
      const el = (now - start) / 1000;
      const loop = Math.floor(el / LOOP);
      const tt = el - loop * LOOP;
      if (loop !== lastLoop) { lastLoop = loop; measure(); }
      const f = fingerRef.current, g = tileRef.current;
      if (f && g && pts) {
        const { deck, slot, tile, drop } = pts;
        let fp: Pt, gp: Pt = deck, fOp = 1, gOp = 0, press = false;
        if (tt < 3.2) {
          // 1) Desteden çek, ıstakaya koy
          const off = { x: deck.x + 60, y: deck.y + 90 };
          if (tt < 0.7) { fp = lerp(off, deck, seg(tt, 0, 0.7)); fOp = Math.min(1, tt / 0.4); }
          else if (tt < 1.0) { fp = deck; press = true; gOp = 1; gp = deck; }
          else if (tt < 2.3) { fp = lerp(deck, slot, seg(tt, 1.0, 2.3)); gp = fp; press = true; gOp = 1; }
          else if (tt < 2.7) { fp = slot; gp = slot; gOp = 1; }
          else { fp = slot; gp = slot; gOp = Math.max(0, 1 - seg(tt, 2.7, 3.0)); fOp = Math.max(0, 1 - seg(tt, 2.7, 3.2)); }
        } else {
          // 2) Istakadan bir taşı al, sağdaki "At" yerine bırak
          const t2 = tt - 3.2;
          const off = { x: tile.x - 40, y: tile.y + 90 };
          if (t2 < 0.7) { fp = lerp(off, tile, seg(t2, 0, 0.7)); fOp = Math.min(1, t2 / 0.4); }
          else if (t2 < 1.0) { fp = tile; press = true; gOp = 1; gp = { x: tile.x, y: tile.y - 6 }; }
          else if (t2 < 2.4) { fp = lerp(tile, drop, seg(t2, 1.0, 2.4)); gp = { x: fp.x, y: fp.y - 6 }; press = true; gOp = 1; }
          else if (t2 < 2.8) { fp = drop; gp = drop; gOp = 1; }
          else { fp = drop; gp = drop; gOp = Math.max(0, 1 - seg(t2, 2.8, 3.1)); fOp = Math.max(0, 1 - seg(t2, 2.8, 3.4)); }
        }
        // Parmağın ucu (emoji'nin üst ortası) noktaya değsin
        f.style.transform = `translate(${fp.x - 20}px, ${fp.y - 4}px) scale(${press ? 0.86 : 1})`;
        f.style.opacity = String(fOp);
        const lift = press || gp !== deck ? 16 : 0;
        g.style.transform = `translate(${gp.x}px, ${gp.y - lift}px) translate(-50%, -50%) scale(${press ? 1.15 : 1})`;
        g.style.opacity = String(gOp);
        const s = tt < 3.2 ? 0 : 1;
        setStep((p) => (p === s ? p : s));
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const done = () => { markSeen(); onDone(); };
  return (
    <div className="tutorial" role="dialog" aria-modal="true" aria-label={t("tutTitle")}>
      <div className="tutorial-ghost rack-tile" ref={tileRef} aria-hidden />
      <div className="tutorial-finger" ref={fingerRef} aria-hidden>👆</div>
      <div className="tutorial-card">
        <b>🎓 {t("tutTitle")}</b>
        <p className={step === 0 ? "on" : ""}>1. {t("tutDraw")}</p>
        <p className={step === 1 ? "on" : ""}>2. {t("tutDiscard")}</p>
        {/* Kelime yapıp yere açma: örnek kelimeler küçük taşlarla */}
        <p className="tut-word">3. {t("tutWord")}
          <span className="tut-examples" aria-hidden>
            {t("tutWordEx").split(" · ").map((w) => (
              <span key={w} className="tut-ex-word">{[...w].map((ch, i) => <i key={i}>{ch}</i>)}</span>
            ))}
          </span>
        </p>
        {/* Aynı harf per'i (3 farklı renk) ve alfabe per'i örnekleri */}
        <p className="tut-word tut-per">4. {t("tutPer")}
          <span className="tut-examples" aria-hidden>
            {t("tutPerEx").split(" · ").map((w, k) => (
              <span key={w} className={`tut-ex-word ${k === 0 ? "tut-ex-same" : "tut-ex-run"}`}>{[...w].map((ch, i) => <i key={i}>{ch}</i>)}</span>
            ))}
          </span>
        </p>
        <button type="button" className="primary" onClick={done}>{t("tutOk")}</button>
      </div>
    </div>
  );
}
