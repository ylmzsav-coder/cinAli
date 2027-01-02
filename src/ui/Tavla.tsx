/**
 * Tavla ekranı: masa seçimi (tek masa: giriş 25, kazanana 50), tahta ve sonuç penceresi.
 * Cihazda bilgisayara karşı oynanır. Pul parmakla tutulup yeşil yanan haneye sürüklenir (pula dokunup yeşil haneye
 * dokunmak da oynatır). Oyun bitmeden masadan çıkılırsa yenilgi sayılır. Tavla oyunları profile ve başarı oranına işlenir;
 * Tavla oyuncuları "Başarı oranı en yüksekler" listesine girebilir (src/favorite.ts). Tahta, pullar ve zarlar oyunun özgün çizimidir.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { BACK_EVENT } from "../backButton";
import { BAR, OFF, VERSION, autoFinishTurn, botStep, endTurn, legalSteps, move, newTavla, pips, roll, turnDone, undoTurn, type Seat, type TState } from "../tavla/engine";
import { TAVLA_STAKES, TAVLA_TURN_SECONDS } from "../economy/config";
import { wallet } from "../economy/wallet";
import { useWallet } from "../economy/useWallet";
import { formatChips, kumbaraBorder } from "../economy/tables";
import { myRate, recordMatch } from "../stats";
import { botNames, t, tk } from "../i18n";
import { prepareTavlaSounds, tavlaSound } from "../feedback";
import type { Settings } from "../storage";
import { Avatar } from "./Profile";
import { Chips } from "./Chips";
import { KumbaraIcon } from "./Kumbara";
import { ExitIcon } from "./ExitIcon";
import { MatchChat } from "./MatchChat";
import { WinKumbara } from "./WinKumbara";
import { LobbyRulesLink } from "./LobbyRules";
import { SitFriendChoices, TableLobby } from "./Lobby";
import { AUTO_NEXT_SECONDS } from "./Game";
import { shortLeft } from "./timeLeft";
import { stopJingle } from "../jingles";

const ME: Seat = 0;
const SAVE_KEY = "wordokey.tavla";
const INTRO_KEY = "wordokey.tavlaIntroHide";
/** Kırılan pulun hanesinden ortaya fırlaması; rakip kırdıysa sonraki hamlesi bu kadar geç gelir */
const HIT_MS = 1000;
/** Bilgisayarın hızı (ms): zar atma, zarı gösterip ilk pulu oynatma, pullar arası, turu bitirme. Hangi pulun nereye gittiği
 *  izlenebilsin (kullanıcının isteği, 02.01.2027; önce 900 / 675 / 675 / 720 idi). Test için localStorage'dan kısaltılabilir. */
const BOT_MS = { roll: 1000, first: 1300, next: 2300, end: 2200, hit: HIT_MS } as const;
const botMs = (k: keyof typeof BOT_MS) => { try { const v = localStorage.getItem("wordokey.botThinkMs"); if (v !== null) return Math.min(BOT_MS[k], Number(v)); } catch { /* yok */ } return BOT_MS[k]; };
/** Rakip pulu önce kalkacağı yerde büyüyüp bekler (nereden oynadığı görülsün), sonra yeni hanesine kayar; BOT_MS.next ve end bundan uzundur */
const LIFT_MS = 800, SLIDE_MS = 900;
/** Hamleler bitince tur kendiliğinden geçer (bu sürede "Geri al" yapılabilir). */
const AUTO_OK_MS = 3500;

/** Ödemesi yapılan oyunlar (aynı oyun iki kez ödenmesin). */
const paidSeeds = new Set<number>();

interface Saved { state: TState; entry: number; prize: number; settled?: boolean; payout?: number }
const read = <T,>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* yok */ } };
const loadSaved = (): Saved | null => { const s = read<Saved>(SAVE_KEY); return s?.state?.v === VERSION ? s : null; };

/** Zar yüzü (özgün SVG). */
export function Die({ n, used = false, className = "" }: { n: number; used?: boolean; className?: string }) {
  const P: Record<number, [number, number][]> = {
    1: [[50, 50]], 2: [[28, 28], [72, 72]], 3: [[26, 26], [50, 50], [74, 74]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
  };
  return (
    <svg viewBox="0 0 100 100" className={`tv-die ${used ? "used" : ""} ${className}`} role="img" aria-label={String(n)}>
      <rect x="4" y="4" width="92" height="92" rx="18" fill="#fffdf6" stroke="#b9a77d" strokeWidth="4" />
      {(P[n] ?? []).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="9" fill={n === 1 ? "#c62828" : "#222"} />)}
    </svg>
  );
}

/** Ana menüdeki Tavla düğmesinin simgesi: iki zar (özgün çizim). */
export function TavlaHubIcon() {
  return (
    <span className="tavla-hub-dice" aria-hidden>
      <Die n={6} /><Die n={3} />
    </span>
  );
}

/** Tahtadaki sütun sırası: üst sıra 12→23, alt sıra 11→0 (ortada kırık pullar). */
const TOP = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
const BOTTOM = [11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];

export function Tavla({ settings, onBack, onShop, friend = false }: { settings: Settings; onBack: () => void; onShop: () => void; /** Oyun isteğinden: "Arkadaşla oyna" bekleme masasıyla açılır */ friend?: boolean }) {
  const bank = useWallet();
  const [forfeited] = useState(() => {
    const s = loadSaved();
    if (s && s.state.phase !== "over") { recordMatch(`tavla:${s.state.seed}`, false); write(SAVE_KEY, null); return true; }
    return false;
  });
  const [saved, setSaved] = useState<Saved | null>(() => loadSaved());
  const stake = TAVLA_STAKES[0];
  const [intro, setIntro] = useState(false) /* sohbetli masa: ilk girişte nasıl oynanır yerine sohbet kuralları kartı (Menu) */;
  const [introHide, setIntroHide] = useState(false);
  const [sitWait, setSitWait] = useState(false);
  const [friendWait, setFriendWait] = useState(friend);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const name = settings.name || t("defaultName");
  const sound = settings.sound !== false;

  const save = (s: Saved | null) => { setSaved(s); write(SAVE_KEY, s); };
  const forfeit = (s: Saved | null) => { if (s && s.state.phase !== "over") recordMatch(`tavla:${s.state.seed}`, false); write(SAVE_KEY, null); };
  const savedRef = useRef(saved);
  savedRef.current = saved;
  useEffect(() => () => { const s = savedRef.current; if (s && s.state.phase !== "over") forfeit(s); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopJingle(), []);
  useEffect(() => {
    const onHwBack = () => { const s = savedRef.current; if (s && s.state.phase !== "over") setLeaveAsk(true); else exit(); };
    window.addEventListener(BACK_EVENT, onHwBack);
    return () => window.removeEventListener(BACK_EVENT, onHwBack);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 2600);
    return () => clearTimeout(id);
  }, [msg]);

  const exit = () => { save(null); onBack(); };
  const start = () => {
    if (!wallet.spend(stake.entry, "masa-giris", "tavla")) { setMsg(t("ctNeedChips", { need: stake.entry.toLocaleString() })); return; }
    const pool = botNames().slice().sort(() => Math.random() - 0.5);
    const state = newTavla([name, pool[0]], [false, true], Date.now() % 1_000_000);
    setSel(null);
    stopJingle();
    save({ state, entry: stake.entry, prize: stake.prize });
  };

  // Oyun bitince ödeme: kazanana ödül (berabere yoktur)
  useEffect(() => {
    if (!saved || saved.settled || saved.state.phase !== "over" || paidSeeds.has(saved.state.seed)) return;
    paidSeeds.add(saved.state.seed);
    const w = saved.state.winner;
    const amount = w === ME ? saved.prize : 0;
    if (amount > 0) wallet.add(amount, "masa-odul", "tavla");
    recordMatch(`tavla:${saved.state.seed}`, w === ME, amount);
    save({ ...saved, settled: true, payout: amount });
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const st = saved?.state;
  const myTurn = !!st && st.phase !== "over" && st.current === ME;

  useEffect(() => prepareTavlaSounds(), []);
  // Zar sesi: kim atarsa atsın
  const rollKey = st && st.phase === "move" && !st.moved.length ? `${st.seed}:${st.turns}` : null;
  const lastRoll = useRef(rollKey);
  useEffect(() => {
    if (rollKey === null || lastRoll.current === rollKey) return;
    lastRoll.current = rollKey;
    if (sound) tavlaSound("zar");
  }, [rollKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bilgisayarın sırası: zar atar, pulları tek tek oynar, turu bitirir
  useEffect(() => {
    if (!saved || !st || st.phase === "over" || st.current === ME) return;
    const wait = botMs(st.phase === "roll" ? "roll" : turnDone(st) ? "end" : st.moved.length ? "next" : "first") + (st.moved[st.moved.length - 1]?.hit ? botMs("hit") : 0);
    if (st.blocked && st.phase === "move" && !st.moved.length) setMsg(t("tavlaOppBlocked", { name: st.names[st.current] }));
    const id = setTimeout(() => save({ ...saved, state: botStep(st) }), wait);
    return () => clearTimeout(id);
  }, [st]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bizim sıramız: oynanacak hamle yoksa ya da zarlar bittiyse tur kendiliğinden geçer
  const done = myTurn && st!.phase === "move" && turnDone(st!);
  useEffect(() => {
    if (!done || !saved) return;
    const blocked = !st!.moved.length;
    if (blocked) setMsg(t(st!.bar[ME] > 0 ? "tavlaBarBlocked" : "tavlaBlocked"));
    const id = setTimeout(() => save({ ...saved, state: endTurn(saved.state) }), blocked ? 2600 : AUTO_OK_MS);
    return () => clearTimeout(id);
  }, [done, st]); // eslint-disable-line react-hooks/exhaustive-deps

  // Bar'da pulumuz varsa kendiliğinden seçilir
  useEffect(() => {
    if (myTurn && st!.phase === "move" && st!.bar[ME] > 0 && !done) setSel(BAR);
    else if (!myTurn) setSel(null);
  }, [myTurn, st?.bar[ME], st?.phase, done]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hamle süresi: 57 sn (kullanıcının isteği); dolarsa tur bilgisayarca tamamlanır
  const turnKey = myTurn ? st!.turns : null;
  const [deadline, setDeadline] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { setDeadline(turnKey === null ? null : Date.now() + TAVLA_TURN_SECONDS * 1000); setNow(Date.now()); }, [turnKey]);
  useEffect(() => {
    if (deadline === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [deadline]);
  useEffect(() => {
    if (deadline === null || now < deadline || !saved || saved.state.current !== ME || saved.state.phase === "over") return;
    setDeadline(null);
    setSel(null);
    setMsg(t("ctTimeUp"));
    let n = autoFinishTurn(saved.state);
    if (n.phase === "move" && n.current === ME) n = endTurn(n);
    save({ ...saved, state: n });
  }, [now, deadline]); // eslint-disable-line react-hooks/exhaustive-deps
  const secondsLeft = deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
  const timeFrac = deadline === null ? null : Math.min(1, Math.max(0, (deadline - now) / (TAVLA_TURN_SECONDS * 1000)));
  const tc = timeFrac === null ? undefined : timeFrac > 0.5 ? "var(--timer-green)" : timeFrac > 0.2 ? "var(--timer-yellow)" : "var(--timer-red)";

  const steps = myTurn && st!.phase === "move" ? legalSteps(st!) : [];
  const sources = new Set(steps.map((m) => m.from));
  const targets = new Set(sel === null ? [] : steps.filter((m) => m.from === sel).map((m) => m.to));

  const doRoll = () => {
    if (!myTurn || st!.phase !== "roll") return;
    save({ ...saved!, state: roll(st!) });
  };
  /** Pulu from'dan to'ya oynat (sürüklemede de en güncel durumla). */
  const moveFrom = (from: number, to: number) => {
    const cur = savedRef.current;
    if (!cur) return;
    try {
      save({ ...cur, state: move(cur.state, from, to) });
      setSel(null);
    } catch (e) { setMsg(tk(`ctErr_${(e as Error).message}`)); }
  };
  const doMove = (to: number) => { if (sel !== null) moveFrom(sel, to); };

  // Sürükleme: oyuncu pulu parmağıyla tutup yeşil haneye bırakır (dokun-dokun da çalışır)
  const [drag, setDrag] = useState<{ from: number; x: number; y: number; over: number | null } | null>(null);
  const suppress = useRef(false);
  const dropAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest("[data-drop]") as HTMLElement | null;
    if (!el) return null;
    return el.dataset.drop === "off" ? OFF : Number(el.dataset.drop);
  };
  const startDrag = (e: React.PointerEvent, from: number) => {
    if (!myTurn || st!.phase !== "move" || !sources.has(from) || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (sel !== null && sel !== from && targets.has(from)) return; // seçili pulun hedefine dokunma: tıklama oynatır
    const legal = new Set(steps.filter((m) => m.from === from).map((m) => m.to));
    e.preventDefault(); // tarayıcının metin seçme / sürükleme davranışı sürüklemeyi iptal etmesin
    const sx = e.clientX, sy = e.clientY;
    let active = false;
    setSel(from);
    const mv = (ev: PointerEvent) => {
      if (!active && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
      active = true;
      const to = dropAt(ev.clientX, ev.clientY);
      setDrag({ from, x: ev.clientX, y: ev.clientY, over: to !== null && legal.has(to) ? to : null });
    };
    const end = (ev: PointerEvent | null) => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      setDrag(null);
      if (!active) return;
      suppress.current = true;
      setTimeout(() => (suppress.current = false), 150);
      const to = ev ? dropAt(ev.clientX, ev.clientY) : null;
      if (to !== null && legal.has(to)) moveFrom(from, to);
    };
    const up = (ev: PointerEvent) => end(ev);
    const cancel = () => end(null);
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  };
  /** Haneye dokunma: hedefse oraya oynat, kendi pulumuzsa seç. */
  const tapPoint = (i: number) => {
    if (!myTurn || suppress.current) return;
    if (st!.phase === "roll") { doRoll(); return; }
    if (targets.has(i)) { doMove(i); return; }
    if (sources.has(i)) { if (sel !== i) setSel(i); }
    else setSel(null);
  };

  // Tahta ölçüsü: pul çapı sütun genişliğine ve yarım tahta yüksekliğine göre
  const boardRef = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState({ col: 40, half: 150 });
  useLayoutEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const measure = () => { const r = el.getBoundingClientRect(); setDim({ col: r.width / 14.4, half: (r.height - 16) / 2 * 0.86 }); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!st]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hamle gösterimi: rakip pulu yerinde bekleyip kayar; kırılan pul, vuran pul gelene kadar yerinde durur, sonra ortaya fırlar
  const moveKey = st ? `${st.seed}:${st.turns}:${st.moved.length}` : "";
  const shownMoves = useRef({ turns: -1, n: 0 });
  useLayoutEffect(() => {
    const board = boardRef.current;
    if (!board || !st) return;
    const prev = shownMoves.current, n = st.moved.length;
    const fresh = n > 0 && (prev.turns === st.turns ? n > prev.n : true); // geri alınca gösterilmez
    shownMoves.current = { turns: st.turns, n };
    if (!fresh) return;
    const m = st.moved[n - 1], bot = st.current !== ME;
    const calm = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const wait = bot && !calm ? LIFT_MS + SLIDE_MS : 0;
    const anims: Animation[] = [], extra: HTMLElement[] = [];
    const last = (q: string) => { const a = board.querySelectorAll<HTMLElement>(q); return a[a.length - 1]; };
    // Ses ve yazı, pul yerine varınca
    // Çubuk, pul kırılana kadar kırmızı yanmaz (önceden kırık pul varsa yanık kalır)
    const hitBar = m.hit && wait && st.bar[bot ? ME : 1] === 1 ? last(bot ? ".tv-bar.bottom" : ".tv-bar.top") : undefined;
    if (hitBar) hitBar.dataset.wait = "1";
    const snd = window.setTimeout(() => {
      if (hitBar) delete hitBar.dataset.wait;
      if (sound) tavlaSound(m.hit ? "kir" : m.to === OFF ? "topla" : "pul");
      if (m.hit && bot) setMsg(`💥 ${t("tavlaHitMsg", { name: st.names[st.current] })}`);
    }, Math.max(0, wait - 40));
    if (!calm) {
      const src = m.from === BAR ? ".tv-bar.top" : `[data-pt="${m.from}"]`;
      const from = last(`${src} .tv-from`) ?? last(`${src} .tv-chk`) ?? last(src);
      let el = last(`[data-pt="${m.to}"] .tv-chk`);
      if (bot && m.to === OFF && from) {
        // Toplanan pul: geçici bir pul kutuya kadar kayar
        const tray = last(".tv-tray.top"), size = Math.max(14, Math.min(dim.col * 0.9, dim.half / 5)), r = tray.getBoundingClientRect(), b = board.getBoundingClientRect();
        el = document.createElement("span");
        el.className = "tv-chk black came";
        Object.assign(el.style, { width: `${size}px`, height: `${size}px`, left: `${r.left + r.width / 2 - b.left - board.clientLeft}px`, top: `${r.top + 6 - b.top - board.clientTop}px`, opacity: "0" });
        board.appendChild(el);
        extra.push(el);
      }
      if (bot && el && from) {
        const a = from.getBoundingClientRect(), b = el.getBoundingClientRect();
        const dx = a.left + a.width / 2 - b.left - b.width / 2;
        // Hane boşaldıysa pul hanenin kenarından (üst sırada üstten, alt sırada alttan) kalkar
        const dy = from.matches(".tv-chk, .tv-from") || m.from === BAR || m.from >= 12 ? a.top - b.top : a.bottom - b.bottom;
        const at = `translate(calc(-50% + ${dx}px), ${dy}px)`, lift = LIFT_MS / wait, on = { zIndex: 20, opacity: 1 };
        anims.push(el.animate([
          { ...on, transform: `${at} scale(1)`, offset: 0 }, { ...on, transform: `${at} scale(1.35)`, offset: lift * 0.35 },
          { ...on, transform: `${at} scale(1.1)`, offset: lift * 0.65 }, { ...on, transform: `${at} scale(1.35)`, offset: lift, easing: "ease-in-out" },
          { ...on, transform: "translate(-50%, 0) scale(1)", offset: 1 },
        ], { duration: wait }));
      }
      if (m.hit) {
        const top = m.to >= 12, box = last(`[data-pt="${m.to}"]`), bar = last(bot ? ".tv-bar.bottom" : ".tv-bar.top"), victim = last(`${bot ? ".tv-bar.bottom" : ".tv-bar.top"} .tv-chk`);
        if (box && victim) {
          const a = box.getBoundingClientRect(), b = victim.getBoundingClientRect(), total = wait + HIT_MS;
          const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = top ? a.top - b.top : a.bottom - b.bottom;
          const at = `translate(calc(-50% + ${dx}px), ${dy}px)`, k = (ms: number) => (wait + ms) / total;
          const mid = `translate(calc(-50% + ${dx / 2}px), calc(${dy / 2}px))`;
          anims.push(victim.animate([
            { transform: `${at} scale(1)`, zIndex: 15, offset: 0 }, ...(wait ? [{ transform: `${at} scale(1)`, zIndex: 15, offset: k(0) }] : []),
            { transform: `${at} scale(1.5) rotate(-12deg)`, zIndex: 25, offset: k(HIT_MS * 0.2) }, { transform: `${mid} scale(1.8) rotate(10deg)`, zIndex: 25, offset: k(HIT_MS * 0.6) },
            { transform: "translate(-50%, 0) scale(1)", zIndex: 25, offset: 1 },
          ], { duration: total }));
          // Vurulan hanede kırmızı patlama; "KIRIK" yazısı pul ortaya varınca belirir
          const boom = document.createElement("span");
          boom.className = `tv-boom ${top ? "top" : "bottom"}`;
          box.appendChild(boom);
          extra.push(boom);
          anims.push(boom.animate([{ transform: "translateX(-50%) scale(0.4)", opacity: 1 }, { transform: "translateX(-50%) scale(2.4)", opacity: 0 }], { duration: 700, delay: wait }));
          const tag = bar?.querySelector<HTMLElement>(".tv-hit-tag");
          if (tag) anims.push(tag.animate([{ opacity: 0 }, { opacity: 0, offset: 0.95 }, { opacity: 1 }], { duration: total }));
        }
      }
    }
    return () => { window.clearTimeout(snd); if (hitBar) delete hitBar.dataset.wait; anims.forEach((x) => x.cancel()); extra.forEach((x) => x.remove()); };
  }, [moveKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!st && sitWait) {
    return <TableLobby name={name} entry={stake.entry} prize={stake.prize} className="pisti-lobby tavla-lobby" players={2} friends={false} onStart={() => { setSitWait(false); start(); }} onLeave={() => setSitWait(false)} />;
  }
  if (!st && friendWait) {
    return <TableLobby name={name} entry={stake.entry} prize={stake.prize} className="pisti-lobby tavla-lobby" players={2} friends onStart={() => { setFriendWait(false); start(); }} onLeave={() => setFriendWait(false)} />;
  }
  if (!st || !saved) {
    return (
      <div className="lobby ozel-lobby duel-lobby ct-lobby pisti-lobby tavla-lobby">
        <div className="lobby-felt">
          <button type="button" className="leave-round" onClick={onBack}>{t("leaveTableShort")}</button>
          <div className="seat-top room-seat"><TavlaHubIcon /> {t("tavlaTitle")} · {t("ctTwoPlayers")}</div>
          <div className="lobby-me"><Avatar name={name} seat={0} size="md" /><span>{name}</span></div>
          <div className="lobby-panel">
            <div className="lobby-info">
              <div className="room-tag">💬 {t("sosyeteChat")}</div>
              <div className="room-stake ozel-stake single" role="radiogroup" aria-label={t("entry")}>
                <button type="button" role="radio" aria-checked className="on">
                  <span><Chips amount={stake.entry} /></span>
                  <span className="room-stake-arrow">→ <Chips amount={stake.prize} /></span>
                </button>
              </div>
              <SitFriendChoices onSit={() => (wallet.snapshot.balance < stake.entry ? start() : (setMsg(null), setSitWait(true)))} onFriend={() => setFriendWait(true)} note={t("sosyeteFriendNote")} />
              <LobbyRulesLink onOpen={() => setIntro(true)} />
              {forfeited && !msg && <p className="duel-soon ct-forfeit">⚠️ {t("tavlaForfeited")}</p>}
              {msg && <p className="duel-soon">{msg} <button type="button" className="link" onClick={onShop}>{t("shop")}</button></p>}
            </div>
          </div>
        </div>
        {intro && (
          <div className="modal-bg duel-intro-bg" onClick={() => setIntro(false)}>
            <div className="modal duel-intro tavla-intro" role="dialog" aria-label={t("tavlaTitle")} onClick={(e) => e.stopPropagation()}>
              <h3>🎲 {t("tavlaIntroTitle")}</h3>
              {t("tavlaIntroText").split("\n").map((line, i) => <p key={i}>{line}</p>)}
              <label className="duel-intro-hide"><input type="checkbox" checked={introHide} onChange={(e) => setIntroHide(e.target.checked)} /> {t("duelIntroHide")}</label>
              <div className="modal-actions"><button type="button" className="primary duel-intro-ok" onClick={() => { if (introHide) write(INTRO_KEY, "1"); setIntro(false); }}>{t("duelIntroOk")}</button></div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const over = st.phase === "over";
  const opp = 1 as Seat;
  const chk = Math.max(14, Math.min(dim.col * 0.9, dim.half / 5));
  // Rakibin bu turdaki (oynarken) ya da son turdaki (sıra bizdeyken) hamleleri: gelen pullar halkalı, çıkılan hane kesik çizgili
  const oppLast = st.current === opp ? st.moved : st.lastSeat === opp ? st.last : [];
  const arrived = (i: number) => oppLast.reduce((n, m) => n + (m.to === i ? 1 : 0) - (m.from === i ? 1 : 0), 0);
  const hint = over ? "" : !myTurn ? t("tavlaHintOther", { name: st.names[opp] }) : st.phase === "roll" ? t("tavlaHintRoll") : done ? (st.moved.length ? t("tavlaHintDone") : t(st.bar[ME] > 0 ? "tavlaBarBlocked" : "tavlaBlocked")) : t(st.bar[ME] > 0 ? "tavlaHintBar" : "tavlaHintMove");
  // Atılan zarlardan hangileri kullanıldı. Çiftte de iki zar görünür (kullanıcının isteği, 02.01.2027; önce dört zardı): her zar iki hamledir
  const diceShown = st.phase === "roll" ? [] : st.rolled[0] === st.rolled[1] ? [0, 1].map((k) => ({ n: st.rolled[0], used: st.dice.length <= k * 2 })) : st.rolled.map((n) => ({ n, used: !st.dice.includes(n) }));

  const stack = (i: number, top: boolean) => {
    const v = st.points[i];
    const n = Math.abs(v);
    const seat: Seat = v > 0 ? 0 : 1;
    const step = n <= 1 ? 0 : Math.min(chk, (dim.half - chk) / (n - 1));
    const came = seat === opp ? arrived(i) : 0;
    return (
      <>
        {Array.from({ length: n }, (_, k) => (
          <span key={k} className={`tv-chk ${seat === 0 ? "white" : "black"} ${sel === i && k === n - 1 ? "picked" : ""} ${drag?.from === i && k === n - 1 ? "lifted" : ""} ${sources.has(i) && k === n - 1 && sel !== i ? "can" : ""} ${k >= n - came ? "came" : ""}`}
            style={{ width: chk, height: chk, [top ? "top" : "bottom"]: k * step } as CSSProperties}>
            {k === n - 1 && n > 5 ? <b>{n}</b> : null}
          </span>
        ))}
        {/* Rakip pulunun kalktığı yer: yığının bir üstünde boş kesik daire */}
        {arrived(i) < 0 && (seat === opp || !n) && <span className="tv-from" style={{ width: chk, height: chk, [top ? "top" : "bottom"]: Math.min(n * chk, dim.half - chk) } as CSSProperties} aria-hidden />}
      </>
    );
  };
  const point = (i: number, top: boolean, k: number) => (
    <div key={i} className={`tv-pt ${top ? "top" : "bottom"} ${(k + (top ? 0 : 1)) % 2 ? "dark" : "light"} ${targets.has(i) ? "target" : ""} ${drag?.over === i ? "drop-over" : ""} ${arrived(i) > 0 ? "last-to" : ""}`}
      onClick={() => tapPoint(i)} onPointerDown={(e) => startDrag(e, i)} data-pt={i} data-drop={i}>
      <span className="tv-tri" aria-hidden />
      {stack(i, top)}
    </div>
  );
  const half = (ids: number[], top: boolean) => (
    <>
      {ids.slice(0, 6).map((i, k) => point(i, top, k))}
      <div className={`tv-bar ${top ? "top" : "bottom"} ${st.bar[top ? opp : ME] > 0 ? "has-hit" : ""}`} onClick={() => myTurn && st.bar[ME] > 0 && setSel(BAR)} onPointerDown={(e) => !top && startDrag(e, BAR)}>
        {/* Kırık pullar: rakibinki üstte, bizimki altta; yanında "KIRIK" yazısı */}
        {st.bar[top ? opp : ME] > 0 && <b className="tv-hit-tag">{t("tavlaHitTag")}{st.bar[top ? opp : ME] > 1 ? ` ×${st.bar[top ? opp : ME]}` : ""}</b>}
        {Array.from({ length: top ? st.bar[opp] : st.bar[ME] }, (_, k) => (
          <span key={k} className={`tv-chk ${top ? "black" : "white"} ${!top && sel === BAR && k === st.bar[ME] - 1 ? "picked" : ""} ${!top && drag?.from === BAR && k === st.bar[ME] - 1 ? "lifted" : ""}`}
            style={{ width: chk, height: chk, [top ? "top" : "bottom"]: k * Math.min(chk, (dim.half - chk) / Math.max(1, (top ? st.bar[opp] : st.bar[ME]) - 1)) } as CSSProperties} />
        ))}
      </div>
      {ids.slice(6).map((i, k) => point(i, top, k + 6))}
      <div className={`tv-tray ${top ? "top" : "bottom"} ${!top && targets.has(OFF) ? "target" : ""} ${!top && drag?.over === OFF ? "drop-over" : ""}`} {...(top ? {} : { "data-drop": "off" })} onClick={() => !top && targets.has(OFF) && !suppress.current && doMove(OFF)} aria-label={`${t("tavlaOff")} ${st.off[top ? opp : ME]}`}>
        {Array.from({ length: st.off[top ? opp : ME] }, (_, k) => <span key={k} className={`tv-off ${top ? "black" : "white"}`} />)}
      </div>
    </>
  );

  return (
    <div className="ct-game tavla-game">
      <div className="ct-top seat-up pisti-top">
        <span className="ct-title"><TavlaHubIcon /> <span className="ct-title-text">{t("tavlaTitle")}</span>
          <span className="table-kumbara tier-kumbara" style={kumbaraBorder(myRate().rate)} aria-label={`${t("kumbara")} ${formatChips(bank.balance)}`}><KumbaraIcon size="1.5em" /><b>{formatChips(bank.balance)}</b></span></span>
        {/* Sohbet düğmesi üst çubuğun ortasında (kullanıcının isteği) */}
        <span className="tv-chat"><MatchChat room="tavla" names={[...st.names]} sound={sound} onNote={setMsg} /></span>
        <button type="button" className="ct-leave exit-square" onClick={() => (over ? exit() : setLeaveAsk(true))} aria-label={t("exitShort")} title={t("exitShort")}><ExitIcon /></button>
      </div>

      <div className="tv-main">
        <div ref={boardRef} className={`tv-board ${myTurn ? "my-turn" : ""}`}>
          <div className="tv-row top">{half(TOP, true)}</div>
          <div className="tv-row bottom">{half(BOTTOM, false)}</div>
        </div>

        <div className="tv-side">
          <div className={`tv-seat opp ${st.current === opp && !over ? "turn" : ""}`}>
            <Avatar name={st.names[opp]} seat={1} size="sm" />
            <span className="tv-seat-name">{st.names[opp]}</span>
            <small>{t("tavlaPips")} {pips(st, opp)} · {t("tavlaOff")} {st.off[opp]}</small>
          </div>
          <div className="tv-center">
            {myTurn && st.phase === "roll" ? (
              <button type="button" className="primary tv-roll" onClick={doRoll}><Die n={5} /><span>{t("tavlaRoll")}</span><Die n={2} /></button>
            ) : (
              <div className={`tv-dice ${st.current === ME ? "mine" : "theirs"}`} key={`${st.turns}-${st.rolled.join("")}`}>
                {diceShown.map((d, k) => <Die key={k} n={d.n} used={d.used} />)}
              </div>
            )}
            {myTurn && st.phase === "move" && (
              <div className="tv-actions">
                <button type="button" className="tv-undo" disabled={!st.moved.length} onClick={() => { setSel(null); save({ ...saved, state: undoTurn(st) }); }}>↶ {t("tavlaUndo")}</button>
                {done && st.moved.length > 0 && <button type="button" className="primary tv-ok" onClick={() => save({ ...saved, state: endTurn(st) })}>✓ {t("tavlaOk")}</button>}
              </div>
            )}
            <p className="ct-hint tv-hint">{hint}</p>
          </div>
          <div className={`tv-seat me ${myTurn ? "turn" : ""} ${timeFrac !== null ? "timed" : ""}`} style={tc ? ({ "--tc": tc } as CSSProperties) : undefined}>
            <Avatar name={st.names[ME]} seat={0} size="sm" />
            <span className="tv-seat-name">{st.names[ME]}</span>
            <small>{t("tavlaPips")} {pips(st, ME)} · {t("tavlaOff")} {st.off[ME]}</small>
            {secondsLeft !== null && <span className={`timer-badge tv-timer ${secondsLeft <= 10 ? "urgent" : ""}`} style={{ background: tc }} role="timer" aria-label={t("ctTimer", { n: secondsLeft })}>⏱ {shortLeft(secondsLeft)}</span>}
          </div>
        </div>
      </div>

      {msg && <div className="ct-msg" role="status" onClick={() => setMsg(null)}>{msg}</div>}
      {drag && <span className={`tv-chk white tv-ghost ${drag.over !== null ? "ok" : ""}`} style={{ width: chk * 1.12, height: chk * 1.12, left: drag.x, top: drag.y }} aria-hidden />}

      {leaveAsk && (
        <div className="modal-bg" onClick={() => setLeaveAsk(false)}>
          <div className="modal quit-modal" role="alertdialog" onClick={(e) => e.stopPropagation()}>
            <h3>🚪 {t("ctLeaveTitle")}</h3>
            <p>{t("ctLeaveAsk", { n: saved.entry.toLocaleString() })}</p>
            <div className="modal-actions">
              <button type="button" className="danger" onClick={() => { setLeaveAsk(false); forfeit(saved); exit(); }}>{t("ctLeaveYes")}</button>
              <button type="button" onClick={() => setLeaveAsk(false)}>{t("ctLeaveLater")}</button>
            </div>
          </div>
        </div>
      )}
      {over && <TavlaOver st={st} entry={saved.entry} prize={saved.prize} settled={!!saved.settled} payout={saved.payout} sound={sound} vibration={settings.vibration !== false} again={start} onMenu={exit} />}
    </div>
  );
}

/** Sonuç penceresi: kazanan, mars, çip; 9 sn sonra yeni oyun. */
function TavlaOver({ st, entry, prize, settled, payout, sound, vibration, again, onMenu }: { st: TState; entry: number; prize: number; settled: boolean; payout?: number; sound: boolean; vibration: boolean; again: () => void; onMenu: () => void }) {
  const w = st.winner;
  const [left, setLeft] = useState<number>(AUTO_NEXT_SECONDS);
  const againRef = useRef(again);
  againRef.current = again;
  useEffect(() => {
    let n = AUTO_NEXT_SECONDS;
    const id = window.setInterval(() => {
      n -= 1;
      setLeft(n);
      if (n <= 0) { window.clearInterval(id); againRef.current(); }
    }, 1000);
    return () => window.clearInterval(id);
  }, [st.seed]);
  return (
    <div className="modal-bg">
      <div className="modal ct-over pisti-over tavla-over" role="dialog">
        <div className="pisti-over-head">
          {w === ME && settled && (payout ?? prize) > 0 ? <WinKumbara prize={payout ?? prize} from=".tv-seat.opp" sound={sound} vibration={vibration} />
            : <h3>{w === ME ? `🎉 ${t("tavlaWin")}` : t("tavlaLost", { name: st.names[w ?? 1] })}</h3>}
          {st.mars && <p className="tv-mars">{t("tavlaMars")}</p>}
          {w !== ME && <p>{t("ctLostChips", { n: entry.toLocaleString() })}</p>}
        </div>
        <table className="pisti-result">
          <thead><tr><th /><th>{st.names[0]}</th><th>{st.names[1]}</th></tr></thead>
          <tbody>
            <tr><td>{t("tavlaOff")}</td><td>{st.off[0]}</td><td>{st.off[1]}</td></tr>
            <tr><td>{t("tavlaPips")}</td><td>{pips(st, 0)}</td><td>{pips(st, 1)}</td></tr>
          </tbody>
        </table>
        <div className="modal-actions">
          <button type="button" className="primary ct-again" onClick={again}>{t("ctAgain")}{left > 0 ? ` · ${left}` : ""}</button>
          <button type="button" className="ct-menu" onClick={onMenu}>{t("ctMenu")}</button>
        </div>
        {left > 0 && <p className="muted small next-auto">{t("autoNextIn", { n: left })}</p>}
      </div>
    </div>
  );
}
